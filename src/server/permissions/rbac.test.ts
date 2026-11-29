import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	FEATURE_PERMISSION_REGISTRY,
	type FeatureKey,
	getDefaultPermission,
	getFeatureDefinition,
	getFeatureLock,
	getFeatureParentKey,
	isValidFeatureKey,
	RBAC_ROLES,
} from "#/features/permissions/registry";
import {
	buildStoredPermissionsMap,
	getResolvedPermissionsForRole,
	getStoredPermissionsMap,
	hasRolePermission,
	invalidateRbacCache,
	isParentDisabledForRole,
	isPermissionEffectivelyEnabled,
	resolvePermissionsForRole,
	resolveRawPermission,
} from "#/server/permissions/rbac";

const mockRequireAuth = vi.fn();
const mockRequireRole = vi.fn();
const mockRecordAuditLog = vi.fn();
const mockListRows = vi.fn();
const mockUpsertRow = vi.fn();
const mockUpsertManyRows = vi.fn();

vi.mock("#/server/auth/guards", () => {
	class AuthError extends Error {
		readonly status: 401 | 403;
		constructor(message: string, status: 401 | 403) {
			super(message);
			this.name = "AuthError";
			this.status = status;
		}
	}
	return {
		AuthError,
		requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
		requireRole: (...args: unknown[]) => mockRequireRole(...args),
	};
});

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: (...args: unknown[]) => mockRecordAuditLog(...args),
}));

vi.mock("#/server/repositories/rbac.repository", () => ({
	listRolePermissionRows: (...args: unknown[]) => mockListRows(...args),
	upsertRolePermissionRow: (...args: unknown[]) => mockUpsertRow(...args),
	upsertManyRolePermissionRows: (...args: unknown[]) =>
		mockUpsertManyRows(...args),
}));

