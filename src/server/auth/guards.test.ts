import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getRequestHeaders: vi.fn(),
	getSession: vi.fn(),
	hasRolePermission: vi.fn(),
}));

vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeaders: mocks.getRequestHeaders,
}));

vi.mock("#/lib/auth", () => ({
	auth: {
		api: {
			getSession: mocks.getSession,
		},
	},
}));

vi.mock("#/server/permissions/rbac", () => ({
	hasRolePermission: mocks.hasRolePermission,
}));

import {
	AuthError,
	getServerSession,
	requireAuth,
	requireOrgScope,
	requirePermission,
	requireRole,
} from "#/server/auth/guards";

function makeSession(overrides: Record<string, unknown> = {}) {
	return {
		session: { id: "sess-1" },
		user: {
			id: "user-1",
			email: "admin@example.com",
			role: "ADMIN",
			status: "ACTIVE",
			twoFactorEnabled: true,
			mustChangePassword: false,
			...overrides,
		},
	};
}

describe("server auth guards", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.getRequestHeaders.mockReturnValue(new Headers());
	});

	it("getServerSession returns null for missing or suspended sessions", async () => {
		mocks.getSession.mockResolvedValueOnce(null);
		expect(await getServerSession()).toBeNull();

		mocks.getSession.mockResolvedValueOnce(
			makeSession({ status: "SUSPENDED" }),
		);
		expect(await getServerSession()).toBeNull();

		const active = makeSession();
		mocks.getSession.mockResolvedValueOnce(active);
		expect(await getServerSession()).toBe(active);
	});

	it("requireAuth rejects unauthenticated requests with 401", async () => {
		mocks.getSession.mockResolvedValueOnce(null);

		await expect(requireAuth()).rejects.toMatchObject({
			name: "AuthError",
			status: 401,
		});
	});

	it("requireAuth rejects suspended accounts with 403", async () => {
		mocks.getSession.mockResolvedValueOnce(
			makeSession({ status: "SUSPENDED" }),
		);

		await expect(requireAuth()).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "Account is suspended",
		});
	});

	it("requireAuth rejects users who have not enrolled in 2FA", async () => {
		mocks.getSession.mockResolvedValueOnce(
			makeSession({ twoFactorEnabled: false }),
		);

		await expect(requireAuth()).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "TWO_FACTOR_REQUIRED",
		});
	});

	it("requireAuth rejects users with pending password change unless explicitly allowed", async () => {
		const pending = makeSession({ mustChangePassword: true });
		mocks.getSession.mockResolvedValueOnce(pending);

		await expect(requireAuth()).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "PASSWORD_CHANGE_REQUIRED",
		});

		mocks.getSession.mockResolvedValueOnce(pending);
		await expect(
			requireAuth({ allowPasswordChangePending: true }),
		).resolves.toBe(pending);
	});

	it("requireAuth returns the active session when authenticated with 2FA enabled", async () => {
		const active = makeSession({ role: "SUPER_ADMIN" });
		mocks.getSession.mockResolvedValueOnce(active);

		await expect(requireAuth()).resolves.toBe(active);
	});

	it("requireRole enforces SUPER_ADMIN vs ADMIN role boundaries", async () => {
		mocks.getSession.mockResolvedValueOnce(makeSession({ role: "ADMIN" }));
		await expect(requireRole("SUPER_ADMIN")).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "Insufficient permissions",
		});

		const superAdmin = makeSession({ role: "SUPER_ADMIN" });
		mocks.getSession.mockResolvedValueOnce(superAdmin);
		await expect(requireRole("SUPER_ADMIN")).resolves.toBe(superAdmin);

		mocks.getSession.mockResolvedValueOnce(makeSession({ role: "USER" }));
		await expect(requireRole(["SUPER_ADMIN", "ADMIN"])).rejects.toBeInstanceOf(
			AuthError,
		);

		const admin = makeSession({ role: "ADMIN" });
		mocks.getSession.mockResolvedValueOnce(admin);
		await expect(requireRole(["SUPER_ADMIN", "ADMIN"])).resolves.toBe(admin);
	});

	it("requirePermission enforces RBAC permission after auth checks", async () => {
		mocks.getSession.mockResolvedValueOnce(makeSession({ role: "USER" }));
		mocks.hasRolePermission.mockResolvedValueOnce(false);

		await expect(requirePermission("users.delete")).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "FORBIDDEN_PERMISSION",
		});

		const admin = makeSession({ role: "ADMIN" });
		mocks.getSession.mockResolvedValueOnce(admin);
		mocks.hasRolePermission.mockResolvedValueOnce(true);

		await expect(requirePermission("users.list.view")).resolves.toBe(admin);
	});

	it("requireOrgScope isolates ADMIN and USER to their organization and lets SUPER_ADMIN access any org", async () => {
		const superAdmin = makeSession({
			role: "SUPER_ADMIN",
			organizationId: null,
		});
		mocks.getSession.mockResolvedValueOnce(superAdmin);
		await expect(requireOrgScope("org_target")).resolves.toEqual({
			session: superAdmin,
			organizationId: "org_target",
			isSuperAdmin: true,
		});

		const adminOrgA = makeSession({
			role: "ADMIN",
			organizationId: "org_a",
		});
		mocks.getSession.mockResolvedValueOnce(adminOrgA);
		await expect(requireOrgScope("org_a")).resolves.toEqual({
			session: adminOrgA,
			organizationId: "org_a",
			isSuperAdmin: false,
		});

		mocks.getSession.mockResolvedValueOnce(adminOrgA);
		await expect(requireOrgScope("org_b")).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "FORBIDDEN_ORGANIZATION_SCOPE",
		});

		const unassignedUser = makeSession({
			role: "USER",
			organizationId: null,
		});
		mocks.getSession.mockResolvedValueOnce(unassignedUser);
		await expect(requireOrgScope()).rejects.toMatchObject({
			name: "AuthError",
			status: 403,
			message: "ORGANIZATION_REQUIRED",
		});
	});
});
