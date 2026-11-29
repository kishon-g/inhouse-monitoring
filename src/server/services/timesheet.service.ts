import crypto from "node:crypto";
import {
	computeDurationMinutes,
	type ExportTimesheetsInput,
	type ReviewTimesheetInput,
	type SaveTimesheetDraftInput,
} from "#/features/timesheets/schemas";
import { recordAuditLog } from "#/server/audit/audit.service";
import {
	AuthError,
	requireConcreteOrgScope,
	requireOrgScope,
} from "#/server/auth/guards";
import { hasRolePermission } from "#/server/permissions/rbac";
import {
	findActiveEmployeeById,
	findActiveEmployeeByUserId,
} from "#/server/repositories/employee.repository";
import { findEmployeeRoleById } from "#/server/repositories/employee-role.repository";
import {
	findActiveTimesheetById,
	findActiveTimesheetsForExport,
	hardDeleteTimesheetById,
	hardDeleteTimesheetEntryById,
	listActiveTimesheetsByEmployee,
	listAssignedProjectsForEmployee,
	listSubmittedTimesheetsForOrg,
	softDeleteTimesheetById,
	softDeleteTimesheetEntryById,
	type TimesheetExportRecord,
	type TimesheetWithEntries,
	updateTimesheetStatus,
	upsertTimesheetWithEntries,
} from "#/server/repositories/timesheet.repository";

export class TimesheetError extends Error {
	readonly code:
		| "EMPLOYEE_PROFILE_REQUIRED"
		| "NOT_FOUND"
		| "INVALID_STATUS_TRANSITION"
		| "UNASSIGNED_PROJECT"
		| "EMPTY_TIMESHEET"
		| "SELF_APPROVAL_BLOCKED";

	constructor(code: TimesheetError["code"], message: string) {
		super(message);
		this.name = "TimesheetError";
		this.code = code;
	}
}

export async function listMyTimesheets(
	targetOrganizationId?: string | null,
): Promise<TimesheetWithEntries[]> {
	const { session, organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"timesheets.own.manage",
	);
	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		return [];
	}
	return listActiveTimesheetsByEmployee(organizationId, emp.id);
}

export async function listMyAssignedProjects(
	targetOrganizationId?: string | null,
): Promise<Array<{ id: string; projectCode: string; name: string }>> {
	const { session, organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"timesheets.own.manage",
	);
	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		return [];
	}
	return listAssignedProjectsForEmployee(organizationId, emp.id);
}

export async function saveTimesheetDraft(
	input: SaveTimesheetDraftInput,
): Promise<TimesheetWithEntries> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"timesheets.own.manage",
	);
	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		throw new TimesheetError(
			"EMPLOYEE_PROFILE_REQUIRED",
			"An active employee profile is required to log timesheets.",
		);
	}

	let isNew = true;
	let timesheetId: string = crypto.randomUUID();
	if (input.timesheetId) {
		const existing = await findActiveTimesheetById(
			organizationId,
			input.timesheetId,
		);
		if (!existing || existing.employeeId !== emp.id) {
			throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
		}
		if (existing.status !== "DRAFT" && existing.status !== "REJECTED") {
			throw new TimesheetError(
				"INVALID_STATUS_TRANSITION",
				`Timesheets in '${existing.status}' status cannot be edited.`,
			);
		}
		isNew = false;
		timesheetId = existing.id;
	}

	if (input.entries.length > 0) {
		const assigned = await listAssignedProjectsForEmployee(
			organizationId,
			emp.id,
		);
		const assignedIds = new Set(assigned.map((p) => p.id));
		for (const entry of input.entries) {
			if (!assignedIds.has(entry.projectId)) {
				throw new TimesheetError(
					"UNASSIGNED_PROJECT",
					"You can only log time against projects assigned to you in your organization.",
				);
			}
		}
	}

	const computedEntries = input.entries.map((entry) => ({
		...entry,
		durationMinutes: computeDurationMinutes(entry.fromTime, entry.toTime),
	}));
	const totalMinutes = computedEntries.reduce(
		(sum, entry) => sum + entry.durationMinutes,
		0,
	);

	// Period is not user input: derive it from the entries (fallback: today).
	const workDates = computedEntries.map((e) => e.workDate).sort();
	const todayIso = new Date().toISOString().slice(0, 10);
	const periodStart = workDates[0] ?? todayIso;
	const periodEnd = workDates[workDates.length - 1] ?? todayIso;

	return upsertTimesheetWithEntries({
		id: timesheetId,
		isNew,
		organizationId,
		employeeId: emp.id,
		periodStart,
		periodEnd,
		notes: input.notes ?? null,
		totalMinutes,
		entries: computedEntries,
	});
}