describe("RBAC Feature Registry & Evaluation", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		invalidateRbacCache();
	});

	it("defines explicit defaults for all 3 roles and an acyclic parent graph", () => {
		const seenKeys = new Set<string>();
		expect(FEATURE_PERMISSION_REGISTRY.length).toBe(32);

		for (const entry of FEATURE_PERMISSION_REGISTRY) {
			expect(seenKeys.has(entry.key)).toBe(false);
			seenKeys.add(entry.key);

			for (const role of RBAC_ROLES) {
				expect(typeof entry.defaults[role]).toBe("boolean");
			}

			// Walk parent chain to verify valid key and no cycles
			const visited = new Set<string>([entry.key]);
			let currentParent = getFeatureParentKey(entry.key);
			while (currentParent) {
				expect(isValidFeatureKey(currentParent)).toBe(true);
				expect(visited.has(currentParent)).toBe(false);
				visited.add(currentParent);
				currentParent = getFeatureParentKey(currentParent);
			}
		}
	});

	it("fails closed for unknown feature keys", () => {
		const emptyMap = buildStoredPermissionsMap([]);
		expect(
			resolveRawPermission(emptyMap, "SUPER_ADMIN", "nonexistent.key"),
		).toBe(false);
		expect(
			isPermissionEffectivelyEnabled(
				emptyMap,
				"SUPER_ADMIN",
				"nonexistent.key",
			),
		).toBe(false);
	});

	it("enforces immutable locks regardless of stored database values", () => {
		const tamperedMap = buildStoredPermissionsMap([
			{
				role: "SUPER_ADMIN",
				featureKey: "settings.access_control.manage",
				enabled: false,
				updatedBy: "u1",
				updatedAt: new Date(),
			},
			{
				role: "ADMIN",
				featureKey: "settings.access_control.manage",
				enabled: true,
				updatedBy: "u1",
				updatedAt: new Date(),
			},
			{
				role: "USER",
				featureKey: "settings.access_control.manage",
				enabled: true,
				updatedBy: "u1",
				updatedAt: new Date(),
			},
			{
				role: "SUPER_ADMIN",
				featureKey: "settings.danger_zone.deactivate",
				enabled: true,
				updatedBy: "u1",
				updatedAt: new Date(),
			},
			{
				role: "SUPER_ADMIN",
				featureKey: "settings.danger_zone.delete",
				enabled: true,
				updatedBy: "u1",
				updatedAt: new Date(),
			},
		]);

		expect(
			getFeatureLock("SUPER_ADMIN", "settings.access_control.manage"),
		).toBe("LOCKED_ON");
		expect(
			isPermissionEffectivelyEnabled(
				tamperedMap,
				"SUPER_ADMIN",
				"settings.access_control.manage",
			),
		).toBe(true);
		expect(
			isPermissionEffectivelyEnabled(
				tamperedMap,
				"ADMIN",
				"settings.access_control.manage",
			),
		).toBe(false);
		expect(
			isPermissionEffectivelyEnabled(
				tamperedMap,
				"USER",
				"settings.access_control.manage",
			),
		).toBe(false);
		expect(
			isPermissionEffectivelyEnabled(
				tamperedMap,
				"SUPER_ADMIN",
				"settings.danger_zone.deactivate",
			),
		).toBe(false);
		expect(
			isPermissionEffectivelyEnabled(
				tamperedMap,
				"SUPER_ADMIN",
				"settings.danger_zone.delete",
			),
		).toBe(false);
	});

	it("evaluates parent-child dependencies without erasing child toggles", () => {
		const map = buildStoredPermissionsMap([
			{
				role: "ADMIN",
				featureKey: "users.list.view",
				enabled: false,
				updatedBy: "sa-1",
				updatedAt: new Date(),
			},
			{
				role: "ADMIN",
				featureKey: "users.delete",
				enabled: true,
				updatedBy: "sa-1",
				updatedAt: new Date(),
			},
		]);

		expect(resolveRawPermission(map, "ADMIN", "users.delete")).toBe(true);
		expect(isPermissionEffectivelyEnabled(map, "ADMIN", "users.delete")).toBe(
			false,
		);
		expect(isParentDisabledForRole(map, "ADMIN", "users.delete")).toBe(true);
	});

	it("preserves ADR-006 defaults when DB is empty", () => {
		const emptyMap = buildStoredPermissionsMap([]);
		const userPerms = resolvePermissionsForRole(emptyMap, "USER");
		const adminPerms = resolvePermissionsForRole(emptyMap, "ADMIN");
		const superAdminPerms = resolvePermissionsForRole(emptyMap, "SUPER_ADMIN");

		expect(userPerms["dashboard.overview.view"]).toBe(true);
		expect(userPerms["users.list.view"]).toBe(false);
		expect(userPerms["settings.danger_zone.delete"]).toBe(true);
		expect(userPerms["settings.access_control.manage"]).toBe(false);

		expect(adminPerms["users.list.view"]).toBe(true);
		expect(adminPerms["settings.access_control.manage"]).toBe(false);

		expect(superAdminPerms["settings.access_control.manage"]).toBe(true);
		expect(superAdminPerms["settings.danger_zone.deactivate"]).toBe(false);
		expect(getDefaultPermission("SUPER_ADMIN", "users.delete")).toBe(true);
	});
});

