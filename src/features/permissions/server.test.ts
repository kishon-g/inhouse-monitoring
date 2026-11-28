import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ZodType } from "zod";

const mocks = vi.hoisted(() => ({
	getMyPermissions: vi.fn(),
	getRbacMatrix: vi.fn(),
	updateRolePermission: vi.fn(),
	updateRoleGroupPermissions: vi.fn(),
	resetRbacPermissions: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
	createServerFn: (opts?: { method?: string }) => {
		let validatorSchema: ZodType | undefined;
		const builder = {
			validator(schema: ZodType) {
				validatorSchema = schema;
				return builder;
			},
			handler(fn: (ctx: { data: unknown }) => Promise<unknown>) {
				return {
					__method: opts?.method ?? "GET",
					invoke: async (rawData?: unknown) => {
						const parsed = validatorSchema
							? validatorSchema.parse(rawData)
							: rawData;
						return fn({ data: parsed });
					},
				};
			},
		};
		return builder;
	},
}));

vi.mock("#/server/services/rbac.service", () => ({
	getMyPermissions: mocks.getMyPermissions,
	getRbacMatrix: mocks.getRbacMatrix,
	updateRolePermission: mocks.updateRolePermission,
	updateRoleGroupPermissions: mocks.updateRoleGroupPermissions,
	resetRbacPermissions: mocks.resetRbacPermissions,
}));

import {
	getMyPermissionsFn,
	getRbacMatrixFn,
	resetRbacPermissionsFn,
	updateRoleGroupPermissionsFn,
	updateRolePermissionFn,
} from "#/features/permissions/server";

type MockServerFn = {
	__method: string;
	invoke: (rawData?: unknown) => Promise<unknown>;
};

describe("ADR-011 RBAC server functions & Zod schemas", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("getMyPermissionsFn and getRbacMatrixFn use GET and delegate to rbac.service", async () => {
		const myFn = getMyPermissionsFn as unknown as MockServerFn;
		const matrixFn = getRbacMatrixFn as unknown as MockServerFn;

		expect(myFn.__method).toBe("GET");
		expect(matrixFn.__method).toBe("GET");

		mocks.getMyPermissions.mockResolvedValueOnce({
			role: "ADMIN",
			permissions: {},
		});
		expect(await myFn.invoke()).toEqual({ role: "ADMIN", permissions: {} });

		mocks.getRbacMatrix.mockResolvedValueOnce({ rows: [] });
		expect(await matrixFn.invoke()).toEqual({ rows: [] });
	});

	it("updateRolePermissionFn validates role, featureKey, and enabled via POST", async () => {
		const fn = updateRolePermissionFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.updateRolePermission.mockResolvedValueOnce({ enabled: false });
		await expect(
			fn.invoke({
				role: "ADMIN",
				featureKey: "users.delete",
				enabled: false,
			}),
		).resolves.toEqual({ enabled: false });
		expect(mocks.updateRolePermission).toHaveBeenCalledWith({
			role: "ADMIN",
			featureKey: "users.delete",
			enabled: false,
		});

		await expect(
			fn.invoke({
				role: "INVALID",
				featureKey: "users.delete",
				enabled: false,
			}),
		).rejects.toThrow();

		await expect(
			fn.invoke({
				role: "ADMIN",
				featureKey: "unknown.feature",
				enabled: false,
			}),
		).rejects.toThrow();
	});

	it("updateRoleGroupPermissionsFn and resetRbacPermissionsFn validate inputs via POST", async () => {
		const groupFn = updateRoleGroupPermissionsFn as unknown as MockServerFn;
		const resetFn = resetRbacPermissionsFn as unknown as MockServerFn;

		expect(groupFn.__method).toBe("POST");
		expect(resetFn.__method).toBe("POST");

		mocks.updateRoleGroupPermissions.mockResolvedValueOnce({ changedCount: 7 });
		await expect(
			groupFn.invoke({ role: "USER", groupId: "dashboard", enabled: false }),
		).resolves.toEqual({ changedCount: 7 });
		await expect(
			groupFn.invoke({ role: "USER", groupId: "badGroup", enabled: false }),
		).rejects.toThrow();

		mocks.resetRbacPermissions.mockResolvedValueOnce({
			scope: "all",
			changedCount: 0,
		});
		await expect(resetFn.invoke(undefined)).resolves.toEqual({
			scope: "all",
			changedCount: 0,
		});

		mocks.resetRbacPermissions.mockResolvedValueOnce({
			scope: "users",
			changedCount: 2,
		});
		await expect(resetFn.invoke({ groupId: "users" })).resolves.toEqual({
			scope: "users",
			changedCount: 2,
		});
	});
});