export async function submitTimesheet(
	timesheetId: string,
	targetOrganizationId?: string | null,
): Promise<TimesheetWithEntries> {
	const { session, organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"timesheets.own.manage",
	);
	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		throw new TimesheetError(
			"EMPLOYEE_PROFILE_REQUIRED",
			"An active employee profile is required to submit timesheets.",
		);
	}

	const existing = await findActiveTimesheetById(organizationId, timesheetId);
	if (!existing || existing.employeeId !== emp.id) {
		throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
	}
	if (existing.status !== "DRAFT" && existing.status !== "REJECTED") {
		throw new TimesheetError(
			"INVALID_STATUS_TRANSITION",
			`Only DRAFT or REJECTED timesheets can be submitted.`,
		);
	}
	if (existing.entries.length === 0) {
		throw new TimesheetError(
			"EMPTY_TIMESHEET",
			"Add at least one timesheet entry before submitting.",
		);
	}

	const updated = await updateTimesheetStatus(organizationId, existing.id, {
		status: "SUBMITTED",
		submittedAt: new Date(),
		rejectionReason: null,
	});
	if (!updated) {
		throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "timesheet.submitted",
		resource: "timesheet",
		resourceId: updated.id,
		metadata: {
			organizationId,
			periodStart: updated.periodStart,
			periodEnd: updated.periodEnd,
			totalMinutes: updated.totalMinutes,
		},
	});

	return updated;
}

export async function listReviewQueueTimesheets(
	targetOrganizationId?: string | null,
): Promise<TimesheetWithEntries[]> {
	const { organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"timesheets.review",
	);
	return listSubmittedTimesheetsForOrg(organizationId);
}

export async function reviewTimesheet(
	input: ReviewTimesheetInput,
): Promise<TimesheetWithEntries> {
	const { session, organizationId, isSuperAdmin } =
		await requireConcreteOrgScope(input.organizationId);

	const existing = await findActiveTimesheetById(
		organizationId,
		input.timesheetId,
	);
	if (!existing) {
		throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
	}
	if (existing.status !== "SUBMITTED") {
		throw new TimesheetError(
			"INVALID_STATUS_TRANSITION",
			"Only SUBMITTED timesheets can be reviewed.",
		);
	}

	const owner = await findActiveEmployeeById(
		organizationId,
		existing.employeeId,
	);
	if (!owner) {
		throw new TimesheetError("NOT_FOUND", "Timesheet owner not found.");
	}

	// Self-approval is strictly blocked for non-SUPER_ADMIN callers
	if (!isSuperAdmin && owner.userId === session.user.id) {
		throw new AuthError("SELF_APPROVAL_BLOCKED", 403);
	}

	// Verify reviewer authority: SUPER_ADMIN, org ADMIN, direct manager, or higher-ranked approving role
	if (!isSuperAdmin && session.user.role !== "ADMIN") {
		const reviewerEmp = await findActiveEmployeeByUserId(
			organizationId,
			session.user.id,
		);
		if (!reviewerEmp) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const isDirectManager = owner.managerEmployeeId === reviewerEmp.id;
		let hasHigherApprovingRole = false;
		if (!isDirectManager) {
			const [reviewerRole, ownerRole] = await Promise.all([
				findEmployeeRoleById(organizationId, reviewerEmp.employeeRoleId),
				findEmployeeRoleById(organizationId, owner.employeeRoleId),
			]);
			if (
				reviewerRole?.canApproveTimesheets &&
				ownerRole &&
				reviewerRole.hierarchyLevel < ownerRole.hierarchyLevel
			) {
				hasHigherApprovingRole = true;
			}
		}
		if (!isDirectManager && !hasHigherApprovingRole) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
	}

	const updated = await updateTimesheetStatus(organizationId, existing.id, {
		status: input.decision,
		reviewedByUserId: session.user.id,
		reviewedAt: new Date(),
		rejectionReason:
			input.decision === "REJECTED" ? (input.rejectionReason ?? null) : null,
	});
	if (!updated) {
		throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action:
			input.decision === "APPROVED"
				? "timesheet.approved"
				: "timesheet.rejected",
		resource: "timesheet",
		resourceId: updated.id,
		metadata: {
			organizationId,
			employeeId: updated.employeeId,
			totalMinutes: updated.totalMinutes,
		},
	});

	return updated;
}

export async function getTimesheetsForExport(
	input: ExportTimesheetsInput,
): Promise<{
	items: TimesheetExportRecord[];
	exportedBy: string;
}> {
	const { session, organizationId } = await requireOrgScope(
		input.organizationId,
	);

	const items = await findActiveTimesheetsForExport({
		timesheetIds: input.timesheetIds,
		scopedOrganizationId: organizationId,
	});

	if (items.length === 0) {
		throw new TimesheetError("NOT_FOUND", "No matching timesheets found.");
	}

	const callerOrgId =
		organizationId ??
		(typeof session.user.organizationId === "string"
			? session.user.organizationId
			: null);
	const currentEmp = callerOrgId
		? await findActiveEmployeeByUserId(callerOrgId, session.user.id)
		: null;

	const isOwnOnly =
		Boolean(currentEmp) &&
		items.every((ts) => ts.employeeId === currentEmp?.id);

	if (isOwnOnly) {
		const allowed = await hasRolePermission(
			session.user.role,
			"timesheets.export.own",
		);
		if (!allowed) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
	} else {
		const allowed = await hasRolePermission(
			session.user.role,
			"timesheets.export.org",
		);
		if (!allowed) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
	}

	await recordAuditLog({
		actorId: session.user.id,
		actorEmail: session.user.email,
		actorRole: session.user.role,
		action: "timesheet.exported",
		resource: "timesheet",
		resourceId: items.length === 1 ? items[0].id : "bulk",
		metadata: {
			organizationId: organizationId ?? items[0].organizationId,
			format: input.format,
			source: input.source,
			count: items.length,
			employeeCodes: Array.from(new Set(items.map((t) => t.employeeCode))),
		},
	});

	return {
		items,
		exportedBy: session.user.name || session.user.email,
	};
}

