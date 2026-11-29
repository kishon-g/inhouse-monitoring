import {
	and,
	desc,
	eq,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index";
import {
	employee,
	employeeAttachment,
	employeeRole,
	organization,
	project,
	timesheet,
	timesheetEntry,
	user,
} from "#/db/schema";
import { hasOverlappingEntriesForDate } from "#/features/timesheets/schemas";
import type {
	TrashEntityType,
	TrashFilterType,
} from "#/features/trash/schemas";

export const TRASH_RETENTION_DAYS = 30;
const MS_PER_DAY = 86_400_000;

export interface TrashListItem {
	entityType: TrashEntityType;
	id: string;
	organizationId: string | null;
	organizationName: string | null;
	recordCode: string;
	displayName: string;
	deletedAt: string;
	deletedBy: string | null;
	deletedByName: string | null;
	daysRemaining: number;
}

export interface TrashPageResult {
	items: TrashListItem[];
	totalCount: number;
	page: number;
	pageSize: number;
	totalPages: number;
}

export type RestoreConflictReason =
	| "NOT_FOUND"
	| "RESTORE_PARENT_INACTIVE"
	| "RESTORE_CONFLICT_CODE"
	| "RESTORE_CONFLICT_NAME"
	| "RESTORE_CONFLICT_EMAIL"
	| "RESTORE_CONFLICT_SLUG"
	| "RESTORE_CONFLICT_PERIOD"
	| "RESTORE_CONFLICT_OVERLAP"
	| "RESTORE_TIMESHEET_APPROVED";

export type RestoreOutcome =
	| { ok: true; organizationId: string | null; recordCode: string }
	| { ok: false; reason: RestoreConflictReason };

export interface HardDeleteOutcome {
	id: string;
	organizationId: string | null;
	recordCode: string;
	storageKeys: string[];
}

function computeDaysRemaining(deletedAt: Date, now = new Date()): number {
	const expiresAtMs = deletedAt.getTime() + TRASH_RETENTION_DAYS * MS_PER_DAY;
	return Math.max(0, Math.ceil((expiresAtMs - now.getTime()) / MS_PER_DAY));
}

export async function queryTrashedItemsPage(params: {
	isSuperAdmin: boolean;
	scopedOrganizationId: string | null;
	scopedEmployeeId: string | null;
	entityType: TrashFilterType;
	filterOrganizationId: string | null;
	search: string | null;
	page: number;
	pageSize: number;
}): Promise<TrashPageResult> {
	const targetTypes: TrashEntityType[] =
		params.entityType === "all"
			? params.isSuperAdmin
				? [
						"organization",
						"employee",
						"project",
						"timesheet",
						"timesheet_entry",
						"employee_role",
					]
				: params.scopedEmployeeId
					? ["timesheet", "timesheet_entry"]
					: [
							"employee",
							"project",
							"timesheet",
							"timesheet_entry",
							"employee_role",
						]
			: [params.entityType];

	const effectiveOrgId = params.isSuperAdmin
		? params.filterOrganizationId
		: params.scopedOrganizationId;

	const collected: Array<TrashListItem & { deletedAtMs: number }> = [];
	const now = new Date();

	const addRow = (row: {
		entityType: TrashEntityType;
		id: string;
		organizationId: string | null;
		organizationName: string | null;
		recordCode: string;
		displayName: string;
		deletedAt: Date | null;
		deletedBy: string | null;
		deletedByName: string | null;
	}) => {
		if (!row.deletedAt) return;
		collected.push({
			entityType: row.entityType,
			id: row.id,
			organizationId: row.organizationId,
			organizationName: row.organizationName,
			recordCode: row.recordCode,
			displayName: row.displayName,
			deletedAt: row.deletedAt.toISOString(),
			deletedBy: row.deletedBy,
			deletedByName: row.deletedByName,
			daysRemaining: computeDaysRemaining(row.deletedAt, now),
			deletedAtMs: row.deletedAt.getTime(),
		});
	};

	if (params.isSuperAdmin && targetTypes.includes("organization")) {
		const orgRows = await db
			.select({
				id: organization.id,
				name: organization.name,
				slug: organization.slug,
				deletedAt: organization.deletedAt,
				deletedBy: organization.deletedBy,
				deletedByName: user.name,
			})
			.from(organization)
			.leftJoin(user, eq(organization.deletedBy, user.id))
			.where(
				and(
					isNotNull(organization.deletedAt),
					effectiveOrgId ? eq(organization.id, effectiveOrgId) : undefined,
				),
			)
			.orderBy(desc(organization.deletedAt));

		for (const r of orgRows) {
			addRow({
				entityType: "organization",
				id: r.id,
				organizationId: r.id,
				organizationName: r.name,
				recordCode: r.slug,
				displayName: r.name,
				deletedAt: r.deletedAt,
				deletedBy: r.deletedBy,
				deletedByName: r.deletedByName ?? null,
			});
		}
	}

	if (!params.scopedEmployeeId && targetTypes.includes("employee")) {
		const empRows = await db
			.select({
				id: employee.id,
				organizationId: employee.organizationId,
				organizationName: organization.name,
				employeeCode: employee.employeeCode,
				firstName: employee.firstName,
				lastName: employee.lastName,
				deletedAt: employee.deletedAt,
				deletedBy: employee.deletedBy,
				deletedByName: user.name,
			})
			.from(employee)
			.innerJoin(organization, eq(employee.organizationId, organization.id))
			.leftJoin(user, eq(employee.deletedBy, user.id))
			.where(
				and(
					isNotNull(employee.deletedAt),
					effectiveOrgId
						? eq(employee.organizationId, effectiveOrgId)
						: undefined,
				),
			)
			.orderBy(desc(employee.deletedAt));

		for (const r of empRows) {
			addRow({
				entityType: "employee",
				id: r.id,
				organizationId: r.organizationId,
				organizationName: r.organizationName,
				recordCode: r.employeeCode,
				displayName: `${r.firstName} ${r.lastName}`.trim(),
				deletedAt: r.deletedAt,
				deletedBy: r.deletedBy,
				deletedByName: r.deletedByName ?? null,
			});
		}
	}

	if (!params.scopedEmployeeId && targetTypes.includes("project")) {
		const projRows = await db
			.select({
				id: project.id,
				organizationId: project.organizationId,
				organizationName: organization.name,
				projectCode: project.projectCode,
				name: project.name,
				deletedAt: project.deletedAt,
				deletedBy: project.deletedBy,
				deletedByName: user.name,
			})
			.from(project)
			.innerJoin(organization, eq(project.organizationId, organization.id))
			.leftJoin(user, eq(project.deletedBy, user.id))
			.where(
				and(
					isNotNull(project.deletedAt),
					effectiveOrgId
						? eq(project.organizationId, effectiveOrgId)
						: undefined,
				),
			)
			.orderBy(desc(project.deletedAt));

		for (const r of projRows) {
			addRow({
				entityType: "project",
				id: r.id,
				organizationId: r.organizationId,
				organizationName: r.organizationName,
				recordCode: r.projectCode,
				displayName: r.name,
				deletedAt: r.deletedAt,
				deletedBy: r.deletedBy,
				deletedByName: r.deletedByName ?? null,
			});
		}
	}

	if (!params.scopedEmployeeId && targetTypes.includes("employee_role")) {
		const roleRows = await db
			.select({
				id: employeeRole.id,
				organizationId: employeeRole.organizationId,
				organizationName: organization.name,
				name: employeeRole.name,
				code: employeeRole.code,
				deletedAt: employeeRole.deletedAt,
				deletedBy: employeeRole.deletedBy,
				deletedByName: user.name,
			})
			.from(employeeRole)
			.innerJoin(organization, eq(employeeRole.organizationId, organization.id))
			.leftJoin(user, eq(employeeRole.deletedBy, user.id))
			.where(
				and(
					isNotNull(employeeRole.deletedAt),
					effectiveOrgId
						? eq(employeeRole.organizationId, effectiveOrgId)
						: undefined,
				),
			)
			.orderBy(desc(employeeRole.deletedAt));

		for (const r of roleRows) {
			addRow({
				entityType: "employee_role",
				id: r.id,
				organizationId: r.organizationId,
				organizationName: r.organizationName,
				recordCode: r.code ?? r.name,
				displayName: r.name,
				deletedAt: r.deletedAt,
				deletedBy: r.deletedBy,
				deletedByName: r.deletedByName ?? null,
			});
		}
	}

	if (targetTypes.includes("timesheet")) {
		const tsRows = await db
			.select({
				id: timesheet.id,
				organizationId: timesheet.organizationId,
				organizationName: organization.name,
				periodStart: timesheet.periodStart,
				periodEnd: timesheet.periodEnd,
				employeeCode: employee.employeeCode,
				deletedAt: timesheet.deletedAt,
				deletedBy: timesheet.deletedBy,
				deletedByName: user.name,
			})
			.from(timesheet)
			.innerJoin(organization, eq(timesheet.organizationId, organization.id))
			.innerJoin(employee, eq(timesheet.employeeId, employee.id))
			.leftJoin(user, eq(timesheet.deletedBy, user.id))
			.where(
				and(
					isNotNull(timesheet.deletedAt),
					effectiveOrgId
						? eq(timesheet.organizationId, effectiveOrgId)
						: undefined,
					params.scopedEmployeeId
						? eq(timesheet.employeeId, params.scopedEmployeeId)
						: undefined,
				),
			)
			.orderBy(desc(timesheet.deletedAt));

		for (const r of tsRows) {
			addRow({
				entityType: "timesheet",
				id: r.id,
				organizationId: r.organizationId,
				organizationName: r.organizationName,
				recordCode: `${r.employeeCode} (${r.periodStart} → ${r.periodEnd})`,
				displayName: `${r.periodStart} – ${r.periodEnd}`,
				deletedAt: r.deletedAt,
				deletedBy: r.deletedBy,
				deletedByName: r.deletedByName ?? null,
			});
		}
	}

	if (targetTypes.includes("timesheet_entry")) {
		const entryRows = await db
			.select({
				id: timesheetEntry.id,
				organizationId: timesheetEntry.organizationId,
				organizationName: organization.name,
				workDate: timesheetEntry.workDate,
				fromTime: timesheetEntry.fromTime,
				toTime: timesheetEntry.toTime,
				projectCode: project.projectCode,
				deletedAt: timesheetEntry.deletedAt,
				deletedBy: timesheetEntry.deletedBy,
				deletedByName: user.name,
			})
			.from(timesheetEntry)
			.innerJoin(
				organization,
				eq(timesheetEntry.organizationId, organization.id),
			)
			.innerJoin(timesheet, eq(timesheetEntry.timesheetId, timesheet.id))
			.innerJoin(project, eq(timesheetEntry.projectId, project.id))
			.leftJoin(user, eq(timesheetEntry.deletedBy, user.id))
			.where(
				and(
					isNotNull(timesheetEntry.deletedAt),
					effectiveOrgId
						? eq(timesheetEntry.organizationId, effectiveOrgId)
						: undefined,
					params.scopedEmployeeId
						? eq(timesheet.employeeId, params.scopedEmployeeId)
						: undefined,
				),
			)
			.orderBy(desc(timesheetEntry.deletedAt));

		for (const r of entryRows) {
			addRow({
				entityType: "timesheet_entry",
				id: r.id,
				organizationId: r.organizationId,
				organizationName: r.organizationName,
				recordCode: `${r.workDate} ${r.fromTime}-${r.toTime}`,
				displayName: `${r.projectCode} · ${r.workDate} (${r.fromTime}–${r.toTime})`,
				deletedAt: r.deletedAt,
				deletedBy: r.deletedBy,
				deletedByName: r.deletedByName ?? null,
			});
		}
	}

	const searchLower = params.search?.trim().toLowerCase() ?? "";
	const filtered = searchLower
		? collected.filter(
				(item) =>
					item.recordCode.toLowerCase().includes(searchLower) ||
					item.displayName.toLowerCase().includes(searchLower) ||
					(item.organizationName?.toLowerCase().includes(searchLower) ?? false),
			)
		: collected;

	filtered.sort((a, b) => b.deletedAtMs - a.deletedAtMs);

	const totalCount = filtered.length;
	const totalPages = Math.max(1, Math.ceil(totalCount / params.pageSize));
	const page = Math.min(params.page, totalPages);
	const start = (page - 1) * params.pageSize;
	const items = filtered
		.slice(start, start + params.pageSize)
		.map(({ deletedAtMs: _, ...rest }) => rest);

	return {
		items,
		totalCount,
		page,
		pageSize: params.pageSize,
		totalPages,
	};
}

export async function restoreEmployeeInDb(
	id: string,
	scopedOrgId: string | null,
): Promise<RestoreOutcome> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select()
			.from(employee)
			.where(
				and(
					eq(employee.id, id),
					isNotNull(employee.deletedAt),
					scopedOrgId ? eq(employee.organizationId, scopedOrgId) : undefined,
				),
			)
			.limit(1);
		if (!target) return { ok: false, reason: "NOT_FOUND" };

		const [org] = await tx
			.select({ id: organization.id })
			.from(organization)
			.where(
				and(
					eq(organization.id, target.organizationId),
					isNull(organization.deletedAt),
				),
			)
			.limit(1);
		if (!org) return { ok: false, reason: "RESTORE_PARENT_INACTIVE" };

		const [role] = await tx
			.select({ id: employeeRole.id })
			.from(employeeRole)
			.where(
				and(
					eq(employeeRole.id, target.employeeRoleId),
					isNull(employeeRole.deletedAt),
				),
			)
			.limit(1);
		if (!role) return { ok: false, reason: "RESTORE_PARENT_INACTIVE" };

		const [codeDup] = await tx
			.select({ id: employee.id })
			.from(employee)
			.where(
				and(
					eq(employee.organizationId, target.organizationId),
					eq(employee.employeeCode, target.employeeCode),
					isNull(employee.deletedAt),
					ne(employee.id, target.id),
				),
			)
			.limit(1);
		if (codeDup) return { ok: false, reason: "RESTORE_CONFLICT_CODE" };

		const [emailDup] = await tx
			.select({ id: employee.id })
			.from(employee)
			.where(
				and(
					eq(employee.organizationId, target.organizationId),
					eq(employee.workEmail, target.workEmail),
					isNull(employee.deletedAt),
					ne(employee.id, target.id),
				),
			)
			.limit(1);
		if (emailDup) return { ok: false, reason: "RESTORE_CONFLICT_EMAIL" };

		await tx
			.update(employee)
			.set({ deletedAt: null, deletedBy: null })
			.where(eq(employee.id, target.id));

		return {
			ok: true,
			organizationId: target.organizationId,
			recordCode: target.employeeCode,
		};
	});
}

