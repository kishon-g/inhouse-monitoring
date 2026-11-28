import { z } from "zod";
import type { UserRole } from "#/db/schema";
import {
	FEATURE_KEYS,
	type FeatureKey,
	PERMISSION_GROUPS,
	type PermissionGroupId,
	type PermissionLock,
	RBAC_ROLES,
	type ResolvedPermissionsMap,
} from "#/features/permissions/registry";

export const rbacRoleSchema = z.enum(RBAC_ROLES);
export const featureKeySchema = z.enum(FEATURE_KEYS);
export const permissionGroupIdSchema = z.enum(PERMISSION_GROUPS);

export const updateRolePermissionInputSchema = z.object({
	role: rbacRoleSchema,
	featureKey: featureKeySchema,
	enabled: z.boolean(),
});

export type UpdateRolePermissionInput = z.infer<
	typeof updateRolePermissionInputSchema
>;

export const updateRoleGroupPermissionsInputSchema = z.object({
	role: rbacRoleSchema,
	groupId: permissionGroupIdSchema,
	enabled: z.boolean(),
});

export type UpdateRoleGroupPermissionsInput = z.infer<
	typeof updateRoleGroupPermissionsInputSchema
>;

export const resetRbacPermissionsInputSchema = z
	.object({
		groupId: permissionGroupIdSchema.optional(),
	})
	.optional();

export type ResetRbacPermissionsInput = z.infer<
	typeof resetRbacPermissionsInputSchema
>;

export interface RbacCellState {
	enabled: boolean;
	effective: boolean;
	lock: PermissionLock | null;
	parentDisabled: boolean;
	updatedAt: string | null;
}

export interface RbacMatrixRow {
	featureKey: FeatureKey;
	group: PermissionGroupId;
	parentKey: FeatureKey | null;
	roles: Record<UserRole, RbacCellState>;
}

export interface RbacMatrixResponse {
	rows: RbacMatrixRow[];
}

export interface MyPermissionsResponse {
	role: UserRole;
	permissions: ResolvedPermissionsMap;
}