export async function deleteTimesheet(
	id: string,
	targetOrganizationId?: string | null,
	options?: { permanent?: boolean },
): Promise<{ ok: true }> {
	const { session, organizationId, isSuperAdmin } =
		await requireConcreteOrgScope(
			targetOrganizationId,
			"timesheets.own.manage",
		);

	const existing = await findActiveTimesheetById(organizationId, id);
	if (!existing) {
		throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
	}

	const isAdminOrSuper = isSuperAdmin || session.user.role === "ADMIN";
	if (!isAdminOrSuper) {
		const emp = await findActiveEmployeeByUserId(
			organizationId,
			session.user.id,
		);
		if (!emp || existing.employeeId !== emp.id) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		if (existing.status !== "DRAFT" && existing.status !== "REJECTED") {
			throw new TimesheetError(
				"INVALID_STATUS_TRANSITION",
				`Timesheets in '${existing.status}' status cannot be deleted.`,
			);
		}
	}

	if (options?.permanent) {
		const canPermanent = await hasRolePermission(
			session.user.role,
			"trash.permanent_delete",
		);
		if (!canPermanent) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const deleted = await hardDeleteTimesheetById(organizationId, id);
		if (!deleted) {
			throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
		}
		await recordAuditLog({
			actorId: session.user.id,
			action: "timesheet.permanently_deleted",
			resource: "timesheet",
			resourceId: id,
			metadata: {
				organizationId,
				entityType: "timesheet",
				bulk: false,
				count: 1,
				recordCodes: [`${deleted.periodStart}..${deleted.periodEnd}`],
				deletedStorageCount: 0,
				fromTrash: false,
			},
		});
		return { ok: true };
	}

	const deleted = await softDeleteTimesheetById(
		organizationId,
		id,
		session.user.id,
	);
	if (!deleted) {
		throw new TimesheetError("NOT_FOUND", "Timesheet not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "timesheet.trashed",
		resource: "timesheet",
		resourceId: id,
		metadata: {
			organizationId,
			entityType: "timesheet",
			bulk: false,
			count: 1,
			recordCodes: [`${deleted.periodStart}..${deleted.periodEnd}`],
			retentionDays: 30,
		},
	});

	return { ok: true };
}

export async function deleteTimesheetEntry(
	entryId: string,
	targetOrganizationId?: string | null,
	options?: { permanent?: boolean },
): Promise<{ ok: true; totalMinutes: number }> {
	const { session, organizationId, isSuperAdmin } =
		await requireConcreteOrgScope(
			targetOrganizationId,
			"timesheets.own.manage",
		);

	const isAdminOrSuper = isSuperAdmin || session.user.role === "ADMIN";
	if (!isAdminOrSuper) {
		const emp = await findActiveEmployeeByUserId(
			organizationId,
			session.user.id,
		);
		if (!emp) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
	}

	if (options?.permanent) {
		const canPermanent = await hasRolePermission(
			session.user.role,
			"trash.permanent_delete",
		);
		if (!canPermanent) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const deleted = await hardDeleteTimesheetEntryById(organizationId, entryId);
		if (!deleted) {
			throw new TimesheetError("NOT_FOUND", "Timesheet entry not found.");
		}
		await recordAuditLog({
			actorId: session.user.id,
			action: "timesheet_entry.permanently_deleted",
			resource: "timesheet_entry",
			resourceId: entryId,
			metadata: {
				organizationId,
				entityType: "timesheet_entry",
				bulk: false,
				count: 1,
				recordCodes: [
					`${deleted.workDate} ${deleted.fromTime}-${deleted.toTime}`,
				],
				deletedStorageCount: 0,
				fromTrash: false,
			},
		});
		return { ok: true, totalMinutes: deleted.totalMinutes };
	}

	const deleted = await softDeleteTimesheetEntryById(
		organizationId,
		entryId,
		session.user.id,
	);
	if (!deleted) {
		throw new TimesheetError("NOT_FOUND", "Timesheet entry not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "timesheet_entry.trashed",
		resource: "timesheet_entry",
		resourceId: entryId,
		metadata: {
			organizationId,
			entityType: "timesheet_entry",
			bulk: false,
			count: 1,
			recordCodes: [
				`${deleted.workDate} ${deleted.fromTime}-${deleted.toTime}`,
			],
			retentionDays: 30,
		},
	});

	return { ok: true, totalMinutes: deleted.totalMinutes };
}