export async function restoreProjectInDb(
	id: string,
	scopedOrgId: string | null,
): Promise<RestoreOutcome> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select()
			.from(project)
			.where(
				and(
					eq(project.id, id),
					isNotNull(project.deletedAt),
					scopedOrgId ? eq(project.organizationId, scopedOrgId) : undefined,
				),
			)
			.limit(1);
		if (!target) return { ok: false, reason: "NOT_FOUND" };

		const [org] = await tx
			.select({ id: organization.id })
			.from(organization)
			.where(
				and(
					eq(organization.id, target.organizationId),
					isNull(organization.deletedAt),
				),
			)
			.limit(1);
		if (!org) return { ok: false, reason: "RESTORE_PARENT_INACTIVE" };

		const [codeDup] = await tx
			.select({ id: project.id })
			.from(project)
			.where(
				and(
					eq(project.organizationId, target.organizationId),
					eq(project.projectCode, target.projectCode),
					isNull(project.deletedAt),
					ne(project.id, target.id),
				),
			)
			.limit(1);
		if (codeDup) return { ok: false, reason: "RESTORE_CONFLICT_CODE" };

		const [nameDup] = await tx
			.select({ id: project.id })
			.from(project)
			.where(
				and(
					eq(project.organizationId, target.organizationId),
					eq(project.name, target.name),
					isNull(project.deletedAt),
					ne(project.id, target.id),
				),
			)
			.limit(1);
		if (nameDup) return { ok: false, reason: "RESTORE_CONFLICT_NAME" };

		await tx
			.update(project)
			.set({ deletedAt: null, deletedBy: null })
			.where(eq(project.id, target.id));

		return {
			ok: true,
			organizationId: target.organizationId,
			recordCode: target.projectCode,
		};
	});
}

