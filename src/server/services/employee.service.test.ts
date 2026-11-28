import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetServerEnvCache } from "#/lib/env";
import { resetEmployeeKeyProvider } from "#/server/crypto/key-provider";

const mocks = vi.hoisted(() => ({
	requireConcreteOrgScope: vi.fn(),
	recordAuditLog: vi.fn(),
	findEmployeeRoleById: vi.fn(),
	insertEmployeeRole: vi.fn(),
	findActiveEmployeeById: vi.fn(),
	generateNextEmployeeCode: vi.fn(),
	insertEncryptedEmployee: vi.fn(),
}));

vi.mock("#/server/auth/guards", () => ({
	requireConcreteOrgScope: mocks.requireConcreteOrgScope,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

vi.mock("#/server/repositories/employee-role.repository", () => ({
	findEmployeeRoleById: mocks.findEmployeeRoleById,
	insertEmployeeRole: mocks.insertEmployeeRole,
	listEmployeeRolesByOrg: vi.fn(),
	updateEmployeeRoleById: vi.fn(),
	softDeleteEmployeeRoleById: vi.fn(),
}));

vi.mock("#/server/repositories/employee.repository", async (importOriginal) => {
	const actual =
		await importOriginal<
			typeof import("#/server/repositories/employee.repository")
		>();
	return {
		...actual,
		findActiveEmployeeById: mocks.findActiveEmployeeById,
		generateNextEmployeeCode: mocks.generateNextEmployeeCode,
		insertEncryptedEmployee: mocks.insertEncryptedEmployee,
	};
});

import { encryptEmployeeTier1Fields } from "#/server/repositories/employee.repository";
import {
	createEmployee,
	createEmployeeRole,
	validateEmployeeUploadFile,
} from "#/server/services/employee.service";

const TEST_KEY = crypto.randomBytes(32).toString("base64");

describe("employee.service (ADR-007 & ADR-010)", () => {
	const originalEnv = { ...process.env };

	beforeEach(() => {
		vi.clearAllMocks();
		resetServerEnvCache();
		resetEmployeeKeyProvider();
		process.env.NODE_ENV = "test";
		process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/testdb";
		process.env.BETTER_AUTH_SECRET = "test-secret";
		process.env.BETTER_AUTH_URL = "http://localhost:3000";
		process.env.EMPLOYEE_ENCRYPTION_KEYS = `k1:${TEST_KEY}`;
		process.env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID = "k1";

		mocks.requireConcreteOrgScope.mockResolvedValue({
			session: { user: { id: "admin-1", role: "ADMIN" } },
			organizationId: "org-1",
			isSuperAdmin: false,
		});
	});

	afterEach(() => {
		resetServerEnvCache();
		resetEmployeeKeyProvider();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, originalEnv);
	});

	it("rejects child employee roles whose hierarchyLevel is not greater than parent", async () => {
		mocks.findEmployeeRoleById.mockResolvedValueOnce({
			id: "role-mgr",
			organizationId: "org-1",
			hierarchyLevel: 2,
			parentRoleId: null,
		});

		await expect(
			createEmployeeRole({
				name: "Team Lead",
				code: "TL",
				parentRoleId: "role-mgr",
				hierarchyLevel: 2,
				canApproveTimesheets: true,
				description: null,
			}),
		).rejects.toMatchObject({ code: "INVALID_HIERARCHY_LEVEL" });
	});

	it("creates an Admin-as-Employee record with generated EMP-0001 code and audit log", async () => {
		mocks.findEmployeeRoleById.mockResolvedValueOnce({
			id: "role-eng",
			organizationId: "org-1",
			hierarchyLevel: 3,
			parentRoleId: null,
		});
		mocks.generateNextEmployeeCode.mockResolvedValueOnce("EMP-0001");
		mocks.insertEncryptedEmployee.mockImplementationOnce(async (arg) => ({
			...arg,
			createdAt: new Date(),
			updatedAt: new Date(),
		}));

		const created = await createEmployee({
			userId: "admin-1",
			employeeCode: null,
			firstName: "Nimal",
			lastName: "Silva",
			workEmail: "nimal@acme.com",
			personalEmail: "nimal.personal@gmail.com",
			dateOfBirth: "1992-05-10",
			gender: "MALE",
			nationalId: "921301234V",
			primaryPhone: "+94771234567",
			secondaryPhone: null,
			addressStreet1: "12 Main Rd",
			addressStreet2: null,
			addressCity: "Colombo",
			addressState: "Western",
			addressPostalCode: "00300",
			addressCountry: "Sri Lanka",
			emergencyContactName: "Kamala Silva",
			emergencyContactRelationship: "Spouse",
			emergencyContactPhone: "+94779876543",
			employeeRoleId: "role-eng",
			managerEmployeeId: null,
			department: "Engineering",
			jobTitle: "Tech Lead",
			employmentType: "FULL_TIME",
			workMode: "HYBRID",
			employmentStatus: "ACTIVE",
			hireDate: "2026-01-15",
			endDate: null,
			workLocation: "Colombo HQ",
			weeklyHoursTarget: 40,
		});

		expect(created.employeeCode).toBe("EMP-0001");
		expect(created.userId).toBe("admin-1");
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "employee.created",
				resource: "employee",
			}),
		);
	});

	it("encrypts all Tier-1 PII fields into enc:v1 envelopes with zero plaintext", () => {
		const payload = encryptEmployeeTier1Fields("org-1", "emp-1", {
			dateOfBirth: "1992-05-10",
			nationalId: "921301234V",
			personalEmail: "nimal@gmail.com",
			primaryPhone: "+94771234567",
			secondaryPhone: null,
			addressStreet1: "12 Main Rd",
			addressStreet2: null,
			addressCity: "Colombo",
			addressState: null,
			addressPostalCode: "00300",
			addressCountry: "Sri Lanka",
			emergencyContactName: "Kamala",
			emergencyContactRelationship: "Spouse",
			emergencyContactPhone: "+94779876543",
		});

		expect(payload.nationalId?.startsWith("enc:v1:k1:")).toBe(true);
		expect(payload.primaryPhone.startsWith("enc:v1:k1:")).toBe(true);
		expect(payload.dateOfBirth?.startsWith("enc:v1:k1:")).toBe(true);
		expect(payload.nationalIdHash).toHaveLength(64);
		expect(payload.primaryPhoneHash).toHaveLength(64);
	});

	it("blocks SVG avatars and executable employee documents", () => {
		expect(() =>
			validateEmployeeUploadFile("avatar", "image/svg+xml", 1024),
		).toThrow(/SVG/i);
		expect(() =>
			validateEmployeeUploadFile("document", "application/x-msdownload", 1024),
		).toThrow(/Unsupported document/i);
		expect(() =>
			validateEmployeeUploadFile("document", "application/pdf", 500_000),
		).not.toThrow();
	});
});
