import {
	AlertTriangle,
	FileClock,
	type LucideIcon,
	Shield,
	ShieldCheck,
	User,
	Users,
} from "lucide-react";
import type { UserRole } from "#/db/schema";
import type {
	FeatureKey,
	ResolvedPermissionsMap,
} from "#/features/permissions/registry";
import type { TranslationKey } from "#/i18n";

export interface SettingsNavItem {
	id: string;
	to:
		| "/settings/profile"
		| "/settings/security"
		| "/settings/users"
		| "/settings/access-control"
		| "/settings/audit-logs"
		| "/settings/danger-zone";
	labelKey: TranslationKey<"settings">;
	icon: LucideIcon;
	destructive?: boolean;
	requiredPermission?: FeatureKey;
	requiredAnyPermissions?: readonly FeatureKey[];
}

export interface SettingsNavSection {
	id: string;
	labelKey: TranslationKey<"settings">;
	allowedRoles?: readonly UserRole[];
	items: readonly SettingsNavItem[];
}

export const SETTINGS_NAV_SECTIONS: readonly SettingsNavSection[] = [
	{
		id: "account",
		labelKey: "nav.sections.account",
		items: [
			{
				id: "profile",
				to: "/settings/profile",
				labelKey: "nav.items.profile",
				icon: User,
			},
			{
				id: "security",
				to: "/settings/security",
				labelKey: "nav.items.security",
				icon: Shield,
			},
		],
	},
	{
		id: "users",
		labelKey: "nav.sections.users",
		allowedRoles: ["SUPER_ADMIN", "ADMIN"],
		items: [
			{
				id: "all-users",
				to: "/settings/users",
				labelKey: "nav.items.allUsers",
				icon: Users,
				requiredPermission: "users.list.view",
			},
		],
	},
	{
		id: "access-control",
		labelKey: "nav.sections.accessControl",
		allowedRoles: ["SUPER_ADMIN"],
		items: [
			{
				id: "role-permissions",
				to: "/settings/access-control",
				labelKey: "nav.items.rolePermissions",
				icon: ShieldCheck,
				requiredPermission: "settings.access_control.manage",
			},
		],
	},
	{
		id: "audit",
		labelKey: "nav.sections.audit",
		allowedRoles: ["SUPER_ADMIN", "ADMIN"],
		items: [
			{
				id: "audit-logs",
				to: "/settings/audit-logs",
				labelKey: "nav.items.auditLogs",
				icon: FileClock,
				requiredPermission: "settings.audit_logs.view",
			},
		],
	},
	{
		id: "danger-zone",
		labelKey: "nav.sections.dangerZone",
		allowedRoles: ["ADMIN", "USER"],
		items: [
			{
				id: "delete-account",
				to: "/settings/danger-zone",
				labelKey: "nav.items.deleteAccount",
				icon: AlertTriangle,
				destructive: true,
				requiredAnyPermissions: [
					"settings.danger_zone.deactivate",
					"settings.danger_zone.delete",
				],
			},
		],
	},
];

export function getSettingsSectionsForRole(
	role: UserRole,
	permissions?: ResolvedPermissionsMap,
): SettingsNavSection[] {
	return SETTINGS_NAV_SECTIONS.filter(
		(section) => !section.allowedRoles || section.allowedRoles.includes(role),
	)
		.map((section) => ({
			...section,
			items: section.items.filter((item) => {
				if (!permissions) return true;
				if (item.requiredPermission) {
					return Boolean(permissions[item.requiredPermission]);
				}
				if (item.requiredAnyPermissions) {
					return item.requiredAnyPermissions.some((key) =>
						Boolean(permissions[key]),
					);
				}
				return true;
			}),
		}))
		.filter((section) => section.items.length > 0);
}