export async function restoreTimesheetInDb(
	id: string,
	scopedOrgId: string | null,
	scopedEmployeeId: string | null,
): Promise<RestoreOutcome> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select()
			.from(timesheet)
			.where(
				and(
					eq(timesheet.id, id),
					isNotNull(timesheet.deletedAt),
					scopedOrgId ? eq(timesheet.organizationId, scopedOrgId) : undefined,
					scopedEmployeeId
						? eq(timesheet.employeeId, scopedEmployeeId)
						: undefined,
				),
			)
			.limit(1);
		if (!target) return { ok: false, reason: "NOT_FOUND" };

		const [emp] = await tx
			.select({ id: employee.id })
			.from(employee)
			.where(
				and(eq(employee.id, target.employeeId), isNull(employee.deletedAt)),
			)
			.limit(1);
		if (!emp) return { ok: false, reason: "RESTORE_PARENT_INACTIVE" };

		const [periodDup] = await tx
			.select({ id: timesheet.id })
			.from(timesheet)
			.where(
				and(
					eq(timesheet.organizationId, target.organizationId),
					eq(timesheet.employeeId, target.employeeId),
					eq(timesheet.periodStart, target.periodStart),
					eq(timesheet.periodEnd, target.periodEnd),
					isNull(timesheet.deletedAt),
					ne(timesheet.id, target.id),
				),
			)
			.limit(1);
		if (periodDup) return { ok: false, reason: "RESTORE_CONFLICT_PERIOD" };

		await tx
			.update(timesheet)
			.set({ deletedAt: null, deletedBy: null })
			.where(eq(timesheet.id, target.id));

		return {
			ok: true,
			organizationId: target.organizationId,
			recordCode: `${target.periodStart}..${target.periodEnd}`,
		};
	});
}

