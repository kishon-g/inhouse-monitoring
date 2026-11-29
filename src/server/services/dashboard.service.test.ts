import { beforeEach, describe, expect, it, vi } from "vitest";
import { dashboardFilterSchema } from "#/features/dashboard/schemas";

const mocks = vi.hoisted(() => ({
	requirePermission: vi.fn(),
	requireConcreteOrgScope: vi.fn(),
	findActiveEmployeeByUserId: vi.fn(),
	querySuperAdminSummary: vi.fn(),
	querySuperAdminCharts: vi.fn(),
	queryOrgAdminSummary: vi.fn(),
	queryOrgAdminCharts: vi.fn(),
	queryEmployeeDashboard: vi.fn(),
	queryDashboardOrganizations: vi.fn(),
}));

vi.mock("#/server/auth/guards", () => {
	class AuthError extends Error {
		readonly status: 401 | 403;
		constructor(message: string, status: 401 | 403) {
			super(message);
			this.name = "AuthError";
			this.status = status;
		}
	}
	return {
		AuthError,
		requirePermission: mocks.requirePermission,
		requireConcreteOrgScope: mocks.requireConcreteOrgScope,
	};
});

vi.mock("#/server/repositories/employee.repository", () => ({
	findActiveEmployeeByUserId: mocks.findActiveEmployeeByUserId,
}));

vi.mock("#/server/repositories/dashboard.repository", () => ({
	querySuperAdminSummary: mocks.querySuperAdminSummary,
	querySuperAdminCharts: mocks.querySuperAdminCharts,
	queryOrgAdminSummary: mocks.queryOrgAdminSummary,
	queryOrgAdminCharts: mocks.queryOrgAdminCharts,
	queryEmployeeDashboard: mocks.queryEmployeeDashboard,
	queryDashboardOrganizations: mocks.queryDashboardOrganizations,
}));

import {
	getEmployeeSummary,
	getOrgAdminSummary,
	getSuperAdminSummary,
	listDashboardOrganizations,
} from "#/server/services/dashboard.service";

describe("dashboard.service & schemas (ADR-009)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("rejects inverted date ranges (dateFrom > dateTo)", () => {
		const res = dashboardFilterSchema.safeParse({
			dateFrom: "2026-12-10",
			dateTo: "2026-12-01",
		});
		expect(res.success).toBe(false);
	});

	const emptyFilter = {
		organizationId: undefined,
		dateFrom: undefined,
		dateTo: undefined,
	};

	it("blocks non-SUPER_ADMIN callers from Super Admin dashboard endpoints with 403", async () => {
		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "admin-1", role: "ADMIN", organizationId: "org-1" },
		});

		await expect(getSuperAdminSummary(emptyFilter)).rejects.toMatchObject({
			status: 403,
			message: "FORBIDDEN_PERMISSION",
		});
	});

	it("blocks USER callers from Org Admin dashboard endpoints with 403", async () => {
		mocks.requireConcreteOrgScope.mockResolvedValueOnce({
			session: {
				user: { id: "user-1", role: "USER", organizationId: "org-1" },
			},
			organizationId: "org-1",
			isSuperAdmin: false,
		});

		await expect(getOrgAdminSummary(emptyFilter)).rejects.toMatchObject({
			status: 403,
			message: "FORBIDDEN_PERMISSION",
		});
	});

	it("scopes Employee dashboard strictly to the caller's own employee record", async () => {
		mocks.requireConcreteOrgScope.mockResolvedValueOnce({
			session: {
				user: { id: "user-1", role: "USER", organizationId: "org-1" },
			},
			organizationId: "org-1",
			isSuperAdmin: false,
		});
		mocks.findActiveEmployeeByUserId.mockResolvedValueOnce({
			id: "emp-1",
			weeklyHoursTarget: 40,
		});
		mocks.queryEmployeeDashboard.mockResolvedValueOnce({
			summary: {
				hasEmployeeProfile: true,
				hoursWorked: 36.5,
				weeklyHoursTarget: 40,
				projectsWorkedOn: 2,
				averageDailyHours: 7.3,
				latestTimesheetStatus: "SUBMITTED",
				actionRequiredCount: 0,
			},
			charts: {
				hoursTrend: [],
				hoursByProject: [],
				workTypeBreakdown: [],
				recentTimesheets: [],
			},
		});

		const summary = await getEmployeeSummary(emptyFilter);
		expect(summary.hoursWorked).toBe(36.5);
		expect(mocks.queryEmployeeDashboard).toHaveBeenCalledWith(
			"org-1",
			"emp-1",
			40,
			{ dateFrom: undefined, dateTo: undefined },
		);
	});

	it("lists organization options for SUPER_ADMIN only", async () => {
		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "sa-1", role: "SUPER_ADMIN", organizationId: null },
		});
		mocks.queryDashboardOrganizations.mockResolvedValueOnce([
			{ id: "org-1", name: "Acme" },
		]);
		await expect(listDashboardOrganizations()).resolves.toEqual([
			{ id: "org-1", name: "Acme" },
		]);

		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "admin-1", role: "ADMIN", organizationId: "org-1" },
		});
		await expect(listDashboardOrganizations()).rejects.toMatchObject({
			status: 403,
		});
		expect(mocks.queryDashboardOrganizations).toHaveBeenCalledTimes(1);
	});

	it("passes the selected organizationId through to Super Admin queries", async () => {
		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "sa-1", role: "SUPER_ADMIN", organizationId: null },
		});
		mocks.querySuperAdminSummary.mockResolvedValueOnce({});
		await getSuperAdminSummary({ ...emptyFilter, organizationId: "org-2" });
		expect(mocks.querySuperAdminSummary).toHaveBeenCalledWith(
			expect.objectContaining({ organizationId: "org-2" }),
		);
	});
});
