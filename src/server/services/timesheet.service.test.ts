import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	computeDurationMinutes,
	hasOverlappingEntriesForDate,
	saveTimesheetDraftSchema,
} from "#/features/timesheets/schemas";

const mocks = vi.hoisted(() => ({
	requireConcreteOrgScope: vi.fn(),
	recordAuditLog: vi.fn(),
	findActiveEmployeeByUserId: vi.fn(),
	findActiveEmployeeById: vi.fn(),
	findEmployeeRoleById: vi.fn(),
	findActiveTimesheetById: vi.fn(),
	listAssignedProjectsForEmployee: vi.fn(),
	upsertTimesheetWithEntries: vi.fn(),
	updateTimesheetStatus: vi.fn(),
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
		requireConcreteOrgScope: mocks.requireConcreteOrgScope,
	};
});

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

vi.mock("#/server/repositories/employee.repository", () => ({
	findActiveEmployeeByUserId: mocks.findActiveEmployeeByUserId,
	findActiveEmployeeById: mocks.findActiveEmployeeById,
}));

vi.mock("#/server/repositories/employee-role.repository", () => ({
	findEmployeeRoleById: mocks.findEmployeeRoleById,
}));

vi.mock("#/server/repositories/timesheet.repository", () => ({
	findActiveTimesheetById: mocks.findActiveTimesheetById,
	listAssignedProjectsForEmployee: mocks.listAssignedProjectsForEmployee,
	listActiveTimesheetsByEmployee: vi.fn(),
	listSubmittedTimesheetsForOrg: vi.fn(),
	upsertTimesheetWithEntries: mocks.upsertTimesheetWithEntries,
	updateTimesheetStatus: mocks.updateTimesheetStatus,
}));

import {
	reviewTimesheet,
	saveTimesheetDraft,
	submitTimesheet,
} from "#/server/services/timesheet.service";

describe("timesheet.service & schemas (ADR-007)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.requireConcreteOrgScope.mockResolvedValue({
			session: { user: { id: "user-1", role: "USER" } },
			organizationId: "org-1",
			isSuperAdmin: false,
		});
	});

	it("computes duration from fromTime/toTime and detects same-day overlaps", () => {
		expect(computeDurationMinutes("09:00", "12:30")).toBe(210);
		expect(
			hasOverlappingEntriesForDate([
				{ workDate: "2026-11-23", fromTime: "09:00", toTime: "12:00" },
				{ workDate: "2026-11-23", fromTime: "11:30", toTime: "14:00" },
			]),
		).toBe(true);
		expect(
			hasOverlappingEntriesForDate([
				{ workDate: "2026-11-23", fromTime: "09:00", toTime: "12:00" },
				{ workDate: "2026-11-23", fromTime: "13:00", toTime: "17:00" },
			]),
		).toBe(false);
	});

	it("rejects entries with toTime <= fromTime or missing required fields in Zod schema", () => {
		const res = saveTimesheetDraftSchema.safeParse({
			periodStart: "2026-11-23",
			periodEnd: "2026-11-29",
			entries: [
				{
					workDate: "2026-11-24",
					fromTime: "14:00",
					toTime: "13:00",
					projectId: "prj-1",
					workType: "DEVELOPMENT",
					description: "Implemented auth",
				},
			],
		});
		expect(res.success).toBe(false);
	});

	it("blocks logging time against unassigned projects and computes totalMinutes on save", async () => {
		mocks.findActiveEmployeeByUserId.mockResolvedValue({
			id: "emp-1",
			organizationId: "org-1",
			userId: "user-1",
		});
		mocks.listAssignedProjectsForEmployee.mockResolvedValueOnce([
			{ id: "prj-1", projectCode: "PRJ-0001", name: "Core Platform" },
		]);

		await expect(
			saveTimesheetDraft({
				periodStart: "2026-11-23",
				periodEnd: "2026-11-29",
				notes: null,
				entries: [
					{
						workDate: "2026-11-24",
						fromTime: "09:00",
						toTime: "12:00",
						projectId: "prj-other",
						workType: "DEVELOPMENT",
						description: "Worked on unassigned project",
					},
				],
			}),
		).rejects.toMatchObject({ code: "UNASSIGNED_PROJECT" });

		mocks.listAssignedProjectsForEmployee.mockResolvedValueOnce([
			{ id: "prj-1", projectCode: "PRJ-0001", name: "Core Platform" },
		]);
		mocks.upsertTimesheetWithEntries.mockImplementationOnce(async (p) => ({
			...p,
			status: "DRAFT",
			submittedAt: null,
			reviewedByUserId: null,
			reviewedAt: null,
			rejectionReason: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		}));

		const saved = await saveTimesheetDraft({
			periodStart: "2026-11-23",
			periodEnd: "2026-11-29",
			notes: "Sprint 4",
			entries: [
				{
					workDate: "2026-11-24",
					fromTime: "09:00",
					toTime: "12:30",
					projectId: "prj-1",
					workType: "DEVELOPMENT",
					description: "Built employee encryption layer",
				},
			],
		});

		expect(saved.totalMinutes).toBe(210);
	});

	it("blocks self-approval and allows org ADMIN to approve submitted timesheets", async () => {
		mocks.findActiveTimesheetById.mockResolvedValue({
			id: "ts-1",
			organizationId: "org-1",
			employeeId: "emp-1",
			periodStart: "2026-11-23",
			periodEnd: "2026-11-29",
			status: "SUBMITTED",
			totalMinutes: 210,
			entries: [{ id: "e-1" }],
		});
		mocks.findActiveEmployeeById.mockResolvedValue({
			id: "emp-1",
			organizationId: "org-1",
			userId: "user-1",
			employeeRoleId: "role-dev",
			managerEmployeeId: "emp-mgr",
		});

		// Self-approval blocked with 403
		await expect(
			reviewTimesheet({
				timesheetId: "ts-1",
				decision: "APPROVED",
				rejectionReason: null,
			}),
		).rejects.toMatchObject({ status: 403, message: "SELF_APPROVAL_BLOCKED" });

		// Org ADMIN approves cleanly
		mocks.requireConcreteOrgScope.mockResolvedValueOnce({
			session: { user: { id: "admin-1", role: "ADMIN" } },
			organizationId: "org-1",
			isSuperAdmin: false,
		});
		mocks.updateTimesheetStatus.mockResolvedValueOnce({
			id: "ts-1",
			employeeId: "emp-1",
			status: "APPROVED",
			totalMinutes: 210,
		});

		const approved = await reviewTimesheet({
			timesheetId: "ts-1",
			decision: "APPROVED",
			rejectionReason: null,
		});
		expect(approved.status).toBe("APPROVED");
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({ action: "timesheet.approved" }),
		);
	});

	it("prevents submitting an empty timesheet", async () => {
		mocks.findActiveEmployeeByUserId.mockResolvedValueOnce({
			id: "emp-1",
			organizationId: "org-1",
			userId: "user-1",
		});
		mocks.findActiveTimesheetById.mockResolvedValueOnce({
			id: "ts-empty",
			organizationId: "org-1",
			employeeId: "emp-1",
			status: "DRAFT",
			entries: [],
		});

		await expect(submitTimesheet("ts-empty")).rejects.toMatchObject({
			code: "EMPTY_TIMESHEET",
		});
	});
});