export async function restoreTimesheetEntryInDb(
	id: string,
	scopedOrgId: string | null,
	scopedEmployeeId: string | null,
	allowApprovedParent: boolean,
): Promise<RestoreOutcome> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select()
			.from(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.id, id),
					isNotNull(timesheetEntry.deletedAt),
					scopedOrgId
						? eq(timesheetEntry.organizationId, scopedOrgId)
						: undefined,
				),
			)
			.limit(1);
		if (!target) return { ok: false, reason: "NOT_FOUND" };

		const [parentTs] = await tx
			.select()
			.from(timesheet)
			.where(
				and(
					eq(timesheet.id, target.timesheetId),
					isNull(timesheet.deletedAt),
					scopedEmployeeId
						? eq(timesheet.employeeId, scopedEmployeeId)
						: undefined,
				),
			)
			.limit(1);
		if (!parentTs) return { ok: false, reason: "RESTORE_PARENT_INACTIVE" };

		if (parentTs.status === "APPROVED" && !allowApprovedParent) {
			return { ok: false, reason: "RESTORE_TIMESHEET_APPROVED" };
		}

		const activeSameDate = await tx
			.select({
				workDate: timesheetEntry.workDate,
				fromTime: timesheetEntry.fromTime,
				toTime: timesheetEntry.toTime,
			})
			.from(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.timesheetId, parentTs.id),
					eq(timesheetEntry.workDate, target.workDate),
					isNull(timesheetEntry.deletedAt),
				),
			);

		if (
			hasOverlappingEntriesForDate([
				...activeSameDate,
				{
					workDate: target.workDate,
					fromTime: target.fromTime,
					toTime: target.toTime,
				},
			])
		) {
			return { ok: false, reason: "RESTORE_CONFLICT_OVERLAP" };
		}

		await tx
			.update(timesheetEntry)
			.set({ deletedAt: null, deletedBy: null })
			.where(eq(timesheetEntry.id, target.id));

		const [agg] = await tx
			.select({
				total: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.timesheetId, parentTs.id),
					isNull(timesheetEntry.deletedAt),
				),
			);

		await tx
			.update(timesheet)
			.set({ totalMinutes: agg?.total ?? 0 })
			.where(eq(timesheet.id, parentTs.id));

		return {
			ok: true,
			organizationId: target.organizationId,
			recordCode: `${target.workDate} ${target.fromTime}-${target.toTime}`,
		};
	});
}

