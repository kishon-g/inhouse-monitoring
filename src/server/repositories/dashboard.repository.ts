import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "#/db/index";
import {
	employee,
	employeeRole,
	organization,
	project,
	type TimesheetStatus,
	type TimesheetWorkType,
	timesheet,
	timesheetEntry,
} from "#/db/schema";

export interface NamedCountPoint {
	label: string;
	value: number;
	id?: string;
}

export interface HoursSeriesPoint {
	period: string;
	hours: number;
}

export interface SuperAdminSummaryData {
	totalOrganizations: number;
	activeOrganizations: number;
	totalEmployees: number;
	totalHoursLogged: number;
	approvalRatePercent: number;
	pendingTimesheets: number;
	organizations: Array<{ id: string; name: string }>;
}

export interface SuperAdminChartsData {
	hoursTrend: HoursSeriesPoint[];
	employeesByOrg: NamedCountPoint[];
	hoursByOrg: NamedCountPoint[];
	workTypeBreakdown: NamedCountPoint[];
	timesheetStatusBreakdown: NamedCountPoint[];
}

export interface OrgAdminSummaryData {
	organizationName: string;
	totalEmployees: number;
	activeEmployees: number;
	totalHoursLogged: number;
	pendingApprovals: number;
	activeProjects: number;
}

export interface OrgAdminChartsData {
	hoursTrend: HoursSeriesPoint[];
	hoursByProject: NamedCountPoint[];
	workTypeBreakdown: NamedCountPoint[];
	employeesByDepartment: NamedCountPoint[];
	employeesByRole: NamedCountPoint[];
	timesheetStatusBreakdown: NamedCountPoint[];
	workforceByType: NamedCountPoint[];
	workforceByMode: NamedCountPoint[];
}

export interface EmployeeSummaryData {
	hasEmployeeProfile: boolean;
	hoursWorked: number;
	weeklyHoursTarget: number;
	projectsWorkedOn: number;
	averageDailyHours: number;
	latestTimesheetStatus: TimesheetStatus | null;
	actionRequiredCount: number;
}

export interface EmployeeChartsData {
	hoursTrend: HoursSeriesPoint[];
	hoursByProject: NamedCountPoint[];
	workTypeBreakdown: NamedCountPoint[];
	recentTimesheets: Array<{
		id: string;
		periodStart: string;
		periodEnd: string;
		status: TimesheetStatus;
		hours: number;
	}>;
}

export interface DashboardOrganizationOption {
	id: string;
	name: string;
}

export async function queryDashboardOrganizations(): Promise<
	DashboardOrganizationOption[]
> {
	return db
		.select({ id: organization.id, name: organization.name })
		.from(organization)
		.where(isNull(organization.deletedAt))
		.orderBy(organization.name);
}

function round1(value: number): number {
	return Math.round(value * 10) / 10;
}

export async function querySuperAdminSummary(filters: {
	organizationId?: string;
	dateFrom?: string;
	dateTo?: string;
}): Promise<SuperAdminSummaryData> {
	const orgRows = await db
		.select({
			id: organization.id,
			name: organization.name,
			status: organization.status,
		})
		.from(organization)
		.where(isNull(organization.deletedAt));

	const empWhere = [isNull(employee.deletedAt)];
	if (filters.organizationId) {
		empWhere.push(eq(employee.organizationId, filters.organizationId));
	}
	const [empCount] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(employee)
		.where(and(...empWhere));

	const entryWhere = [isNull(timesheetEntry.deletedAt)];
	if (filters.organizationId) {
		entryWhere.push(eq(timesheetEntry.organizationId, filters.organizationId));
	}
	if (filters.dateFrom) {
		entryWhere.push(gte(timesheetEntry.workDate, filters.dateFrom));
	}
	if (filters.dateTo) {
		entryWhere.push(lte(timesheetEntry.workDate, filters.dateTo));
	}
	const [hoursAgg] = await db
		.select({
			minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
		})
		.from(timesheetEntry)
		.where(and(...entryWhere));

	const tsWhere = [isNull(timesheet.deletedAt)];
	if (filters.organizationId) {
		tsWhere.push(eq(timesheet.organizationId, filters.organizationId));
	}
	const tsStatuses = await db
		.select({
			status: timesheet.status,
			count: sql<number>`count(*)::int`,
		})
		.from(timesheet)
		.where(and(...tsWhere))
		.groupBy(timesheet.status);

	const statusMap = new Map(tsStatuses.map((r) => [r.status, r.count]));
	const approved = statusMap.get("APPROVED") ?? 0;
	const submitted = statusMap.get("SUBMITTED") ?? 0;
	const rejected = statusMap.get("REJECTED") ?? 0;
	const totalReviewedOrSubmitted = approved + submitted + rejected;
	const approvalRatePercent =
		totalReviewedOrSubmitted > 0
			? round1((approved / totalReviewedOrSubmitted) * 100)
			: 0;

	const scopedOrgRows = filters.organizationId
		? orgRows.filter((o) => o.id === filters.organizationId)
		: orgRows;

	return {
		totalOrganizations: scopedOrgRows.length,
		activeOrganizations: scopedOrgRows.filter((o) => o.status === "ACTIVE")
			.length,
		totalEmployees: empCount?.count ?? 0,
		totalHoursLogged: round1((hoursAgg?.minutes ?? 0) / 60),
		approvalRatePercent,
		pendingTimesheets: submitted,
		organizations: orgRows.map((o) => ({ id: o.id, name: o.name })),
	};
}

