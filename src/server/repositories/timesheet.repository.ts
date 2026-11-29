import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index";
import {
	employee,
	organization,
	project,
	projectMember,
	type TimesheetStatus,
	type TimesheetWorkType,
	timesheet,
	timesheetEntry,
	user,
} from "#/db/schema";

export interface TimesheetEntryRecord {
	id: string;
	organizationId: string;
	timesheetId: string;
	workDate: string;
	fromTime: string;
	toTime: string;
	durationMinutes: number;
	projectId: string;
	workType: TimesheetWorkType;
	description: string;
}

export interface TimesheetWithEntries {
	id: string;
	organizationId: string;
	employeeId: string;
	periodStart: string;
	periodEnd: string;
	status: TimesheetStatus;
	totalMinutes: number;
	notes: string | null;
	submittedAt: Date | null;
	reviewedByUserId: string | null;
	reviewedAt: Date | null;
	rejectionReason: string | null;
	createdAt: Date;
	updatedAt: Date;
	entries: TimesheetEntryRecord[];
}

export async function listAssignedProjectsForEmployee(
	organizationId: string,
	employeeId: string,
): Promise<Array<{ id: string; projectCode: string; name: string }>> {
	const rows = await db
		.selectDistinct({
			id: project.id,
			projectCode: project.projectCode,
			name: project.name,
		})
		.from(projectMember)
		.innerJoin(project, eq(projectMember.projectId, project.id))
		.where(
			and(
				eq(projectMember.organizationId, organizationId),
				eq(projectMember.employeeId, employeeId),
				eq(project.organizationId, organizationId),
				isNull(project.deletedAt),
			),
		)
		.orderBy(asc(project.name));

	return rows;
}

export async function findActiveTimesheetById(
	organizationId: string,
	timesheetId: string,
): Promise<TimesheetWithEntries | null> {
	const [header] = await db
		.select()
		.from(timesheet)
		.where(
			and(
				eq(timesheet.organizationId, organizationId),
				eq(timesheet.id, timesheetId),
				isNull(timesheet.deletedAt),
			),
		)
		.limit(1);

	if (!header) {
		return null;
	}

	const entries = await db
		.select({
			id: timesheetEntry.id,
			organizationId: timesheetEntry.organizationId,
			timesheetId: timesheetEntry.timesheetId,
			workDate: timesheetEntry.workDate,
			fromTime: timesheetEntry.fromTime,
			toTime: timesheetEntry.toTime,
			durationMinutes: timesheetEntry.durationMinutes,
			projectId: timesheetEntry.projectId,
			workType: timesheetEntry.workType,
			description: timesheetEntry.description,
		})
		.from(timesheetEntry)
		.where(
			and(
				eq(timesheetEntry.organizationId, organizationId),
				eq(timesheetEntry.timesheetId, header.id),
				isNull(timesheetEntry.deletedAt),
			),
		)
		.orderBy(asc(timesheetEntry.workDate), asc(timesheetEntry.fromTime));

	return {
		...header,
		entries,
	};
}

export async function listActiveTimesheetsByEmployee(
	organizationId: string,
	employeeId: string,
): Promise<TimesheetWithEntries[]> {
	const headers = await db
		.select()
		.from(timesheet)
		.where(
			and(
				eq(timesheet.organizationId, organizationId),
				eq(timesheet.employeeId, employeeId),
				isNull(timesheet.deletedAt),
			),
		)
		.orderBy(desc(timesheet.periodStart));

	if (headers.length === 0) {
		return [];
	}

	const ids = headers.map((h) => h.id);
	const allEntries = await db
		.select({
			id: timesheetEntry.id,
			organizationId: timesheetEntry.organizationId,
			timesheetId: timesheetEntry.timesheetId,
			workDate: timesheetEntry.workDate,
			fromTime: timesheetEntry.fromTime,
			toTime: timesheetEntry.toTime,
			durationMinutes: timesheetEntry.durationMinutes,
			projectId: timesheetEntry.projectId,
			workType: timesheetEntry.workType,
			description: timesheetEntry.description,
		})
		.from(timesheetEntry)
		.where(
			and(
				eq(timesheetEntry.organizationId, organizationId),
				inArray(timesheetEntry.timesheetId, ids),
				isNull(timesheetEntry.deletedAt),
			),
		)
		.orderBy(asc(timesheetEntry.workDate), asc(timesheetEntry.fromTime));

	const byTimesheet = new Map<string, TimesheetEntryRecord[]>();
	for (const entry of allEntries) {
		const list = byTimesheet.get(entry.timesheetId) ?? [];
		list.push(entry);
		byTimesheet.set(entry.timesheetId, list);
	}

	return headers.map((header) => ({
		...header,
		entries: byTimesheet.get(header.id) ?? [],
	}));
}