export async function restoreEmployeeRoleInDb(
	id: string,
	scopedOrgId: string | null,
): Promise<RestoreOutcome> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select()
			.from(employeeRole)
			.where(
				and(
					eq(employeeRole.id, id),
					isNotNull(employeeRole.deletedAt),
					scopedOrgId
						? eq(employeeRole.organizationId, scopedOrgId)
						: undefined,
				),
			)
			.limit(1);
		if (!target) return { ok: false, reason: "NOT_FOUND" };

		const [org] = await tx
			.select({ id: organization.id })
			.from(organization)
			.where(
				and(
					eq(organization.id, target.organizationId),
					isNull(organization.deletedAt),
				),
			)
			.limit(1);
		if (!org) return { ok: false, reason: "RESTORE_PARENT_INACTIVE" };

		const [nameDup] = await tx
			.select({ id: employeeRole.id })
			.from(employeeRole)
			.where(
				and(
					eq(employeeRole.organizationId, target.organizationId),
					eq(employeeRole.name, target.name),
					isNull(employeeRole.deletedAt),
					ne(employeeRole.id, target.id),
				),
			)
			.limit(1);
		if (nameDup) return { ok: false, reason: "RESTORE_CONFLICT_NAME" };

		if (target.code) {
			const [codeDup] = await tx
				.select({ id: employeeRole.id })
				.from(employeeRole)
				.where(
					and(
						eq(employeeRole.organizationId, target.organizationId),
						eq(employeeRole.code, target.code),
						isNull(employeeRole.deletedAt),
						ne(employeeRole.id, target.id),
					),
				)
				.limit(1);
			if (codeDup) return { ok: false, reason: "RESTORE_CONFLICT_CODE" };
		}

		await tx
			.update(employeeRole)
			.set({ deletedAt: null, deletedBy: null })
			.where(eq(employeeRole.id, target.id));

		return {
			ok: true,
			organizationId: target.organizationId,
			recordCode: target.code ?? target.name,
		};
	});
}

