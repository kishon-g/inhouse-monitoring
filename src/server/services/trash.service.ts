import type { FeatureKey } from "#/features/permissions/registry";
import type {
	ListTrashQueryInput,
	TrashBulkActionInput,
	TrashEntityType,
} from "#/features/trash/schemas";
import { getStorageProvider } from "#/integrations/storage";
import { recordAuditLog } from "#/server/audit/audit.service";
import { AuthError, requireOrgScope } from "#/server/auth/guards";
import { findActiveEmployeeByUserId } from "#/server/repositories/employee.repository";
import {
	hardDeleteEmployeeInDb,
	hardDeleteEmployeeRoleInDb,
	hardDeleteOrganizationInDb,
	hardDeleteProjectInDb,
	hardDeleteTimesheetEntryInDb,
	hardDeleteTimesheetInDb,
	purgeExpiredTrashFromDb,
	queryTrashedItemsPage,
	type RestoreConflictReason,
	type RestoreOutcome,
	restoreEmployeeInDb,
	restoreEmployeeRoleInDb,
	restoreOrganizationInDb,
	restoreProjectInDb,
	restoreTimesheetEntryInDb,
	restoreTimesheetInDb,
	TRASH_RETENTION_DAYS,
	type TrashPageResult,
} from "#/server/repositories/trash.repository";

export class TrashDomainError extends Error {
	readonly code:
		| "NOT_FOUND"
		| "FORBIDDEN"
		| "RESTORE_CONFLICT_CODE"
		| "RESTORE_CONFLICT_NAME"
		| "RESTORE_CONFLICT_EMAIL"
		| "RESTORE_CONFLICT_SLUG"
		| "RESTORE_CONFLICT_PERIOD"
		| "RESTORE_CONFLICT_OVERLAP"
		| "RESTORE_PARENT_INACTIVE"
		| "RESTORE_TIMESHEET_APPROVED";

	constructor(code: TrashDomainError["code"], message: string) {
		super(message);
		this.name = "TrashDomainError";
		this.code = code;
	}
}

export async function deleteStorageKeysBestEffort(
	keys: readonly string[],
): Promise<number> {
	if (keys.length === 0) return 0;
	const provider = getStorageProvider();
	const results = await Promise.allSettled(
		keys.map((key) => provider.deleteObject(key)),
	);
	return results.filter((r) => r.status === "fulfilled").length;
}

function mapRestoreConflictMessage(reason: RestoreConflictReason): string {
	switch (reason) {
		case "NOT_FOUND":
			return "Trashed record not found.";
		case "RESTORE_PARENT_INACTIVE":
			return "Cannot restore because the parent record is inactive or deleted.";
		case "RESTORE_CONFLICT_CODE":
			return "Cannot restore because an active record with the same code already exists.";
		case "RESTORE_CONFLICT_NAME":
			return "Cannot restore because an active record with the same name already exists.";
		case "RESTORE_CONFLICT_EMAIL":
			return "Cannot restore because an active employee with the same work email already exists.";
		case "RESTORE_CONFLICT_SLUG":
			return "Cannot restore because an active organization with the same slug already exists.";
		case "RESTORE_CONFLICT_PERIOD":
			return "Cannot restore because an active timesheet for this period already exists.";
		case "RESTORE_CONFLICT_OVERLAP":
			return "Cannot restore because this entry overlaps with an existing active entry on the same date.";
		case "RESTORE_TIMESHEET_APPROVED":
			return "Cannot restore an entry into an approved timesheet.";
	}
}

async function resolveCallerTrashScope(permission: FeatureKey) {
	const scope = await requireOrgScope(null, permission);
	let scopedEmployeeId: string | null = null;
	if (!scope.isSuperAdmin && scope.session.user.role === "USER") {
		if (!scope.organizationId) {
			throw new AuthError("FORBIDDEN_ORGANIZATION_SCOPE", 403);
		}
		const emp = await findActiveEmployeeByUserId(
			scope.organizationId,
			scope.session.user.id,
		);
		if (!emp) {
			return { ...scope, scopedEmployeeId: "__none__" };
		}
		scopedEmployeeId = emp.id;
	}
	return { ...scope, scopedEmployeeId };
}

