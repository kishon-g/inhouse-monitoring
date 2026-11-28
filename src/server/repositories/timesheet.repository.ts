import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "#/db/index";
import {
	project,
	projectMember,
	type TimesheetStatus,
	type TimesheetWorkType,
	timesheet,
	timesheetEntry,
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
