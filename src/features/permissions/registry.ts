import type { UserRole } from "#/db/schema";

export const RBAC_ROLES = [
	"SUPER_ADMIN",
	"ADMIN",
	"USER",
] as const satisfies readonly UserRole[];

export const CONFIGURABLE_RBAC_ROLES = [
	"ADMIN",
	"USER",
] as const satisfies readonly UserRole[];

export const PERMISSION_GROUPS = [
	"dashboard",
	"organizations",
	"employees",
	"projects",
	"timesheets",
	"users",
	"account",
	"accessControl",
	"audit",
	"trash",
] as const;

export type PermissionGroupId = (typeof PERMISSION_GROUPS)[number];

export type PermissionLock = "LOCKED_ON" | "LOCKED_OFF";

export interface FeaturePermissionDefinition<K extends string = string> {
	readonly key: K;
	readonly group: PermissionGroupId;
	readonly parentKey?: string;
	readonly defaults: Readonly<Record<UserRole, boolean>>;
	readonly locks?: Readonly<Partial<Record<UserRole, PermissionLock>>>;
}

export const FEATURE_PERMISSION_REGISTRY = [
	// Dashboard
	{
		key: "dashboard.overview.view",
		group: "dashboard",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},

	// Organizations (Platform SUPER_ADMIN only)
	{
		key: "organizations.manage",
		group: "organizations",
		defaults: { SUPER_ADMIN: true, ADMIN: false, USER: false },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
			ADMIN: "LOCKED_OFF",
			USER: "LOCKED_OFF",
		},
	},

	// Employees & Role Hierarchy
	{
		key: "employees.list.view",
		group: "employees",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "employees.create",
		group: "employees",
		parentKey: "employees.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "employees.edit",
		group: "employees",
		parentKey: "employees.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "employees.delete",
		group: "employees",
		parentKey: "employees.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "employees.roles.manage",
		group: "employees",
		parentKey: "employees.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "employees.export",
		group: "employees",
		parentKey: "employees.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},

	// Projects (ADR-019)
	{
		key: "projects.view",
		group: "projects",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "projects.manage",
		group: "projects",
		parentKey: "projects.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},

	// Timesheets
	{
		key: "timesheets.own.manage",
		group: "timesheets",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "timesheets.export.own",
		group: "timesheets",
		parentKey: "timesheets.own.manage",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "timesheets.review",
		group: "timesheets",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "timesheets.export.org",
		group: "timesheets",
		parentKey: "timesheets.review",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},

	// User Management
	{
		key: "users.list.view",
		group: "users",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.create",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.edit",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.credentials.copy",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.status.manage",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.two_factor.reset",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.password.reset",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},
	{
		key: "users.delete",
		group: "users",
		parentKey: "users.list.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
	},

	// Account & Security
	{
		key: "settings.profile.edit",
		group: "account",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "settings.email.change",
		group: "account",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "settings.security.password_change",
		group: "account",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "settings.security.two_factor_disable",
		group: "account",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "settings.security.sessions_manage",
		group: "account",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
	},
	{
		key: "settings.danger_zone.deactivate",
		group: "account",
		defaults: { SUPER_ADMIN: false, ADMIN: true, USER: true },
		locks: { SUPER_ADMIN: "LOCKED_OFF" },
	},
	{
		key: "settings.danger_zone.delete",
		group: "account",
		defaults: { SUPER_ADMIN: false, ADMIN: true, USER: true },
		locks: { SUPER_ADMIN: "LOCKED_OFF" },
	},

	// Access Control
	{
		key: "settings.access_control.manage",
		group: "accessControl",
		defaults: { SUPER_ADMIN: true, ADMIN: false, USER: false },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
			ADMIN: "LOCKED_OFF",
			USER: "LOCKED_OFF",
		},
	},

	// Audit Logs
	{
		key: "settings.audit_logs.view",
		group: "audit",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
			USER: "LOCKED_OFF",
		},
	},
	{
		key: "settings.audit_logs.export",
		group: "audit",
		parentKey: "settings.audit_logs.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
			USER: "LOCKED_OFF",
		},
	},

	// Trash (ADR-017)
	{
		key: "trash.view",
		group: "trash",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
		},
	},
	{
		key: "trash.restore",
		group: "trash",
		parentKey: "trash.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: true },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
		},
	},
	{
		key: "trash.permanent_delete",
		group: "trash",
		parentKey: "trash.view",
		defaults: { SUPER_ADMIN: true, ADMIN: true, USER: false },
		locks: {
			SUPER_ADMIN: "LOCKED_ON",
		},
	},
] as const satisfies readonly FeaturePermissionDefinition[];

export type FeatureKey = (typeof FEATURE_PERMISSION_REGISTRY)[number]["key"];

export type FeaturePermissionEntry =
	(typeof FEATURE_PERMISSION_REGISTRY)[number];

export type ResolvedPermissionsMap = Record<FeatureKey, boolean>;

export const FEATURE_KEYS = FEATURE_PERMISSION_REGISTRY.map(
	(entry) => entry.key,
) as [FeatureKey, ...FeatureKey[]];

export const FEATURE_PERMISSION_MAP: ReadonlyMap<
	FeatureKey,
	FeaturePermissionEntry
> = new Map(FEATURE_PERMISSION_REGISTRY.map((entry) => [entry.key, entry]));

export function isValidFeatureKey(value: string): value is FeatureKey {
	return FEATURE_PERMISSION_MAP.has(value as FeatureKey);
}

export function getFeatureDefinition(
	key: FeatureKey,
): FeaturePermissionEntry | undefined {
	return FEATURE_PERMISSION_MAP.get(key);
}

export function getFeatureLock(
	role: UserRole,
	key: FeatureKey,
): PermissionLock | undefined {
	const entry = FEATURE_PERMISSION_MAP.get(key);
	if (!entry) {
		return undefined;
	}
	if ("locks" in entry && entry.locks) {
		const explicitLock = (
			entry.locks as Partial<Record<UserRole, PermissionLock>>
		)[role];
		if (explicitLock) {
			return explicitLock;
		}
	}
	if (role === "SUPER_ADMIN") {
		return entry.defaults.SUPER_ADMIN ? "LOCKED_ON" : "LOCKED_OFF";
	}
	return undefined;
}

export function getFeatureParentKey(key: FeatureKey): FeatureKey | undefined {
	const entry = FEATURE_PERMISSION_MAP.get(key);
	if (!entry || !("parentKey" in entry) || !entry.parentKey) {
		return undefined;
	}
	return entry.parentKey as FeatureKey;
}

export function getFeaturesByGroup(
	group: PermissionGroupId,
): readonly FeaturePermissionEntry[] {
	return FEATURE_PERMISSION_REGISTRY.filter((entry) => entry.group === group);
}

export function getDefaultPermission(role: UserRole, key: FeatureKey): boolean {
	const lock = getFeatureLock(role, key);
	if (lock === "LOCKED_ON") return true;
	if (lock === "LOCKED_OFF") return false;
	const entry = FEATURE_PERMISSION_MAP.get(key);
	return entry ? entry.defaults[role] : false;
}