export async function restoreOrganizationInDb(
	id: string,
): Promise<RestoreOutcome> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select()
			.from(organization)
			.where(and(eq(organization.id, id), isNotNull(organization.deletedAt)))
			.limit(1);
		if (!target) return { ok: false, reason: "NOT_FOUND" };

		const [slugDup] = await tx
			.select({ id: organization.id })
			.from(organization)
			.where(
				and(
					eq(organization.slug, target.slug),
					isNull(organization.deletedAt),
					ne(organization.id, target.id),
				),
			)
			.limit(1);
		if (slugDup) return { ok: false, reason: "RESTORE_CONFLICT_SLUG" };

		await tx
			.update(organization)
			.set({ deletedAt: null, deletedBy: null })
			.where(eq(organization.id, target.id));

		return {
			ok: true,
			organizationId: target.id,
			recordCode: target.slug,
		};
	});
}

export async function hardDeleteEmployeeInDb(
	id: string,
	scopedOrgId: string | null,
	onlyTrashed = false,
): Promise<HardDeleteOutcome | null> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select({
				id: employee.id,
				organizationId: employee.organizationId,
				employeeCode: employee.employeeCode,
				avatarStorageKey: employee.avatarStorageKey,
			})
			.from(employee)
			.where(
				and(
					eq(employee.id, id),
					scopedOrgId ? eq(employee.organizationId, scopedOrgId) : undefined,
					onlyTrashed ? isNotNull(employee.deletedAt) : undefined,
				),
			)
			.limit(1);
		if (!target) return null;

		const attachments = await tx
			.select({ storageKey: employeeAttachment.storageKey })
			.from(employeeAttachment)
			.where(eq(employeeAttachment.employeeId, target.id));

		await tx.delete(employee).where(eq(employee.id, target.id));

		const storageKeys = [
			...(target.avatarStorageKey ? [target.avatarStorageKey] : []),
			...attachments.map((a) => a.storageKey),
		];
		return {
			id: target.id,
			organizationId: target.organizationId,
			recordCode: target.employeeCode,
			storageKeys,
		};
	});
}

export async function hardDeleteProjectInDb(
	id: string,
	scopedOrgId: string | null,
	onlyTrashed = false,
): Promise<HardDeleteOutcome | null> {
	const [deleted] = await db
		.delete(project)
		.where(
			and(
				eq(project.id, id),
				scopedOrgId ? eq(project.organizationId, scopedOrgId) : undefined,
				onlyTrashed ? isNotNull(project.deletedAt) : undefined,
			),
		)
		.returning({
			id: project.id,
			organizationId: project.organizationId,
			projectCode: project.projectCode,
		});
	if (!deleted) return null;
	return {
		id: deleted.id,
		organizationId: deleted.organizationId,
		recordCode: deleted.projectCode,
		storageKeys: [],
	};
}