describe("RBAC Service Enforcement & Audit Logging", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		invalidateRbacCache();
	});

	it("rejects non-SUPER_ADMIN callers on management endpoints with 403", async () => {
		const { AuthError } = await import("#/server/auth/guards");
		const { getRbacMatrix, updateRolePermission, resetRbacPermissions } =
			await import("#/server/services/rbac.service");

		mockRequireRole.mockRejectedValue(
			new AuthError("Insufficient permissions", 403),
		);

		await expect(getRbacMatrix()).rejects.toThrow("Insufficient permissions");
		await expect(
			updateRolePermission({
				role: "USER",
				featureKey: "users.delete",
				enabled: false,
			}),
		).rejects.toThrow("Insufficient permissions");
		await expect(resetRbacPermissions()).rejects.toThrow(
			"Insufficient permissions",
		);
	});

	it("rejects mutating locked permissions with PERMISSION_LOCKED", async () => {
		const { RbacError, updateRolePermission } = await import(
			"#/server/services/rbac.service"
		);

		mockRequireRole.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN", status: "ACTIVE" },
		});

		await expect(
			updateRolePermission({
				role: "SUPER_ADMIN",
				featureKey: "settings.access_control.manage",
				enabled: false,
			}),
		).rejects.toBeInstanceOf(RbacError);

		await expect(
			updateRolePermission({
				role: "ADMIN",
				featureKey: "settings.access_control.manage",
				enabled: true,
			}),
		).rejects.toThrow("PERMISSION_LOCKED");

		await expect(
			updateRolePermission({
				role: "SUPER_ADMIN",
				featureKey: "settings.danger_zone.delete",
				enabled: true,
			}),
		).rejects.toThrow("PERMISSION_LOCKED");

		await expect(
			updateRolePermission({
				role: "SUPER_ADMIN",
				featureKey: "users.delete",
				enabled: false,
			}),
		).rejects.toThrow("PERMISSION_LOCKED");

		expect(mockUpsertRow).not.toHaveBeenCalled();
	});

	it("persists toggle mutation and writes audit_log entry", async () => {
		const { updateRolePermission } = await import(
			"#/server/services/rbac.service"
		);

		mockRequireRole.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN", status: "ACTIVE" },
		});
		mockListRows.mockResolvedValue([]);
		mockUpsertRow.mockResolvedValue({
			role: "ADMIN",
			featureKey: "users.delete",
			enabled: false,
			updatedBy: "sa-1",
			updatedAt: new Date("2026-11-23T10:00:00.000Z"),
		});

		const result = await updateRolePermission({
			role: "ADMIN",
			featureKey: "users.delete" as FeatureKey,
			enabled: false,
		});

		expect(result.enabled).toBe(false);
		expect(mockUpsertRow).toHaveBeenCalledWith({
			role: "ADMIN",
			featureKey: "users.delete",
			enabled: false,
			updatedBy: "sa-1",
		});
		expect(mockRecordAuditLog).toHaveBeenCalledWith({
			actorId: "sa-1",
			action: "rbac.permission.updated",
			resource: "role_permission",
			resourceId: "ADMIN:users.delete",
			metadata: {
				role: "ADMIN",
				featureKey: "users.delete",
				previousEnabled: true,
				newEnabled: false,
			},
		});
	});

	it("resets permissions to defaults and writes audit_log entry", async () => {
		const { resetRbacPermissions } = await import(
			"#/server/services/rbac.service"
		);

		mockRequireRole.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN", status: "ACTIVE" },
		});
		mockListRows.mockResolvedValue([
			{
				role: "ADMIN",
				featureKey: "users.delete",
				enabled: false,
				updatedBy: "sa-1",
				updatedAt: new Date(),
			},
		]);
		mockUpsertManyRows.mockResolvedValue(undefined);

		const result = await resetRbacPermissions();
		expect(result.scope).toBe("all");
		expect(result.changedCount).toBe(1);
		expect(mockUpsertManyRows).toHaveBeenCalledTimes(1);
		expect(mockRecordAuditLog).toHaveBeenCalledWith({
			actorId: "sa-1",
			action: "rbac.permissions.reset",
			resource: "role_permission",
			resourceId: "all",
			metadata: {
				scope: "all",
				changedCount: 1,
			},
		});
	});

	it("updates all unlocked features in a section for a role and audits the batch", async () => {
		const { RbacError, updateRoleGroupPermissions } = await import(
			"#/server/services/rbac.service"
		);

		mockRequireRole.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN", status: "ACTIVE" },
		});
		mockListRows.mockResolvedValue([]);
		mockUpsertManyRows.mockResolvedValue(undefined);

		const result = await updateRoleGroupPermissions({
			role: "USER",
			groupId: "dashboard",
			enabled: false,
		});

		expect(result.role).toBe("USER");
		expect(result.groupId).toBe("dashboard");
		expect(result.enabled).toBe(false);
		expect(result.changedCount).toBe(1);
		expect(mockUpsertManyRows).toHaveBeenCalledTimes(1);
		expect(mockRecordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "sa-1",
				action: "rbac.group_permissions.updated",
				resource: "role_permission",
				resourceId: "USER:dashboard",
			}),
		);

		await expect(
			updateRoleGroupPermissions({
				role: "SUPER_ADMIN",
				groupId: "accessControl",
				enabled: false,
			}),
		).rejects.toBeInstanceOf(RbacError);
	});

	it("caches stored permissions within TTL, invalidates on demand, and resolves hasRolePermission", async () => {
		mockListRows.mockResolvedValueOnce([
			{
				role: "ADMIN",
				featureKey: "users.delete",
				enabled: false,
				updatedBy: "sa-1",
				updatedAt: new Date("2026-11-25T00:00:00Z"),
			},
		]);

		const first = await getStoredPermissionsMap();
		const second = await getStoredPermissionsMap();
		expect(second).toBe(first);
		expect(mockListRows).toHaveBeenCalledTimes(1);

		expect(await hasRolePermission("ADMIN", "users.delete")).toBe(false);
		expect(await hasRolePermission("ADMIN", "nonexistent.key")).toBe(false);

		invalidateRbacCache();
		mockListRows.mockResolvedValueOnce([]);
		const resolved = await getResolvedPermissionsForRole("ADMIN");
		expect(resolved["users.delete"]).toBe(true);
		expect(mockListRows).toHaveBeenCalledTimes(2);
	});

	it("returns getMyPermissions, full getRbacMatrix, scoped group reset, and rejects invalid inputs", async () => {
		const {
			getMyPermissions,
			getRbacMatrix,
			RbacError,
			resetRbacPermissions,
			updateRoleGroupPermissions,
			updateRolePermission,
		} = await import("#/server/services/rbac.service");

		expect(getFeatureDefinition("users.delete")?.group).toBe("users");
		expect(getFeatureDefinition("unknown" as FeatureKey)).toBeUndefined();
		expect(getFeatureLock("ADMIN", "unknown" as FeatureKey)).toBeUndefined();
		expect(getFeatureParentKey("unknown" as FeatureKey)).toBeUndefined();
		expect(getDefaultPermission("ADMIN", "unknown" as FeatureKey)).toBe(false);

		mockRequireAuth.mockResolvedValueOnce({
			user: { id: "u-1", role: "USER" },
		});
		mockListRows.mockResolvedValue([]);
		const myPerms = await getMyPermissions();
		expect(myPerms.role).toBe("USER");
		expect(myPerms.permissions["dashboard.overview.view"]).toBe(true);

		mockRequireRole.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN" },
		});
		invalidateRbacCache();
		const updatedAt = new Date("2026-11-25T12:00:00.000Z");
		mockListRows.mockResolvedValueOnce([
			{
				role: "ADMIN",
				featureKey: "users.delete",
				enabled: false,
				updatedBy: "sa-1",
				updatedAt,
			},
		]);
		const matrix = await getRbacMatrix();
		expect(matrix.rows).toHaveLength(FEATURE_PERMISSION_REGISTRY.length);
		const deleteRow = matrix.rows.find((r) => r.featureKey === "users.delete");
		expect(deleteRow?.roles.ADMIN.updatedAt).toBe(updatedAt.toISOString());
		expect(deleteRow?.roles.USER.updatedAt).toBeNull();

		await expect(
			updateRolePermission({
				role: "ADMIN",
				featureKey: "bad.key" as FeatureKey,
				enabled: true,
			}),
		).rejects.toBeInstanceOf(RbacError);

		await expect(
			updateRoleGroupPermissions({
				role: "ADMIN",
				groupId: "bad" as never,
				enabled: true,
			}),
		).rejects.toBeInstanceOf(RbacError);

		mockUpsertManyRows.mockResolvedValueOnce(undefined);
		const scopedReset = await resetRbacPermissions({
			groupId: "users",
		});
		expect(scopedReset.scope).toBe("users");

		await expect(
			resetRbacPermissions({ groupId: "bad" as never }),
		).rejects.toThrow("Invalid reset scope.");
	});
});