export async function listSubmittedTimesheetsForOrg(
	organizationId: string,
): Promise<TimesheetWithEntries[]> {
	const headers = await db
		.select()
		.from(timesheet)
		.where(
			and(
				eq(timesheet.organizationId, organizationId),
				eq(timesheet.status, "SUBMITTED"),
				isNull(timesheet.deletedAt),
			),
		)
		.orderBy(desc(timesheet.submittedAt));

	if (headers.length === 0) {
		return [];
	}

	const ids = headers.map((h) => h.id);
	const allEntries = await db
		.select({
			id: timesheetEntry.id,
			organizationId: timesheetEntry.organizationId,
			timesheetId: timesheetEntry.timesheetId,
			workDate: timesheetEntry.workDate,
			fromTime: timesheetEntry.fromTime,
			toTime: timesheetEntry.toTime,
			durationMinutes: timesheetEntry.durationMinutes,
			projectId: timesheetEntry.projectId,
			workType: timesheetEntry.workType,
			description: timesheetEntry.description,
		})
		.from(timesheetEntry)
		.where(
			and(
				eq(timesheetEntry.organizationId, organizationId),
				inArray(timesheetEntry.timesheetId, ids),
				isNull(timesheetEntry.deletedAt),
			),
		)
		.orderBy(asc(timesheetEntry.workDate), asc(timesheetEntry.fromTime));

	const byTimesheet = new Map<string, TimesheetEntryRecord[]>();
	for (const entry of allEntries) {
		const list = byTimesheet.get(entry.timesheetId) ?? [];
		list.push(entry);
		byTimesheet.set(entry.timesheetId, list);
	}

	return headers.map((header) => ({
		...header,
		entries: byTimesheet.get(header.id) ?? [],
	}));
}

export async function upsertTimesheetWithEntries(params: {
	id: string;
	isNew: boolean;
	organizationId: string;
	employeeId: string;
	periodStart: string;
	periodEnd: string;
	notes: string | null;
	totalMinutes: number;
	entries: Array<{
		workDate: string;
		fromTime: string;
		toTime: string;
		durationMinutes: number;
		projectId: string;
		workType: TimesheetWorkType;
		description: string;
	}>;
}): Promise<TimesheetWithEntries> {
	await db.transaction(async (tx) => {
		if (params.isNew) {
			await tx.insert(timesheet).values({
				id: params.id,
				organizationId: params.organizationId,
				employeeId: params.employeeId,
				periodStart: params.periodStart,
				periodEnd: params.periodEnd,
				status: "DRAFT",
				totalMinutes: params.totalMinutes,
				notes: params.notes,
			});
		} else {
			await tx
				.update(timesheet)
				.set({
					periodStart: params.periodStart,
					periodEnd: params.periodEnd,
					notes: params.notes,
					totalMinutes: params.totalMinutes,
					status: "DRAFT",
				})
				.where(
					and(
						eq(timesheet.organizationId, params.organizationId),
						eq(timesheet.id, params.id),
						isNull(timesheet.deletedAt),
					),
				);

			await tx
				.delete(timesheetEntry)
				.where(
					and(
						eq(timesheetEntry.organizationId, params.organizationId),
						eq(timesheetEntry.timesheetId, params.id),
					),
				);
		}

		if (params.entries.length > 0) {
			await tx.insert(timesheetEntry).values(
				params.entries.map((entry) => ({
					id: crypto.randomUUID(),
					organizationId: params.organizationId,
					timesheetId: params.id,
					workDate: entry.workDate,
					fromTime: entry.fromTime,
					toTime: entry.toTime,
					durationMinutes: entry.durationMinutes,
					projectId: entry.projectId,
					workType: entry.workType,
					description: entry.description,
				})),
			);
		}
	});

	const loaded = await findActiveTimesheetById(
		params.organizationId,
		params.id,
	);
	if (!loaded) {
		throw new Error("Failed to reload saved timesheet");
	}
	return loaded;
}