export async function hardDeleteTimesheetInDb(
	id: string,
	scopedOrgId: string | null,
	scopedEmployeeId: string | null,
	onlyTrashed = false,
): Promise<HardDeleteOutcome | null> {
	const [deleted] = await db
		.delete(timesheet)
		.where(
			and(
				eq(timesheet.id, id),
				scopedOrgId ? eq(timesheet.organizationId, scopedOrgId) : undefined,
				scopedEmployeeId
					? eq(timesheet.employeeId, scopedEmployeeId)
					: undefined,
				onlyTrashed ? isNotNull(timesheet.deletedAt) : undefined,
			),
		)
		.returning({
			id: timesheet.id,
			organizationId: timesheet.organizationId,
			periodStart: timesheet.periodStart,
			periodEnd: timesheet.periodEnd,
		});
	if (!deleted) return null;
	return {
		id: deleted.id,
		organizationId: deleted.organizationId,
		recordCode: `${deleted.periodStart}..${deleted.periodEnd}`,
		storageKeys: [],
	};
}

export async function hardDeleteTimesheetEntryInDb(
	id: string,
	scopedOrgId: string | null,
	scopedEmployeeId: string | null,
	onlyTrashed = false,
): Promise<HardDeleteOutcome | null> {
	return db.transaction(async (tx) => {
		if (scopedEmployeeId) {
			const [owned] = await tx
				.select({ id: timesheetEntry.id })
				.from(timesheetEntry)
				.innerJoin(timesheet, eq(timesheetEntry.timesheetId, timesheet.id))
				.where(
					and(
						eq(timesheetEntry.id, id),
						eq(timesheet.employeeId, scopedEmployeeId),
					),
				)
				.limit(1);
			if (!owned) return null;
		}

		const [deleted] = await tx
			.delete(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.id, id),
					scopedOrgId
						? eq(timesheetEntry.organizationId, scopedOrgId)
						: undefined,
					onlyTrashed ? isNotNull(timesheetEntry.deletedAt) : undefined,
				),
			)
			.returning({
				id: timesheetEntry.id,
				organizationId: timesheetEntry.organizationId,
				timesheetId: timesheetEntry.timesheetId,
				workDate: timesheetEntry.workDate,
				fromTime: timesheetEntry.fromTime,
				toTime: timesheetEntry.toTime,
			});
		if (!deleted) return null;

		const [agg] = await tx
			.select({
				total: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.timesheetId, deleted.timesheetId),
					isNull(timesheetEntry.deletedAt),
				),
			);

		await tx
			.update(timesheet)
			.set({ totalMinutes: agg?.total ?? 0 })
			.where(eq(timesheet.id, deleted.timesheetId));

		return {
			id: deleted.id,
			organizationId: deleted.organizationId,
			recordCode: `${deleted.workDate} ${deleted.fromTime}-${deleted.toTime}`,
			storageKeys: [],
		};
	});
}

export async function hardDeleteEmployeeRoleInDb(
	id: string,
	scopedOrgId: string | null,
	onlyTrashed = false,
): Promise<HardDeleteOutcome | null> {
	const [deleted] = await db
		.delete(employeeRole)
		.where(
			and(
				eq(employeeRole.id, id),
				scopedOrgId ? eq(employeeRole.organizationId, scopedOrgId) : undefined,
				onlyTrashed ? isNotNull(employeeRole.deletedAt) : undefined,
			),
		)
		.returning({
			id: employeeRole.id,
			organizationId: employeeRole.organizationId,
			name: employeeRole.name,
			code: employeeRole.code,
		});
	if (!deleted) return null;
	return {
		id: deleted.id,
		organizationId: deleted.organizationId,
		recordCode: deleted.code ?? deleted.name,
		storageKeys: [],
	};
}

export async function hardDeleteOrganizationInDb(
	id: string,
	onlyTrashed = false,
): Promise<HardDeleteOutcome | null> {
	return db.transaction(async (tx) => {
		const [target] = await tx
			.select({
				id: organization.id,
				slug: organization.slug,
				logoStorageKey: organization.logoStorageKey,
			})
			.from(organization)
			.where(
				and(
					eq(organization.id, id),
					onlyTrashed ? isNotNull(organization.deletedAt) : undefined,
				),
			)
			.limit(1);
		if (!target) return null;

		const empAvatars = await tx
			.select({ avatarStorageKey: employee.avatarStorageKey })
			.from(employee)
			.where(eq(employee.organizationId, target.id));

		const attachments = await tx
			.select({ storageKey: employeeAttachment.storageKey })
			.from(employeeAttachment)
			.where(eq(employeeAttachment.organizationId, target.id));

		await tx.delete(organization).where(eq(organization.id, target.id));

		const storageKeys = [
			...(target.logoStorageKey ? [target.logoStorageKey] : []),
			...empAvatars
				.map((e) => e.avatarStorageKey)
				.filter((k): k is string => Boolean(k)),
			...attachments.map((a) => a.storageKey),
		];
		return {
			id: target.id,
			organizationId: target.id,
			recordCode: target.slug,
			storageKeys,
		};
	});
}

