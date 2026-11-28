import { describe, expect, it } from "vitest";
import { getSettingsSectionsForRole } from "#/features/settings/navigation";

describe("settings sidebar navigation hierarchy (ADR-006)", () => {
	it("shows Account, Users, Access Control, and Audit for SUPER_ADMIN — and hides Danger Zone", () => {
		const sections = getSettingsSectionsForRole("SUPER_ADMIN");
		const ids = sections.map((s) => s.id);

		expect(ids).toEqual(["account", "users", "access-control", "audit"]);
		expect(ids).not.toContain("danger-zone");
	});

	it("shows Account, Users, Audit, and Danger Zone for ADMIN — and hides Access Control", () => {
		const sections = getSettingsSectionsForRole("ADMIN");
		const ids = sections.map((s) => s.id);

		expect(ids).toEqual(["account", "users", "audit", "danger-zone"]);
		expect(ids).not.toContain("access-control");
	});

	it("shows only Account and Danger Zone for USER — hiding Users, Access Control, and Audit", () => {
		const sections = getSettingsSectionsForRole("USER");
		const ids = sections.map((s) => s.id);

		expect(ids).toEqual(["account", "danger-zone"]);
	});

	it("filters items by requiredPermission and requiredAnyPermissions when permissions map is provided", () => {
		const sections = getSettingsSectionsForRole("ADMIN", {
			"users.list.view": true,
			"settings.audit_logs.view": false,
			"settings.danger_zone.deactivate": false,
			"settings.danger_zone.delete": true,
		} as never);

		expect(sections.map((s) => s.id)).toEqual([
			"account",
			"users",
			"danger-zone",
		]);

		const withoutDangerZone = getSettingsSectionsForRole("USER", {
			"settings.danger_zone.deactivate": false,
			"settings.danger_zone.delete": false,
		} as never);
		expect(withoutDangerZone.map((s) => s.id)).toEqual(["account"]);
	});
});
