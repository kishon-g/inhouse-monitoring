import type { UserRole } from "#/db/schema";
import type { DashboardFilterInput } from "#/features/dashboard/schemas";
import {
	AuthError,
	requireConcreteOrgScope,
	requirePermission,
} from "#/server/auth/guards";
import {
	type DashboardOrganizationOption,
	type EmployeeChartsData,
	type EmployeeSummaryData,
	type OrgAdminChartsData,
	type OrgAdminSummaryData,
	queryDashboardOrganizations,
	queryEmployeeDashboard,
	queryOrgAdminCharts,
	queryOrgAdminSummary,
	querySuperAdminCharts,
	querySuperAdminSummary,
	type SuperAdminChartsData,
	type SuperAdminSummaryData,
} from "#/server/repositories/dashboard.repository";
import { findActiveEmployeeByUserId } from "#/server/repositories/employee.repository";

export interface DashboardContext {
	role: UserRole;
	organizationId: string | null;
	hasEmployeeProfile: boolean;
}

export async function getDashboardContext(): Promise<DashboardContext> {
	const session = await requirePermission("dashboard.overview.view");
	const orgId =
		typeof session.user.organizationId === "string" &&
		session.user.organizationId.trim().length > 0
			? session.user.organizationId.trim()
			: null;

	let hasEmployeeProfile = false;
	if (orgId) {
		const emp = await findActiveEmployeeByUserId(orgId, session.user.id);
		hasEmployeeProfile = Boolean(emp);
	}

	return {
		role: session.user.role,
		organizationId: orgId,
		hasEmployeeProfile,
	};
}

export async function listDashboardOrganizations(): Promise<
	DashboardOrganizationOption[]
> {
	const session = await requirePermission("dashboard.overview.view");
	if (session.user.role !== "SUPER_ADMIN") {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}
	return queryDashboardOrganizations();
}

export async function getSuperAdminSummary(
	filters: DashboardFilterInput,
): Promise<SuperAdminSummaryData> {
	const session = await requirePermission("dashboard.overview.view");
	if (session.user.role !== "SUPER_ADMIN") {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}
	return querySuperAdminSummary(filters);
}

export async function getSuperAdminCharts(
	filters: DashboardFilterInput,
): Promise<SuperAdminChartsData> {
	const session = await requirePermission("dashboard.overview.view");
	if (session.user.role !== "SUPER_ADMIN") {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}
	return querySuperAdminCharts(filters);
}

export async function getOrgAdminSummary(
	filters: DashboardFilterInput,
): Promise<OrgAdminSummaryData> {
	const { session, organizationId } = await requireConcreteOrgScope(
		filters.organizationId,
		"dashboard.overview.view",
	);
	if (session.user.role !== "SUPER_ADMIN" && session.user.role !== "ADMIN") {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}
	return queryOrgAdminSummary(organizationId, {
		dateFrom: filters.dateFrom,
		dateTo: filters.dateTo,
	});
}

export async function getOrgAdminCharts(
	filters: DashboardFilterInput,
): Promise<OrgAdminChartsData> {
	const { session, organizationId } = await requireConcreteOrgScope(
		filters.organizationId,
		"dashboard.overview.view",
	);
	if (session.user.role !== "SUPER_ADMIN" && session.user.role !== "ADMIN") {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}
	return queryOrgAdminCharts(organizationId, {
		dateFrom: filters.dateFrom,
		dateTo: filters.dateTo,
	});
}

export async function getEmployeeSummary(
	filters: DashboardFilterInput,
): Promise<EmployeeSummaryData> {
	const { session, organizationId } = await requireConcreteOrgScope(
		filters.organizationId,
		"dashboard.overview.view",
	);
	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		return {
			hasEmployeeProfile: false,
			hoursWorked: 0,
			weeklyHoursTarget: 40,
			projectsWorkedOn: 0,
			averageDailyHours: 0,
			latestTimesheetStatus: null,
			actionRequiredCount: 0,
		};
	}
	const { summary } = await queryEmployeeDashboard(
		organizationId,
		emp.id,
		emp.weeklyHoursTarget,
		{ dateFrom: filters.dateFrom, dateTo: filters.dateTo },
	);
	return summary;
}

export async function getEmployeeCharts(
	filters: DashboardFilterInput,
): Promise<EmployeeChartsData> {
	const { session, organizationId } = await requireConcreteOrgScope(
		filters.organizationId,
		"dashboard.overview.view",
	);
	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		return {
			hoursTrend: [],
			hoursByProject: [],
			workTypeBreakdown: [],
			recentTimesheets: [],
		};
	}
	const { charts } = await queryEmployeeDashboard(
		organizationId,
		emp.id,
		emp.weeklyHoursTarget,
		{ dateFrom: filters.dateFrom, dateTo: filters.dateTo },
	);
	return charts;
}
