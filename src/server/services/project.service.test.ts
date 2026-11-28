import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectSchema } from "#/features/projects/schemas";

const mocks = vi.hoisted(() => ({
	requireConcreteOrgScope: vi.fn(),
	recordAuditLog: vi.fn(),
	findActiveEmployeeByUserId: vi.fn(),
	findActiveEmployeeIdsInOrg: vi.fn(),
	findActiveProjectByName: vi.fn(),
	generateNextProjectCode: vi.fn(),
	insertProjectWithMembers: vi.fn(),
	listActiveProjectsByOrg: vi.fn(),
	listAssignedActiveProjectsForEmployee: vi.fn(),
	softDeleteProjectById: vi.fn(),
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
}));

vi.mock("#/server/repositories/project.repository", () => ({
	findActiveEmployeeIdsInOrg: mocks.findActiveEmployeeIdsInOrg,
	findActiveProjectById: vi.fn(),
	findActiveProjectByName: mocks.findActiveProjectByName,
	generateNextProjectCode: mocks.generateNextProjectCode,
	insertProjectWithMembers: mocks.insertProjectWithMembers,
	listActiveProjectsByOrg: mocks.listActiveProjectsByOrg,
	listAssignedActiveProjectsForEmployee:
		mocks.listAssignedActiveProjectsForEmployee,
	softDeleteProjectById: mocks.softDeleteProjectById,
	updateProjectWithMembers: vi.fn(),
}));

import {
	createProject,
	deleteProject,
	listProjects,
} from "#/server/services/project.service";

describe("project.service & schemas (ADR-019)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.requireConcreteOrgScope.mockResolvedValue({
			session: { user: { id: "admin-1", role: "ADMIN" } },
			organizationId: "org-1",
			isSuperAdmin: false,
		});
	});

	it("validates required project fields, date order, and all 5 team roles", () => {
		const missingQa = createProjectSchema.safeParse({
			name: "Core Portal",
			description: "Internal employee portal",
			startDate: "2026-12-01",
			endDate: "2027-03-01",
			pmIds: ["e1"],
			techLeadIds: ["e2"],
			devIds: ["e3"],
			designerIds: ["e4"],
			qaIds: [],
		});
		expect(missingQa.success).toBe(false);

		const badDates = createProjectSchema.safeParse({
			name: "Core Portal",
			description: "Internal employee portal",
			startDate: "2026-12-10",
			endDate: "2026-12-01",
			pmIds: ["e1"],
			techLeadIds: ["e2"],
			devIds: ["e3"],
			designerIds: ["e4"],
			qaIds: ["e5"],
		});
		expect(badDates.success).toBe(false);
	});

	it("rejects cross-organization employee assignments with 403 Forbidden", async () => {
		mocks.findActiveProjectByName.mockResolvedValueOnce(null);
		mocks.findActiveEmployeeIdsInOrg.mockResolvedValueOnce(
			new Set(["e1", "e2", "e3", "e4"]), // e5 belongs to another org
		);

		await expect(
			createProject({
				projectCode: null,
				name: "Core Portal",
				description: "Employee monitoring platform",
				startDate: "2026-12-01",
				endDate: "2027-03-01",
				status: "ACTIVE",
				pmIds: ["e1"],
				techLeadIds: ["e2"],
				devIds: ["e3"],
				designerIds: ["e4"],
				qaIds: ["e5"],
			}),
		).rejects.toMatchObject({
			status: 403,
			message: "FORBIDDEN_CROSS_ORG_MEMBER",
		});
	});

	it("creates a project with PRJ-0001 code, all 5 team roles, and audit log", async () => {
		mocks.findActiveProjectByName.mockResolvedValueOnce(null);
		mocks.findActiveEmployeeIdsInOrg.mockResolvedValueOnce(
			new Set(["e1", "e2", "e3", "e4", "e5"]),
		);
		mocks.generateNextProjectCode.mockResolvedValueOnce("PRJ-0001");
		mocks.insertProjectWithMembers.mockImplementationOnce(async (p) => ({
			...p,
			createdAt: new Date(),
			updatedAt: new Date(),
			members: p.members.map(
				(m: { employeeId: string; projectRole: string }) => ({
					id: `pm-${m.employeeId}`,
					employeeId: m.employeeId,
					employeeCode: "EMP-0001",
					firstName: "Test",
					lastName: "User",
					projectRole: m.projectRole,
				}),
			),
		}));

		const created = await createProject({
			projectCode: null,
			name: "Core Portal",
			description: "Employee monitoring platform",
			startDate: "2026-12-01",
			endDate: "2027-03-01",
			status: "ACTIVE",
			pmIds: ["e1"],
			techLeadIds: ["e2"],
			devIds: ["e3"],
			designerIds: ["e4"],
			qaIds: ["e5"],
		});

		expect(created.projectCode).toBe("PRJ-0001");
		expect(created.members).toHaveLength(5);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({ action: "project.created" }),
		);
	});

	it("scopes USER project listing strictly to assigned projects", async () => {
		mocks.requireConcreteOrgScope.mockResolvedValueOnce({
			session: { user: { id: "user-1", role: "USER" } },
			organizationId: "org-1",
			isSuperAdmin: false,
		});
		mocks.findActiveEmployeeByUserId.mockResolvedValueOnce({ id: "emp-1" });
		mocks.listAssignedActiveProjectsForEmployee.mockResolvedValueOnce([
			{ id: "prj-1", name: "Assigned Project" },
		]);

		const items = await listProjects();
		expect(items).toHaveLength(1);
		expect(mocks.listAssignedActiveProjectsForEmployee).toHaveBeenCalledWith(
			"org-1",
			"emp-1",
		);
	});

	it("soft-deletes a project and records project.trashed audit log", async () => {
		mocks.softDeleteProjectById.mockResolvedValueOnce(true);
		await expect(deleteProject("prj-1")).resolves.toEqual({ ok: true });
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "project.trashed",
				resourceId: "prj-1",
			}),
		);
	});
});
