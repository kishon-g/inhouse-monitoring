import { describe, expect, it } from "vitest";
import {
	canAccessUserManagement,
	canAssignRole,
	canCreateRole,
	canManageUser,
	getCreatableRoles,
	getVisibleUserRoles,
	ROLE_RANK,
} from "#/server/permissions/roles";

describe("ADR-006 three-tier role hierarchy (SUPER_ADMIN > ADMIN > USER)", () => {
	it("ranks SUPER_ADMIN > ADMIN > USER", () => {
		expect(ROLE_RANK.SUPER_ADMIN).toBeGreaterThan(ROLE_RANK.ADMIN);
		expect(ROLE_RANK.ADMIN).toBeGreaterThan(ROLE_RANK.USER);
	});

	it("returns creatable and visible roles per actor role", () => {
		expect(getCreatableRoles("SUPER_ADMIN")).toEqual([
			"SUPER_ADMIN",
			"ADMIN",
			"USER",
		]);
		expect(getCreatableRoles("ADMIN")).toEqual(["USER"]);
		expect(getCreatableRoles("USER")).toEqual([]);

		expect(getVisibleUserRoles("SUPER_ADMIN")).toEqual([
			"SUPER_ADMIN",
			"ADMIN",
			"USER",
		]);
		expect(getVisibleUserRoles("ADMIN")).toEqual(["USER"]);
		expect(getVisibleUserRoles("USER")).toEqual([]);
	});

	it("enforces canCreateRole and canAssignRole across the 3x3 matrix", () => {
		expect(canCreateRole("SUPER_ADMIN", "SUPER_ADMIN")).toBe(true);
		expect(canCreateRole("SUPER_ADMIN", "ADMIN")).toBe(true);
		expect(canCreateRole("SUPER_ADMIN", "USER")).toBe(true);

		expect(canCreateRole("ADMIN", "SUPER_ADMIN")).toBe(false);
		expect(canCreateRole("ADMIN", "ADMIN")).toBe(false);
		expect(canCreateRole("ADMIN", "USER")).toBe(true);

		expect(canCreateRole("USER", "SUPER_ADMIN")).toBe(false);
		expect(canCreateRole("USER", "ADMIN")).toBe(false);
		expect(canCreateRole("USER", "USER")).toBe(false);

		expect(canAssignRole("SUPER_ADMIN", "ADMIN")).toBe(true);
		expect(canAssignRole("ADMIN", "ADMIN")).toBe(false);
		expect(canAssignRole("ADMIN", "USER")).toBe(true);
		expect(canAssignRole("USER", "USER")).toBe(false);
	});

	it("enforces canManageUser and canAccessUserManagement", () => {
		expect(canManageUser("SUPER_ADMIN", "SUPER_ADMIN")).toBe(true);
		expect(canManageUser("SUPER_ADMIN", "ADMIN")).toBe(true);
		expect(canManageUser("SUPER_ADMIN", "USER")).toBe(true);

		expect(canManageUser("ADMIN", "SUPER_ADMIN")).toBe(false);
		expect(canManageUser("ADMIN", "ADMIN")).toBe(false);
		expect(canManageUser("ADMIN", "USER")).toBe(true);

		expect(canManageUser("USER", "USER")).toBe(false);
		expect(canManageUser("USER", "ADMIN")).toBe(false);
		expect(canManageUser("USER", "SUPER_ADMIN")).toBe(false);

		expect(canAccessUserManagement("SUPER_ADMIN")).toBe(true);
		expect(canAccessUserManagement("ADMIN")).toBe(true);
		expect(canAccessUserManagement("USER")).toBe(false);
	});
});