export async function updateTimesheetStatus(
	organizationId: string,
	timesheetId: string,
	values: {
		status: TimesheetStatus;
		submittedAt?: Date | null;
		reviewedByUserId?: string | null;
		reviewedAt?: Date | null;
		rejectionReason?: string | null;
	},
): Promise<TimesheetWithEntries | null> {
	await db
		.update(timesheet)
		.set(values)
		.where(
			and(
				eq(timesheet.organizationId, organizationId),
				eq(timesheet.id, timesheetId),
				isNull(timesheet.deletedAt),
			),
		);

	return findActiveTimesheetById(organizationId, timesheetId);
}

export interface TimesheetExportEntry extends TimesheetEntryRecord {
	projectCode: string;
	projectName: string;
}

export interface TimesheetExportRecord {
	id: string;
	organizationId: string;
	organizationName: string;
	employeeId: string;
	employeeCode: string;
	employeeName: string;
	periodStart: string;
	periodEnd: string;
	status: TimesheetStatus;
	totalMinutes: number;
	notes: string | null;
	submittedAt: Date | null;
	reviewedByUserId: string | null;
	reviewedByName: string | null;
	reviewedAt: Date | null;
	rejectionReason: string | null;
	entries: TimesheetExportEntry[];
}

export async function findActiveTimesheetsForExport(params: {
	timesheetIds: string[];
	scopedOrganizationId: string | null;
}): Promise<TimesheetExportRecord[]> {
	if (params.timesheetIds.length === 0) return [];

	const conditions = [
		isNull(timesheet.deletedAt),
		inArray(timesheet.id, params.timesheetIds),
	];
	if (params.scopedOrganizationId) {
		conditions.push(eq(timesheet.organizationId, params.scopedOrganizationId));
	}

	const headers = await db
		.select({
			id: timesheet.id,
			organizationId: timesheet.organizationId,
			organizationName: organization.name,
			employeeId: timesheet.employeeId,
			employeeCode: employee.employeeCode,
			employeeFirstName: employee.firstName,
			employeeLastName: employee.lastName,
			periodStart: timesheet.periodStart,
			periodEnd: timesheet.periodEnd,
			status: timesheet.status,
			totalMinutes: timesheet.totalMinutes,
			notes: timesheet.notes,
			submittedAt: timesheet.submittedAt,
			reviewedByUserId: timesheet.reviewedByUserId,
			reviewedByName: user.name,
			reviewedAt: timesheet.reviewedAt,
			rejectionReason: timesheet.rejectionReason,
		})
		.from(timesheet)
		.innerJoin(organization, eq(timesheet.organizationId, organization.id))
		.innerJoin(employee, eq(timesheet.employeeId, employee.id))
		.leftJoin(user, eq(timesheet.reviewedByUserId, user.id))
		.where(and(...conditions))
		.orderBy(desc(timesheet.periodStart), asc(employee.employeeCode));

	if (headers.length === 0) {
		return [];
	}

	const ids = headers.map((h) => h.id);
	const allEntries = await db
		.select({
			id: timesheetEntry.id,
			organizationId: timesheetEntry.organizationId,
			timesheetId: timesheetEntry.timesheetId,
			workDate: timesheetEntry.workDate,
			fromTime: timesheetEntry.fromTime,
			toTime: timesheetEntry.toTime,
			durationMinutes: timesheetEntry.durationMinutes,
			projectId: timesheetEntry.projectId,
			projectCode: project.projectCode,
			projectName: project.name,
			workType: timesheetEntry.workType,
			description: timesheetEntry.description,
		})
		.from(timesheetEntry)
		.innerJoin(project, eq(timesheetEntry.projectId, project.id))
		.where(
			and(
				inArray(timesheetEntry.timesheetId, ids),
				isNull(timesheetEntry.deletedAt),
			),
		)
		.orderBy(asc(timesheetEntry.workDate), asc(timesheetEntry.fromTime));

	const byTimesheet = new Map<string, TimesheetExportEntry[]>();
	for (const entry of allEntries) {
		const list = byTimesheet.get(entry.timesheetId) ?? [];
		list.push(entry);
		byTimesheet.set(entry.timesheetId, list);
	}

	return headers.map((h) => ({
		id: h.id,
		organizationId: h.organizationId,
		organizationName: h.organizationName,
		employeeId: h.employeeId,
		employeeCode: h.employeeCode,
		employeeName: `${h.employeeFirstName} ${h.employeeLastName}`.trim(),
		periodStart: h.periodStart,
		periodEnd: h.periodEnd,
		status: h.status,
		totalMinutes: h.totalMinutes,
		notes: h.notes,
		submittedAt: h.submittedAt,
		reviewedByUserId: h.reviewedByUserId,
		reviewedByName: h.reviewedByName ?? null,
		reviewedAt: h.reviewedAt,
		rejectionReason: h.rejectionReason,
		entries: byTimesheet.get(h.id) ?? [],
	}));
}

