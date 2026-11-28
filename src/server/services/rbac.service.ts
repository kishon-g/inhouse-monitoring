import type { UserRole } from "#/db/schema";
import {
	FEATURE_PERMISSION_REGISTRY,
	getDefaultPermission,
	getFeatureLock,
	getFeatureParentKey,
	getFeaturesByGroup,
	isValidFeatureKey,
	RBAC_ROLES,
} from "#/features/permissions/registry";
import {
	type MyPermissionsResponse,
	type RbacCellState,
	type RbacMatrixResponse,
	type RbacMatrixRow,
	type ResetRbacPermissionsInput,
	resetRbacPermissionsInputSchema,
	type UpdateRoleGroupPermissionsInput,
	type UpdateRolePermissionInput,
	updateRoleGroupPermissionsInputSchema,
	updateRolePermissionInputSchema,
} from "#/features/permissions/schemas";
import { recordAuditLog } from "#/server/audit/audit.service";
import { requireAuth, requireRole } from "#/server/auth/guards";
import {
	getResolvedPermissionsForRole,
	getStoredPermissionsMap,
	invalidateRbacCache,
	isParentDisabledForRole,
	isPermissionEffectivelyEnabled,
	resolveRawPermission,
} from "#/server/permissions/rbac";
import {
	upsertManyRolePermissionRows,
	upsertRolePermissionRow,
} from "#/server/repositories/rbac.repository";

export class RbacError extends Error {
	readonly code: "PERMISSION_LOCKED" | "INVALID_FEATURE_KEY";

	constructor(code: "PERMISSION_LOCKED" | "INVALID_FEATURE_KEY") {
		super(code);
		this.name = "RbacError";
		this.code = code;
	}
}

export async function getMyPermissions(): Promise<MyPermissionsResponse> {
	const session = await requireAuth({ allowPasswordChangePending: true });
	const permissions = await getResolvedPermissionsForRole(session.user.role);
	return {
		role: session.user.role,
		permissions,
	};
}

export async function getRbacMatrix(): Promise<RbacMatrixResponse> {
	await requireRole("SUPER_ADMIN");
	const storedMap = await getStoredPermissionsMap();

	const rows: RbacMatrixRow[] = FEATURE_PERMISSION_REGISTRY.map((entry) => {
		const roles = {} as Record<UserRole, RbacCellState>;
		for (const role of RBAC_ROLES) {
			const lock = getFeatureLock(role, entry.key) ?? null;
			const enabled = resolveRawPermission(storedMap, role, entry.key);
			const effective = isPermissionEffectivelyEnabled(
				storedMap,
				role,
				entry.key,
			);
			const parentDisabled = isParentDisabledForRole(
				storedMap,
				role,
				entry.key,
			);
			const stored = storedMap.get(`${role}:${entry.key}`);

			roles[role] = {
				enabled,
				effective,
				lock,
				parentDisabled,
				updatedAt: stored?.updatedAt ? stored.updatedAt.toISOString() : null,
			};
		}

		return {
			featureKey: entry.key,
			group: entry.group,
			parentKey: getFeatureParentKey(entry.key) ?? null,
			roles,
		};
	});

	return { rows };
}

export async function updateRolePermission(
	rawInput: UpdateRolePermissionInput,
) {
	const session = await requireRole("SUPER_ADMIN");
	const parsed = updateRolePermissionInputSchema.safeParse(rawInput);
	if (!parsed.success) {
		throw new RbacError("INVALID_FEATURE_KEY");
	}

	const { role, featureKey, enabled } = parsed.data;
	if (!isValidFeatureKey(featureKey)) {
		throw new RbacError("INVALID_FEATURE_KEY");
	}

	const lock = getFeatureLock(role, featureKey);
	if (lock) {
		throw new RbacError("PERMISSION_LOCKED");
	}

	const storedMap = await getStoredPermissionsMap();
	const previousEnabled = resolveRawPermission(storedMap, role, featureKey);

	const updated = await upsertRolePermissionRow({
		role,
		featureKey,
		enabled,
		updatedBy: session.user.id,
	});

	invalidateRbacCache();

	await recordAuditLog({
		actorId: session.user.id,
		action: "rbac.permission.updated",
		resource: "role_permission",
		resourceId: `${role}:${featureKey}`,
		metadata: {
			role,
			featureKey,
			previousEnabled,
			newEnabled: enabled,
		},
	});

	return {
		role: updated.role,
		featureKey: updated.featureKey,
		enabled: updated.enabled,
		updatedAt: updated.updatedAt.toISOString(),
	};
}