export async function querySuperAdminCharts(filters: {
	organizationId?: string;
	dateFrom?: string;
	dateTo?: string;
}): Promise<SuperAdminChartsData> {
	const entryWhere = [isNull(timesheetEntry.deletedAt)];
	if (filters.organizationId) {
		entryWhere.push(eq(timesheetEntry.organizationId, filters.organizationId));
	}
	if (filters.dateFrom) {
		entryWhere.push(gte(timesheetEntry.workDate, filters.dateFrom));
	}
	if (filters.dateTo) {
		entryWhere.push(lte(timesheetEntry.workDate, filters.dateTo));
	}

	const orgScope = filters.organizationId
		? eq(organization.id, filters.organizationId)
		: undefined;

	const [trendRows, empByOrgRows, hoursByOrgRows, workTypeRows, tsStatusRows] =
		await Promise.all([
			db
				.select({
					period: timesheetEntry.workDate,
					minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
				})
				.from(timesheetEntry)
				.where(and(...entryWhere))
				.groupBy(timesheetEntry.workDate)
				.orderBy(timesheetEntry.workDate),
			db
				.select({
					id: organization.id,
					label: organization.name,
					value: sql<number>`count(${employee.id})::int`,
				})
				.from(organization)
				.leftJoin(
					employee,
					and(
						eq(employee.organizationId, organization.id),
						isNull(employee.deletedAt),
					),
				)
				.where(and(isNull(organization.deletedAt), orgScope))
				.groupBy(organization.id, organization.name)
				.orderBy(desc(sql`count(${employee.id})`))
				.limit(8),
			db
				.select({
					id: organization.id,
					label: organization.name,
					minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
				})
				.from(organization)
				.leftJoin(
					timesheetEntry,
					and(
						eq(timesheetEntry.organizationId, organization.id),
						...entryWhere,
					),
				)
				.where(and(isNull(organization.deletedAt), orgScope))
				.groupBy(organization.id, organization.name)
				.orderBy(desc(sql`coalesce(sum(${timesheetEntry.durationMinutes}), 0)`))
				.limit(8),
			db
				.select({
					workType: timesheetEntry.workType,
					minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
				})
				.from(timesheetEntry)
				.where(and(...entryWhere))
				.groupBy(timesheetEntry.workType),
			db
				.select({
					status: timesheet.status,
					count: sql<number>`count(*)::int`,
				})
				.from(timesheet)
				.where(
					filters.organizationId
						? and(
								eq(timesheet.organizationId, filters.organizationId),
								isNull(timesheet.deletedAt),
							)
						: isNull(timesheet.deletedAt),
				)
				.groupBy(timesheet.status),
		]);

	return {
		hoursTrend: trendRows.map((r) => ({
			period: r.period,
			hours: round1(r.minutes / 60),
		})),
		employeesByOrg: empByOrgRows,
		hoursByOrg: hoursByOrgRows.map((r) => ({
			id: r.id,
			label: r.label,
			value: round1(r.minutes / 60),
		})),
		workTypeBreakdown: workTypeRows.map((r) => ({
			label: r.workType,
			value: round1(r.minutes / 60),
		})),
		timesheetStatusBreakdown: tsStatusRows.map((r) => ({
			label: r.status,
			value: r.count,
		})),
	};
}

