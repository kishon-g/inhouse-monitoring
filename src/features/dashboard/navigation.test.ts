import { describe, expect, it } from "vitest";
import {
	DASHBOARD_NAV_ITEMS,
	getNavItemsForRole,
} from "#/features/dashboard/navigation";

describe("dashboard sidebar navigation (ADR-005)", () => {
	it("returns all core navigation items when no permission map restricts them", () => {
		const items = getNavItemsForRole("ADMIN");
		expect(items).toHaveLength(DASHBOARD_NAV_ITEMS.length);
		expect(items.map((i) => i.id)).toEqual(["overview"]);
	});

	it("filters navigation items by requiredPermission when permissions map is provided", () => {
		const restricted = getNavItemsForRole("USER", {
			"dashboard.overview.view": false,
		} as never);

		expect(restricted).toEqual([]);
	});
});