export async function updateRoleGroupPermissions(
	rawInput: UpdateRoleGroupPermissionsInput,
) {
	const session = await requireRole("SUPER_ADMIN");
	const parsed = updateRoleGroupPermissionsInputSchema.safeParse(rawInput);
	if (!parsed.success) {
		throw new RbacError("INVALID_FEATURE_KEY");
	}

	const { role, groupId, enabled } = parsed.data;
	const entries = getFeaturesByGroup(groupId);
	const unlockedEntries = entries.filter(
		(entry) => !getFeatureLock(role, entry.key),
	);

	if (unlockedEntries.length === 0) {
		throw new RbacError("PERMISSION_LOCKED");
	}

	const storedMap = await getStoredPermissionsMap();
	const rowsToUpsert: {
		role: UserRole;
		featureKey: string;
		enabled: boolean;
		updatedBy: string;
	}[] = [];
	const changedKeys: string[] = [];

	for (const entry of unlockedEntries) {
		const previousEnabled = resolveRawPermission(storedMap, role, entry.key);
		if (previousEnabled !== enabled) {
			changedKeys.push(entry.key);
		}
		rowsToUpsert.push({
			role,
			featureKey: entry.key,
			enabled,
			updatedBy: session.user.id,
		});
	}

	await upsertManyRolePermissionRows(rowsToUpsert);
	invalidateRbacCache();

	await recordAuditLog({
		actorId: session.user.id,
		action: "rbac.group_permissions.updated",
		resource: "role_permission",
		resourceId: `${role}:${groupId}`,
		metadata: {
			role,
			groupId,
			enabled,
			changedCount: changedKeys.length,
			featureKeys: changedKeys,
		},
	});

	return {
		role,
		groupId,
		enabled,
		changedCount: changedKeys.length,
	};
}

export async function resetRbacPermissions(
	rawInput?: ResetRbacPermissionsInput,
) {
	const session = await requireRole("SUPER_ADMIN");
	const parsed = resetRbacPermissionsInputSchema.safeParse(rawInput);
	if (!parsed.success) {
		throw new Error("Invalid reset scope.");
	}

	const groupId = parsed.data?.groupId;
	const entries = groupId
		? getFeaturesByGroup(groupId)
		: FEATURE_PERMISSION_REGISTRY;

	const storedMap = await getStoredPermissionsMap();
	const rowsToUpsert: {
		role: UserRole;
		featureKey: string;
		enabled: boolean;
		updatedBy: string;
	}[] = [];

	let changedCount = 0;

	for (const entry of entries) {
		for (const role of RBAC_ROLES) {
			const lock = getFeatureLock(role, entry.key);
			if (lock) continue;

			const defaultValue = getDefaultPermission(role, entry.key);
			const currentValue = resolveRawPermission(storedMap, role, entry.key);
			if (currentValue !== defaultValue) {
				changedCount += 1;
			}

			rowsToUpsert.push({
				role,
				featureKey: entry.key,
				enabled: defaultValue,
				updatedBy: session.user.id,
			});
		}
	}

	await upsertManyRolePermissionRows(rowsToUpsert);
	invalidateRbacCache();

	await recordAuditLog({
		actorId: session.user.id,
		action: "rbac.permissions.reset",
		resource: "role_permission",
		resourceId: groupId ?? "all",
		metadata: {
			scope: groupId ?? "all",
			changedCount,
		},
	});

	return {
		scope: groupId ?? "all",
		changedCount,
	};
}