export async function queryOrgAdminSummary(
	organizationId: string,
	filters: { dateFrom?: string; dateTo?: string },
): Promise<OrgAdminSummaryData> {
	const entryWhere = [
		eq(timesheetEntry.organizationId, organizationId),
		isNull(timesheetEntry.deletedAt),
	];
	if (filters.dateFrom) {
		entryWhere.push(gte(timesheetEntry.workDate, filters.dateFrom));
	}
	if (filters.dateTo) {
		entryWhere.push(lte(timesheetEntry.workDate, filters.dateTo));
	}

	const [[orgRow], empRows, [hoursAgg], [pendingAgg], [projectAgg]] =
		await Promise.all([
			db
				.select({ name: organization.name })
				.from(organization)
				.where(eq(organization.id, organizationId))
				.limit(1),
			db
				.select({ status: employee.employmentStatus })
				.from(employee)
				.where(
					and(
						eq(employee.organizationId, organizationId),
						isNull(employee.deletedAt),
					),
				),
			db
				.select({
					minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
				})
				.from(timesheetEntry)
				.where(and(...entryWhere)),
			db
				.select({ count: sql<number>`count(*)::int` })
				.from(timesheet)
				.where(
					and(
						eq(timesheet.organizationId, organizationId),
						eq(timesheet.status, "SUBMITTED"),
						isNull(timesheet.deletedAt),
					),
				),
			db
				.select({ count: sql<number>`count(*)::int` })
				.from(project)
				.where(
					and(
						eq(project.organizationId, organizationId),
						eq(project.status, "ACTIVE"),
						isNull(project.deletedAt),
					),
				),
		]);

	return {
		organizationName: orgRow?.name ?? "Organization",
		totalEmployees: empRows.length,
		activeEmployees: empRows.filter((e) => e.status === "ACTIVE").length,
		totalHoursLogged: round1((hoursAgg?.minutes ?? 0) / 60),
		pendingApprovals: pendingAgg?.count ?? 0,
		activeProjects: projectAgg?.count ?? 0,
	};
}