export async function listTrashItems(
	input: ListTrashQueryInput,
): Promise<TrashPageResult> {
	const scope = await resolveCallerTrashScope("trash.view");
	if (scope.scopedEmployeeId === "__none__") {
		return {
			items: [],
			totalCount: 0,
			page: input.page,
			pageSize: input.pageSize,
			totalPages: 1,
		};
	}

	return queryTrashedItemsPage({
		isSuperAdmin: scope.isSuperAdmin,
		scopedOrganizationId: scope.organizationId,
		scopedEmployeeId: scope.scopedEmployeeId,
		entityType: input.entityType,
		filterOrganizationId: scope.isSuperAdmin
			? (input.organizationId ?? null)
			: null,
		search: input.search ?? null,
		page: input.page,
		pageSize: input.pageSize,
	});
}

export async function restoreTrashItems(
	input: TrashBulkActionInput,
): Promise<{ restoredCount: number }> {
	const scope = await resolveCallerTrashScope("trash.restore");
	if (scope.scopedEmployeeId === "__none__") {
		throw new TrashDomainError(
			"FORBIDDEN",
			"No active employee profile found.",
		);
	}

	const isBulk = input.items.length > 1;
	const grouped = new Map<
		string,
		{
			entityType: TrashEntityType;
			organizationId: string | null;
			codes: string[];
			ids: string[];
		}
	>();

	for (const item of input.items) {
		if (item.entityType === "organization" && !scope.isSuperAdmin) {
			throw new AuthError("FORBIDDEN_ROLE", 403);
		}
		if (
			scope.scopedEmployeeId &&
			item.entityType !== "timesheet" &&
			item.entityType !== "timesheet_entry"
		) {
			throw new AuthError("FORBIDDEN_ROLE", 403);
		}

		let outcome: RestoreOutcome;
		switch (item.entityType) {
			case "organization":
				outcome = await restoreOrganizationInDb(item.id);
				break;
			case "employee":
				outcome = await restoreEmployeeInDb(item.id, scope.organizationId);
				break;
			case "project":
				outcome = await restoreProjectInDb(item.id, scope.organizationId);
				break;
			case "employee_role":
				outcome = await restoreEmployeeRoleInDb(item.id, scope.organizationId);
				break;
			case "timesheet":
				outcome = await restoreTimesheetInDb(
					item.id,
					scope.organizationId,
					scope.scopedEmployeeId,
				);
				break;
			case "timesheet_entry":
				outcome = await restoreTimesheetEntryInDb(
					item.id,
					scope.organizationId,
					scope.scopedEmployeeId,
					scope.isSuperAdmin || scope.session.user.role === "ADMIN",
				);
				break;
		}

		if (!outcome.ok) {
			throw new TrashDomainError(
				outcome.reason,
				mapRestoreConflictMessage(outcome.reason),
			);
		}

		const groupKey = `${item.entityType}:${outcome.organizationId ?? "global"}`;
		const existing = grouped.get(groupKey) ?? {
			entityType: item.entityType,
			organizationId: outcome.organizationId,
			codes: [],
			ids: [],
		};
		existing.codes.push(outcome.recordCode);
		existing.ids.push(item.id);
		grouped.set(groupKey, existing);
	}

	await Promise.all(
		Array.from(grouped.values()).map((g) =>
			recordAuditLog({
				actorId: scope.session.user.id,
				action: `${g.entityType}.restored`,
				resource: g.entityType,
				resourceId: g.ids.length === 1 ? g.ids[0] : "bulk",
				metadata: {
					organizationId: g.organizationId,
					entityType: g.entityType,
					bulk: isBulk,
					count: g.ids.length,
					recordCodes: g.codes,
				},
			}),
		),
	);

	return { restoredCount: input.items.length };
}

