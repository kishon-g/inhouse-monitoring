import { LayoutDashboard, type LucideIcon } from "lucide-react";
import type { UserRole } from "#/db/schema";
import type {
	FeatureKey,
	ResolvedPermissionsMap,
} from "#/features/permissions/registry";
import type { TranslationKey } from "#/i18n";

export interface DashboardNavItem {
	id: string;
	to: "/dashboard";
	labelKey: TranslationKey<"dashboard">;
	icon: LucideIcon;
	exact?: boolean;
	allowedRoles?: readonly UserRole[];
	requiredPermission?: FeatureKey;
}

export const DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = [
	{
		id: "overview",
		to: "/dashboard",
		labelKey: "nav.overview",
		icon: LayoutDashboard,
		requiredPermission: "dashboard.overview.view",
	},
];

export function getNavItemsForRole(
	role: UserRole,
	permissions?: ResolvedPermissionsMap,
): DashboardNavItem[] {
	return DASHBOARD_NAV_ITEMS.filter((item) => {
		if (item.allowedRoles && !item.allowedRoles.includes(role)) {
			return false;
		}
		if (permissions && item.requiredPermission) {
			return Boolean(permissions[item.requiredPermission]);
		}
		return true;
	});
}