export async function queryOrgAdminCharts(
	organizationId: string,
	filters: { dateFrom?: string; dateTo?: string },
): Promise<OrgAdminChartsData> {
	const entryWhere = [
		eq(timesheetEntry.organizationId, organizationId),
		isNull(timesheetEntry.deletedAt),
	];
	if (filters.dateFrom) {
		entryWhere.push(gte(timesheetEntry.workDate, filters.dateFrom));
	}
	if (filters.dateTo) {
		entryWhere.push(lte(timesheetEntry.workDate, filters.dateTo));
	}

	const [
		trendRows,
		projectRows,
		workTypeRows,
		deptRows,
		roleRows,
		tsStatusRows,
		empTypeRows,
		workModeRows,
	] = await Promise.all([
		db
			.select({
				period: timesheetEntry.workDate,
				minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.where(and(...entryWhere))
			.groupBy(timesheetEntry.workDate)
			.orderBy(timesheetEntry.workDate),
		db
			.select({
				id: project.id,
				label: project.name,
				minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.innerJoin(project, eq(timesheetEntry.projectId, project.id))
			.where(and(...entryWhere, isNull(project.deletedAt)))
			.groupBy(project.id, project.name)
			.orderBy(desc(sql`sum(${timesheetEntry.durationMinutes})`))
			.limit(8),
		db
			.select({
				workType: timesheetEntry.workType,
				minutes: sql<number>`coalesce(sum(${timesheetEntry.durationMinutes}), 0)::int`,
			})
			.from(timesheetEntry)
			.where(and(...entryWhere))
			.groupBy(timesheetEntry.workType),
		db
			.select({
				label: sql<string>`coalesce(nullif(${employee.department}, ''), 'Unassigned')`,
				value: sql<number>`count(*)::int`,
			})
			.from(employee)
			.where(
				and(
					eq(employee.organizationId, organizationId),
					isNull(employee.deletedAt),
				),
			)
			.groupBy(sql`coalesce(nullif(${employee.department}, ''), 'Unassigned')`),
		db
			.select({
				label: employeeRole.name,
				value: sql<number>`count(${employee.id})::int`,
			})
			.from(employee)
			.innerJoin(employeeRole, eq(employee.employeeRoleId, employeeRole.id))
			.where(
				and(
					eq(employee.organizationId, organizationId),
					isNull(employee.deletedAt),
				),
			)
			.groupBy(employeeRole.name),
		db
			.select({
				status: timesheet.status,
				count: sql<number>`count(*)::int`,
			})
			.from(timesheet)
			.where(
				and(
					eq(timesheet.organizationId, organizationId),
					isNull(timesheet.deletedAt),
				),
			)
			.groupBy(timesheet.status),
		db
			.select({
				label: employee.employmentType,
				value: sql<number>`count(*)::int`,
			})
			.from(employee)
			.where(
				and(
					eq(employee.organizationId, organizationId),
					isNull(employee.deletedAt),
				),
			)
			.groupBy(employee.employmentType),
		db
			.select({
				label: employee.workMode,
				value: sql<number>`count(*)::int`,
			})
			.from(employee)
			.where(
				and(
					eq(employee.organizationId, organizationId),
					isNull(employee.deletedAt),
				),
			)
			.groupBy(employee.workMode),
	]);

	return {
		hoursTrend: trendRows.map((r) => ({
			period: r.period,
			hours: round1(r.minutes / 60),
		})),
		hoursByProject: projectRows.map((r) => ({
			id: r.id,
			label: r.label,
			value: round1(r.minutes / 60),
		})),
		workTypeBreakdown: workTypeRows.map((r) => ({
			label: r.workType,
			value: round1(r.minutes / 60),
		})),
		employeesByDepartment: deptRows,
		employeesByRole: roleRows,
		timesheetStatusBreakdown: tsStatusRows.map((r) => ({
			label: r.status,
			value: r.count,
		})),
		workforceByType: empTypeRows,
		workforceByMode: workModeRows,
	};
}

export async function queryEmployeeDashboard(
	organizationId: string,
	employeeId: string,
	weeklyHoursTarget: number,
	filters: { dateFrom?: string; dateTo?: string },
): Promise<{ summary: EmployeeSummaryData; charts: EmployeeChartsData }> {
	const entryWhere = [
		eq(timesheetEntry.organizationId, organizationId),
		eq(timesheet.employeeId, employeeId),
		isNull(timesheet.deletedAt),
		isNull(timesheetEntry.deletedAt),
	];
	if (filters.dateFrom) {
		entryWhere.push(gte(timesheetEntry.workDate, filters.dateFrom));
	}
	if (filters.dateTo) {
		entryWhere.push(lte(timesheetEntry.workDate, filters.dateTo));
	}

	const [entries, recentTs] = await Promise.all([
		db
			.select({
				workDate: timesheetEntry.workDate,
				durationMinutes: timesheetEntry.durationMinutes,
				workType: timesheetEntry.workType,
				projectId: project.id,
				projectName: project.name,
			})
			.from(timesheetEntry)
			.innerJoin(timesheet, eq(timesheetEntry.timesheetId, timesheet.id))
			.innerJoin(project, eq(timesheetEntry.projectId, project.id))
			.where(and(...entryWhere)),
		db
			.select({
				id: timesheet.id,
				periodStart: timesheet.periodStart,
				periodEnd: timesheet.periodEnd,
				status: timesheet.status,
				totalMinutes: timesheet.totalMinutes,
			})
			.from(timesheet)
			.where(
				and(
					eq(timesheet.organizationId, organizationId),
					eq(timesheet.employeeId, employeeId),
					isNull(timesheet.deletedAt),
				),
			)
			.orderBy(desc(timesheet.periodStart))
			.limit(5),
	]);

	let totalMinutes = 0;
	const dayMinutes = new Map<string, number>();
	const projectMinutes = new Map<string, { label: string; minutes: number }>();
	const workTypeMinutes = new Map<TimesheetWorkType, number>();

	for (const e of entries) {
		totalMinutes += e.durationMinutes;
		dayMinutes.set(
			e.workDate,
			(dayMinutes.get(e.workDate) ?? 0) + e.durationMinutes,
		);
		const prevProj = projectMinutes.get(e.projectId) ?? {
			label: e.projectName,
			minutes: 0,
		};
		prevProj.minutes += e.durationMinutes;
		projectMinutes.set(e.projectId, prevProj);
		workTypeMinutes.set(
			e.workType,
			(workTypeMinutes.get(e.workType) ?? 0) + e.durationMinutes,
		);
	}

	const hoursWorked = round1(totalMinutes / 60);
	const averageDailyHours =
		dayMinutes.size > 0 ? round1(hoursWorked / dayMinutes.size) : 0;

	return {
		summary: {
			hasEmployeeProfile: true,
			hoursWorked,
			weeklyHoursTarget,
			projectsWorkedOn: projectMinutes.size,
			averageDailyHours,
			latestTimesheetStatus: recentTs[0]?.status ?? null,
			actionRequiredCount: recentTs.filter(
				(t) => t.status === "DRAFT" || t.status === "REJECTED",
			).length,
		},
		charts: {
			hoursTrend: [...dayMinutes.entries()]
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([period, minutes]) => ({ period, hours: round1(minutes / 60) })),
			hoursByProject: [...projectMinutes.entries()]
				.map(([id, p]) => ({
					id,
					label: p.label,
					value: round1(p.minutes / 60),
				}))
				.sort((a, b) => b.value - a.value),
			workTypeBreakdown: [...workTypeMinutes.entries()].map(
				([label, minutes]) => ({ label, value: round1(minutes / 60) }),
			),
			recentTimesheets: recentTs.map((t) => ({
				id: t.id,
				periodStart: t.periodStart,
				periodEnd: t.periodEnd,
				status: t.status,
				hours: round1(t.totalMinutes / 60),
			})),
		},
	};
}
