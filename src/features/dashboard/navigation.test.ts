import { describe, expect, it } from "vitest";
import { getNavItemsForRole } from "#/features/dashboard/navigation";

describe("dashboard sidebar navigation (ADR-005, ADR-007 & ADR-019)", () => {
	it("returns role-scoped navigation items for SUPER_ADMIN, ADMIN, and USER", () => {
		expect(getNavItemsForRole("SUPER_ADMIN").map((i) => i.id)).toEqual([
			"overview",
			"organizations",
			"employees",
			"projects",
			"timesheets",
		]);
		expect(getNavItemsForRole("ADMIN").map((i) => i.id)).toEqual([
			"overview",
			"employees",
			"projects",
			"timesheets",
		]);
		expect(getNavItemsForRole("USER").map((i) => i.id)).toEqual([
			"overview",
			"projects",
			"timesheets",
		]);
	});

	it("filters navigation items by requiredPermission when permissions map is provided", () => {
		const restricted = getNavItemsForRole("USER", {
			"dashboard.overview.view": false,
			"projects.view": false,
			"timesheets.own.manage": false,
		} as never);

		expect(restricted).toEqual([]);
	});
});
