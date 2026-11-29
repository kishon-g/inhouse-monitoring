import { describe, expect, it } from "vitest";
import {
	buildEmployeeExportConfig,
	getExportableEmployeeColumnIds,
} from "#/features/employees/export/employee-export-adapter";
import type { EmployeeExportRecord } from "#/server/repositories/employee.repository";

function makeEmployee(
	overrides: Partial<EmployeeExportRecord> = {},
): EmployeeExportRecord {
	return {
		id: "emp-1",
		organizationId: "org-1",
		userId: "user-1",
		employeeCode: "EMP-0001",
		firstName: "Amina",
		lastName: "Perera",
		avatarStorageKey: null,
		dateOfBirth: "1994-05-12",
		gender: "FEMALE",
		nationalId: "199412345678",
		workEmail: "amina@example.com",
		personalEmail: "amina.personal@example.com",
		primaryPhone: "0771234567",
		secondaryPhone: null,
		addressStreet1: "123 Lake Rd",
		addressStreet2: null,
		addressCity: "Colombo",
		addressState: "Western",
		addressPostalCode: "00100",
		addressCountry: "Sri Lanka",
		emergencyContactName: "Nimal Perera",
		emergencyContactRelationship: "Spouse",
		emergencyContactPhone: "0779876543",
		employeeRoleId: "role-1",
		managerEmployeeId: null,
		department: "Engineering",
		jobTitle: "Senior Engineer",
		employmentType: "FULL_TIME",
		workMode: "HYBRID",
		employmentStatus: "ACTIVE",
		hireDate: "2023-01-15",
		endDate: null,
		workLocation: "Colombo HQ",
		weeklyHoursTarget: 40,
		createdAt: new Date("2025-01-01T00:00:00Z"),
		updatedAt: new Date("2025-01-02T00:00:00Z"),
		organizationName: "Acme Corp",
		employeeRoleName: "Tech Lead",
		systemRole: "USER",
		managerFullName: "Kasun Silva",
		...overrides,
	};
}

describe("employee-export-adapter", () => {
	it("excludes actions, attachmentCount, createdAt, updatedAt, and non-super-admin organizationName", () => {
		const cols = getExportableEmployeeColumnIds(
			[
				"actions",
				"employeeCode",
				"organizationName",
				"employee",
				"attachmentCount",
				"createdAt",
				"updatedAt",
			],
			false,
		);
		expect(cols).toEqual(["employeeCode", "employee"]);

		const superCols = getExportableEmployeeColumnIds(
			["actions", "employeeCode", "organizationName", "employee"],
			true,
		);
		expect(superCols).toEqual(["employeeCode", "organizationName", "employee"]);
	});

	it("builds single-employee dossier config and bulk config with English labels", () => {
		const single = buildEmployeeExportConfig({
			rows: [makeEmployee()],
			visibleColumnIds: ["employeeCode", "employee", "workEmail"],
			isSuperAdmin: false,
			generatedBy: "Admin User",
			generatedAt: new Date("2026-11-29T08:00:00Z"),
		});
		expect(single.title).toBe("Employee Dossier");
		expect(single.fileName).toBe("employee-EMP-0001-2026-11-29");
		expect(single.singleRecordBanner).toEqual({
			heading: "Amina Perera",
			code: "EMP-0001",
		});
		expect(single.singleRecordSections.length).toBe(3);

		const bulk = buildEmployeeExportConfig({
			rows: [
				makeEmployee(),
				makeEmployee({ id: "emp-2", employeeCode: "EMP-0002" }),
			],
			visibleColumnIds: ["employee", "employeeCode"],
			isSuperAdmin: false,
			generatedBy: "Admin User",
			generatedAt: new Date("2026-11-29T08:00:00Z"),
		});
		expect(bulk.title).toBe("Employees Directory");
		expect(bulk.fileName).toBe("employees-export-2026-11-29");
		expect(bulk.columns.map((c) => c.id)).toEqual(["employee", "employeeCode"]);
	});
});
