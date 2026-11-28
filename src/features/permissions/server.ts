import { createServerFn } from "@tanstack/react-start";
import {
	resetRbacPermissionsInputSchema,
	updateRoleGroupPermissionsInputSchema,
	updateRolePermissionInputSchema,
} from "#/features/permissions/schemas";
import {
	getMyPermissions,
	getRbacMatrix,
	resetRbacPermissions,
	updateRoleGroupPermissions,
	updateRolePermission,
} from "#/server/services/rbac.service";

export const getMyPermissionsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getMyPermissions();
	},
);

export const getRbacMatrixFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getRbacMatrix();
	},
);

export const updateRolePermissionFn = createServerFn({ method: "POST" })
	.validator(updateRolePermissionInputSchema)
	.handler(async ({ data }) => {
		return updateRolePermission(data);
	});

export const updateRoleGroupPermissionsFn = createServerFn({ method: "POST" })
	.validator(updateRoleGroupPermissionsInputSchema)
	.handler(async ({ data }) => {
		return updateRoleGroupPermissions(data);
	});

export const resetRbacPermissionsFn = createServerFn({ method: "POST" })
	.validator(resetRbacPermissionsInputSchema)
	.handler(async ({ data }) => {
		return resetRbacPermissions(data);
	});
