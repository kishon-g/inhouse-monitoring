import type { UserRole } from "#/db/schema";
import {
	FEATURE_PERMISSION_REGISTRY,
	type FeatureKey,
	getDefaultPermission,
	getFeatureLock,
	getFeatureParentKey,
	isValidFeatureKey,
	type ResolvedPermissionsMap,
} from "#/features/permissions/registry";
import {
	listRolePermissionRows,
	type RolePermissionRecord,
} from "#/server/repositories/rbac.repository";

export const RBAC_CACHE_TTL_MS = 15_000;

export type StoredPermissionEntry = {
	enabled: boolean;
	updatedAt: Date | null;
};

export type StoredPermissionsMap = Map<string, StoredPermissionEntry>;

function makeCellKey(role: UserRole, featureKey: string): string {
	return `${role}:${featureKey}`;
}

export function buildStoredPermissionsMap(
	rows: readonly RolePermissionRecord[],
): StoredPermissionsMap {
	const map: StoredPermissionsMap = new Map();
	for (const row of rows) {
		map.set(makeCellKey(row.role, row.featureKey), {
			enabled: row.enabled,
			updatedAt: row.updatedAt,
		});
	}
	return map;
}

export function resolveRawPermission(
	storedMap: StoredPermissionsMap,
	role: UserRole,
	featureKey: string,
): boolean {
	if (!isValidFeatureKey(featureKey)) {
		return false;
	}

	const lock = getFeatureLock(role, featureKey);
	if (lock === "LOCKED_ON") return true;
	if (lock === "LOCKED_OFF") return false;

	const stored = storedMap.get(makeCellKey(role, featureKey));
	if (stored !== undefined) {
		return stored.enabled;
	}

	return getDefaultPermission(role, featureKey);
}

export function isPermissionEffectivelyEnabled(
	storedMap: StoredPermissionsMap,
	role: UserRole,
	featureKey: string,
	visited = new Set<string>(),
): boolean {
	if (!isValidFeatureKey(featureKey)) {
		return false;
	}

	if (visited.has(featureKey)) {
		return false;
	}
	visited.add(featureKey);

	if (!resolveRawPermission(storedMap, role, featureKey)) {
		return false;
	}

	const parentKey = getFeatureParentKey(featureKey);
	if (!parentKey) {
		return true;
	}

	return isPermissionEffectivelyEnabled(storedMap, role, parentKey, visited);
}

export function isParentDisabledForRole(
	storedMap: StoredPermissionsMap,
	role: UserRole,
	featureKey: FeatureKey,
): boolean {
	const parentKey = getFeatureParentKey(featureKey);
	if (!parentKey) {
		return false;
	}
	return !isPermissionEffectivelyEnabled(storedMap, role, parentKey);
}

export function resolvePermissionsForRole(
	storedMap: StoredPermissionsMap,
	role: UserRole,
): ResolvedPermissionsMap {
	const resolved = {} as ResolvedPermissionsMap;
	for (const entry of FEATURE_PERMISSION_REGISTRY) {
		resolved[entry.key] = isPermissionEffectivelyEnabled(
			storedMap,
			role,
			entry.key,
		);
	}
	return resolved;
}

let cachedMap: StoredPermissionsMap | null = null;
let cacheExpiresAt = 0;

export function invalidateRbacCache(): void {
	cachedMap = null;
	cacheExpiresAt = 0;
}

export async function getStoredPermissionsMap(): Promise<StoredPermissionsMap> {
	const now = Date.now();
	if (cachedMap && now < cacheExpiresAt) {
		return cachedMap;
	}

	const rows = await listRolePermissionRows();
	cachedMap = buildStoredPermissionsMap(rows);
	cacheExpiresAt = now + RBAC_CACHE_TTL_MS;
	return cachedMap;
}

export async function hasRolePermission(
	role: UserRole,
	featureKey: string,
): Promise<boolean> {
	if (!isValidFeatureKey(featureKey)) {
		return false;
	}
	const storedMap = await getStoredPermissionsMap();
	return isPermissionEffectivelyEnabled(storedMap, role, featureKey);
}

export async function getResolvedPermissionsForRole(
	role: UserRole,
): Promise<ResolvedPermissionsMap> {
	const storedMap = await getStoredPermissionsMap();
	return resolvePermissionsForRole(storedMap, role);
}