export async function softDeleteTimesheetById(
	organizationId: string,
	timesheetId: string,
	deletedBy: string,
): Promise<{ id: string; periodStart: string; periodEnd: string } | null> {
	const [deleted] = await db
		.update(timesheet)
		.set({ deletedAt: new Date(), deletedBy })
		.where(
			and(
				eq(timesheet.organizationId, organizationId),
				eq(timesheet.id, timesheetId),
				isNull(timesheet.deletedAt),
			),
		)
		.returning({
			id: timesheet.id,
			periodStart: timesheet.periodStart,
			periodEnd: timesheet.periodEnd,
		});
	return deleted ?? null;
}

export async function softDeleteTimesheetEntryById(
	organizationId: string,
	entryId: string,
	deletedBy: string,
): Promise<{
	id: string;
	timesheetId: string;
	workDate: string;
	fromTime: string;
	toTime: string;
	totalMinutes: number;
} | null> {
	return db.transaction(async (tx) => {
		const [deleted] = await tx
			.update(timesheetEntry)
			.set({ deletedAt: new Date(), deletedBy })
			.where(
				and(
					eq(timesheetEntry.organizationId, organizationId),
					eq(timesheetEntry.id, entryId),
					isNull(timesheetEntry.deletedAt),
				),
			)
			.returning({
				id: timesheetEntry.id,
				timesheetId: timesheetEntry.timesheetId,
				workDate: timesheetEntry.workDate,
				fromTime: timesheetEntry.fromTime,
				toTime: timesheetEntry.toTime,
			});
		if (!deleted) {
			return null;
		}

		const [agg] = await tx
			.select({
				total: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.organizationId, organizationId),
					eq(timesheetEntry.timesheetId, deleted.timesheetId),
					isNull(timesheetEntry.deletedAt),
				),
			);
		const totalMinutes = agg?.total ?? 0;

		await tx
			.update(timesheet)
			.set({ totalMinutes })
			.where(
				and(
					eq(timesheet.organizationId, organizationId),
					eq(timesheet.id, deleted.timesheetId),
				),
			);

		return { ...deleted, totalMinutes };
	});
}

export async function hardDeleteTimesheetById(
	organizationId: string,
	timesheetId: string,
): Promise<{ id: string; periodStart: string; periodEnd: string } | null> {
	const [deleted] = await db
		.delete(timesheet)
		.where(
			and(
				eq(timesheet.organizationId, organizationId),
				eq(timesheet.id, timesheetId),
			),
		)
		.returning({
			id: timesheet.id,
			periodStart: timesheet.periodStart,
			periodEnd: timesheet.periodEnd,
		});
	return deleted ?? null;
}

export async function hardDeleteTimesheetEntryById(
	organizationId: string,
	entryId: string,
): Promise<{
	id: string;
	timesheetId: string;
	workDate: string;
	fromTime: string;
	toTime: string;
	totalMinutes: number;
} | null> {
	return db.transaction(async (tx) => {
		const [deleted] = await tx
			.delete(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.organizationId, organizationId),
					eq(timesheetEntry.id, entryId),
				),
			)
			.returning({
				id: timesheetEntry.id,
				timesheetId: timesheetEntry.timesheetId,
				workDate: timesheetEntry.workDate,
				fromTime: timesheetEntry.fromTime,
				toTime: timesheetEntry.toTime,
			});
		if (!deleted) {
			return null;
		}

		const [agg] = await tx
			.select({
				total: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.where(
				and(
					eq(timesheetEntry.organizationId, organizationId),
					eq(timesheetEntry.timesheetId, deleted.timesheetId),
					isNull(timesheetEntry.deletedAt),
				),
			);
		const totalMinutes = agg?.total ?? 0;

		await tx
			.update(timesheet)
			.set({ totalMinutes })
			.where(
				and(
					eq(timesheet.organizationId, organizationId),
					eq(timesheet.id, deleted.timesheetId),
				),
			);

		return { ...deleted, totalMinutes };
	});
}