export async function purgeExpiredTrashFromDb(cutoff: Date): Promise<{
	purgedCountsByEntity: Record<TrashEntityType, number>;
	storageKeys: string[];
}> {
	return db.transaction(async (tx) => {
		const storageKeys: string[] = [];

		// 1. timesheet_entry
		const deletedEntries = await tx
			.delete(timesheetEntry)
			.where(
				and(
					isNotNull(timesheetEntry.deletedAt),
					lte(timesheetEntry.deletedAt, cutoff),
				),
			)
			.returning({ id: timesheetEntry.id });

		// 2. timesheet
		const deletedTimesheets = await tx
			.delete(timesheet)
			.where(
				and(isNotNull(timesheet.deletedAt), lte(timesheet.deletedAt, cutoff)),
			)
			.returning({ id: timesheet.id });

		// 3. project
		const deletedProjects = await tx
			.delete(project)
			.where(and(isNotNull(project.deletedAt), lte(project.deletedAt, cutoff)))
			.returning({ id: project.id });

		// 4. employee (collect storage keys first)
		const expiredEmployees = await tx
			.select({
				id: employee.id,
				avatarStorageKey: employee.avatarStorageKey,
			})
			.from(employee)
			.where(
				and(isNotNull(employee.deletedAt), lte(employee.deletedAt, cutoff)),
			);
		if (expiredEmployees.length > 0) {
			const empIds = expiredEmployees.map((e) => e.id);
			const empAttachments = await tx
				.select({ storageKey: employeeAttachment.storageKey })
				.from(employeeAttachment)
				.where(inArray(employeeAttachment.employeeId, empIds));
			for (const e of expiredEmployees) {
				if (e.avatarStorageKey) storageKeys.push(e.avatarStorageKey);
			}
			for (const a of empAttachments) {
				storageKeys.push(a.storageKey);
			}
			await tx.delete(employee).where(inArray(employee.id, empIds));
		}

		// 5. employee_role
		const deletedRoles = await tx
			.delete(employeeRole)
			.where(
				and(
					isNotNull(employeeRole.deletedAt),
					lte(employeeRole.deletedAt, cutoff),
				),
			)
			.returning({ id: employeeRole.id });

		// 6. organization (collect storage keys first)
		const expiredOrgs = await tx
			.select({
				id: organization.id,
				logoStorageKey: organization.logoStorageKey,
			})
			.from(organization)
			.where(
				and(
					isNotNull(organization.deletedAt),
					lte(organization.deletedAt, cutoff),
				),
			);
		if (expiredOrgs.length > 0) {
			const orgIds = expiredOrgs.map((o) => o.id);
			const orgEmpAvatars = await tx
				.select({ avatarStorageKey: employee.avatarStorageKey })
				.from(employee)
				.where(inArray(employee.organizationId, orgIds));
			const orgAttachments = await tx
				.select({ storageKey: employeeAttachment.storageKey })
				.from(employeeAttachment)
				.where(inArray(employeeAttachment.organizationId, orgIds));
			for (const o of expiredOrgs) {
				if (o.logoStorageKey) storageKeys.push(o.logoStorageKey);
			}
			for (const e of orgEmpAvatars) {
				if (e.avatarStorageKey) storageKeys.push(e.avatarStorageKey);
			}
			for (const a of orgAttachments) {
				storageKeys.push(a.storageKey);
			}
			await tx.delete(organization).where(inArray(organization.id, orgIds));
		}

		return {
			purgedCountsByEntity: {
				timesheet_entry: deletedEntries.length,
				timesheet: deletedTimesheets.length,
				project: deletedProjects.length,
				employee: expiredEmployees.length,
				employee_role: deletedRoles.length,
				organization: expiredOrgs.length,
			},
			storageKeys: [...new Set(storageKeys)],
		};
	});
}