export async function permanentlyDeleteTrashItems(
	input: TrashBulkActionInput,
): Promise<{ deletedCount: number; deletedStorageCount: number }> {
	const scope = await resolveCallerTrashScope("trash.permanent_delete");
	if (scope.scopedEmployeeId === "__none__") {
		throw new TrashDomainError(
			"FORBIDDEN",
			"No active employee profile found.",
		);
	}

	const isBulk = input.items.length > 1;
	const allStorageKeys: string[] = [];
	const grouped = new Map<
		string,
		{
			entityType: TrashEntityType;
			organizationId: string | null;
			codes: string[];
			ids: string[];
		}
	>();

	for (const item of input.items) {
		if (item.entityType === "organization" && !scope.isSuperAdmin) {
			throw new AuthError("FORBIDDEN_ROLE", 403);
		}
		if (
			scope.scopedEmployeeId &&
			item.entityType !== "timesheet" &&
			item.entityType !== "timesheet_entry"
		) {
			throw new AuthError("FORBIDDEN_ROLE", 403);
		}

		let deleted = null;
		switch (item.entityType) {
			case "organization":
				deleted = await hardDeleteOrganizationInDb(item.id, true);
				break;
			case "employee":
				deleted = await hardDeleteEmployeeInDb(
					item.id,
					scope.organizationId,
					true,
				);
				break;
			case "project":
				deleted = await hardDeleteProjectInDb(
					item.id,
					scope.organizationId,
					true,
				);
				break;
			case "employee_role":
				deleted = await hardDeleteEmployeeRoleInDb(
					item.id,
					scope.organizationId,
					true,
				);
				break;
			case "timesheet":
				deleted = await hardDeleteTimesheetInDb(
					item.id,
					scope.organizationId,
					scope.scopedEmployeeId,
					true,
				);
				break;
			case "timesheet_entry":
				deleted = await hardDeleteTimesheetEntryInDb(
					item.id,
					scope.organizationId,
					scope.scopedEmployeeId,
					true,
				);
				break;
		}

		if (!deleted) {
			throw new TrashDomainError("NOT_FOUND", "Trashed record not found.");
		}

		allStorageKeys.push(...deleted.storageKeys);
		const groupKey = `${item.entityType}:${deleted.organizationId ?? "global"}`;
		const existing = grouped.get(groupKey) ?? {
			entityType: item.entityType,
			organizationId: deleted.organizationId,
			codes: [],
			ids: [],
		};
		existing.codes.push(deleted.recordCode);
		existing.ids.push(deleted.id);
		grouped.set(groupKey, existing);
	}

	const deletedStorageCount = await deleteStorageKeysBestEffort([
		...new Set(allStorageKeys),
	]);

	await Promise.all(
		Array.from(grouped.values()).map((g) =>
			recordAuditLog({
				actorId: scope.session.user.id,
				action: `${g.entityType}.permanently_deleted`,
				resource: g.entityType,
				resourceId: g.ids.length === 1 ? g.ids[0] : "bulk",
				metadata: {
					organizationId: g.organizationId,
					entityType: g.entityType,
					bulk: isBulk,
					count: g.ids.length,
					recordCodes: g.codes,
					deletedStorageCount,
					fromTrash: true,
				},
			}),
		),
	);

	return {
		deletedCount: input.items.length,
		deletedStorageCount,
	};
}

export async function purgeExpiredTrash(
	retentionDays = TRASH_RETENTION_DAYS,
): Promise<{
	retentionDays: number;
	purgedCountsByEntity: Record<TrashEntityType, number>;
	deletedStorageObjectCount: number;
}> {
	const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
	const { purgedCountsByEntity, storageKeys } =
		await purgeExpiredTrashFromDb(cutoff);
	const deletedStorageObjectCount =
		await deleteStorageKeysBestEffort(storageKeys);

	await recordAuditLog({
		actorId: null,
		actorRole: "SYSTEM",
		action: "trash.auto_purged",
		resource: "trash",
		resourceId: "auto-purge",
		metadata: {
			retentionDays,
			purgedCountsByEntity,
			deletedStorageObjectCount,
		},
	});

	return {
		retentionDays,
		purgedCountsByEntity,
		deletedStorageObjectCount,
	};
}
