import {
	Building2,
	Clock,
	FolderKanban,
	LayoutDashboard,
	type LucideIcon,
	Users,
} from "lucide-react";
import type { UserRole } from "#/db/schema";
import type {
	FeatureKey,
	ResolvedPermissionsMap,
} from "#/features/permissions/registry";
import type { TranslationKey } from "#/i18n";

export interface DashboardNavItem {
	id: string;
	to:
		| "/dashboard"
		| "/organizations"
		| "/employees"
		| "/projects"
		| "/timesheets";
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
	{
		id: "organizations",
		to: "/organizations",
		labelKey: "nav.organizations",
		icon: Building2,
		allowedRoles: ["SUPER_ADMIN"],
		requiredPermission: "organizations.manage",
	},
	{
		id: "employees",
		to: "/employees",
		labelKey: "nav.employees",
		icon: Users,
		allowedRoles: ["SUPER_ADMIN", "ADMIN"],
		requiredPermission: "employees.list.view",
	},
	{
		id: "projects",
		to: "/projects",
		labelKey: "nav.projects",
		icon: FolderKanban,
		requiredPermission: "projects.view",
	},
	{
		id: "timesheets",
		to: "/timesheets",
		labelKey: "nav.timesheets",
		icon: Clock,
		requiredPermission: "timesheets.own.manage",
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
