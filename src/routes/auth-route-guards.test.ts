import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	getSessionFn: vi.fn(),
	getPendingTwoFactorChallengeFn: vi.fn(),
	getMyPermissionsFn: vi.fn(),
	redirect: vi.fn((opts: { to: string }) => {
		const err = new Error(`REDIRECT:${opts.to}`) as Error & {
			redirectTo: string;
		};
		err.redirectTo = opts.to;
		return err;
	}),
	createFileRoute: vi.fn(
		(path: string) => (options: Record<string, unknown>) => ({
			path,
			options,
		}),
	),
}));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: mocks.createFileRoute,
	Outlet: () => null,
	redirect: mocks.redirect,
	useMatches: () => false,
}));

vi.mock("#/features/authentication/server", () => ({
	getSessionFn: mocks.getSessionFn,
	getPendingTwoFactorChallengeFn: mocks.getPendingTwoFactorChallengeFn,
}));

vi.mock("#/features/permissions/server", () => ({
	getMyPermissionsFn: mocks.getMyPermissionsFn,
}));

vi.mock("#/components/layout/app-sidebar", () => ({ AppSidebar: () => null }));
vi.mock("#/components/layout/app-topbar", () => ({ AppTopbar: () => null }));
vi.mock("#/components/layout/settings-sidebar", () => ({
	SettingsSidebar: () => null,
}));
vi.mock("#/components/shared/language-switcher", () => ({
	LanguageSwitcher: () => null,
}));
vi.mock("#/features/permissions/context", () => ({
	PermissionsProvider: () => null,
}));
vi.mock("#/hooks/use-page-view-audit", () => ({
	usePageViewAudit: vi.fn(),
}));
vi.mock("#/i18n", () => ({
	useTranslations: () => (key: string) => key,
}));
vi.mock("#/integrations/rollbar", () => ({
	RollbarUserSync: () => null,
}));

import { account, session, twoFactor, user, verification } from "#/db/schema";
import { Route as AppRoute } from "#/routes/_app";
import { Route as AuthRoute } from "#/routes/_auth";
import { Route as AuthChallengeRoute } from "#/routes/_auth/auth.challenge";
import { Route as SettingsRoute } from "#/routes/_settings";

type RouteWithBeforeLoad = {
	options: {
		beforeLoad: (ctx: { location: { pathname: string } }) => Promise<unknown>;
	};
};

const appBeforeLoad = (AppRoute as unknown as RouteWithBeforeLoad).options
	.beforeLoad;
const authBeforeLoad = (AuthRoute as unknown as RouteWithBeforeLoad).options
	.beforeLoad;
const authChallengeBeforeLoad = (
	AuthChallengeRoute as unknown as RouteWithBeforeLoad
).options.beforeLoad;
const settingsBeforeLoad = (SettingsRoute as unknown as RouteWithBeforeLoad)
	.options.beforeLoad;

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

describe("ADR-002 route guards and authentication policy", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe("/_auth beforeLoad", () => {
		it("allows unauthenticated visitors onto /login", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(null);

			await expect(
				authBeforeLoad({ location: { pathname: "/login" } }),
			).resolves.toBeUndefined();
		});

		it("redirects fully authenticated 2FA users to /dashboard", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(makeSession());

			await expect(
				authBeforeLoad({ location: { pathname: "/login" } }),
			).rejects.toMatchObject({ redirectTo: "/dashboard" });
		});

		it("redirects authenticated users with mustChangePassword to /change-password (even before 2FA)", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ mustChangePassword: true, twoFactorEnabled: false }),
			);

			await expect(
				authBeforeLoad({ location: { pathname: "/login" } }),
			).rejects.toMatchObject({ redirectTo: "/change-password" });

			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ mustChangePassword: true, twoFactorEnabled: false }),
			);
			await expect(
				authBeforeLoad({ location: { pathname: "/change-password" } }),
			).resolves.toBeUndefined();
		});

		it("forces mandatory 2FA enrollment when twoFactorEnabled is false", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);

			await expect(
				authBeforeLoad({ location: { pathname: "/login" } }),
			).rejects.toMatchObject({ redirectTo: "/setup-2fa" });

			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);
			await expect(
				authBeforeLoad({ location: { pathname: "/setup-2fa" } }),
			).resolves.toBeUndefined();
		});
	});

	describe("/_auth/auth/challenge beforeLoad", () => {
		it("redirects direct visitors without a verified pending 2FA challenge to /login", async () => {
			mocks.getPendingTwoFactorChallengeFn.mockResolvedValueOnce(null);

			await expect(
				authChallengeBeforeLoad({ location: { pathname: "/auth/challenge" } }),
			).rejects.toMatchObject({ redirectTo: "/login" });
		});

		it("returns pendingUser context when a valid signed 2FA challenge exists", async () => {
			const pendingUser = {
				name: "Jane Doe",
				firstName: "Jane",
				email: "jane@example.com",
				image: null,
			};
			mocks.getPendingTwoFactorChallengeFn.mockResolvedValueOnce(pendingUser);

			await expect(
				authChallengeBeforeLoad({ location: { pathname: "/auth/challenge" } }),
			).resolves.toEqual({ pendingUser });
		});
	});

	describe("/_app beforeLoad", () => {
		it("redirects unauthenticated users to /login", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(null);

			await expect(
				appBeforeLoad({ location: { pathname: "/dashboard" } }),
			).rejects.toMatchObject({ redirectTo: "/login" });
		});

		it("redirects users without 2FA to /setup-2fa", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);

			await expect(
				appBeforeLoad({ location: { pathname: "/dashboard" } }),
			).rejects.toMatchObject({ redirectTo: "/setup-2fa" });
		});

		it("redirects users who must change password to /change-password before /setup-2fa", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ mustChangePassword: true, twoFactorEnabled: false }),
			);

			await expect(
				appBeforeLoad({ location: { pathname: "/dashboard" } }),
			).rejects.toMatchObject({ redirectTo: "/change-password" });
		});

		it("returns session, user, and permissions for fully authenticated users", async () => {
			const activeSession = makeSession({ role: "SUPER_ADMIN" });
			mocks.getSessionFn.mockResolvedValueOnce(activeSession);
			mocks.getMyPermissionsFn.mockResolvedValueOnce({
				permissions: { "dashboard.overview.view": true },
			});

			const context = await appBeforeLoad({
				location: { pathname: "/dashboard" },
			});

			expect(context).toEqual({
				session: activeSession,
				user: activeSession.user,
				permissions: { "dashboard.overview.view": true },
			});
		});
	});

	describe("/_settings beforeLoad", () => {
		it("redirects unauthenticated users to /login and unenrolled users to /setup-2fa", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(null);
			await expect(
				settingsBeforeLoad({ location: { pathname: "/settings/profile" } }),
			).rejects.toMatchObject({ redirectTo: "/login" });

			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);
			await expect(
				settingsBeforeLoad({ location: { pathname: "/settings/profile" } }),
			).rejects.toMatchObject({ redirectTo: "/setup-2fa" });
		});

		it("redirects mustChangePassword users away from /settings to /change-password", async () => {
			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ mustChangePassword: true }),
			);
			await expect(
				settingsBeforeLoad({ location: { pathname: "/settings/profile" } }),
			).rejects.toMatchObject({ redirectTo: "/change-password" });

			mocks.getSessionFn.mockResolvedValueOnce(
				makeSession({ mustChangePassword: true }),
			);
			await expect(
				settingsBeforeLoad({ location: { pathname: "/settings/security" } }),
			).rejects.toMatchObject({ redirectTo: "/change-password" });
		});
	});

	describe("No Sign-Up Policy & Drizzle Auth Schema (ADR-002 Sections 3, 6, 8)", () => {
		it("does not expose any /sign-up, /register, or /join routes under src/routes/_auth", () => {
			const authRoutesDir = resolve(process.cwd(), "src/routes/_auth");
			const files = readdirSync(authRoutesDir);

			expect(files).toContain("login.tsx");
			expect(files).toContain("change-password.tsx");
			expect(files).toContain("auth.challenge.tsx");
			expect(files).toContain("auth.challenge.index.tsx");
			expect(files).toContain("auth.challenge.authenticator.tsx");
			expect(files).toContain("auth.challenge.email.tsx");
			expect(files).toContain("auth.challenge.backup-code.tsx");
			expect(files).not.toContain("verify-2fa.tsx");
			expect(files).toContain("setup-2fa.tsx");
			for (const forbidden of ["sign-up", "signup", "register", "join"]) {
				expect(
					files.some((file) => file.toLowerCase().includes(forbidden)),
				).toBe(false);
			}
		});

		it("defines all required Better Auth Drizzle tables and security columns", () => {
			expect(user.role).toBeDefined();
			expect(user.twoFactorEnabled).toBeDefined();
			expect(user.emailVerified).toBeDefined();
			expect(session.token).toBeDefined();
			expect(session.expiresAt).toBeDefined();
			expect(account.providerId).toBeDefined();
			expect(account.password).toBeDefined();
			expect(verification.identifier).toBeDefined();
			expect(verification.value).toBeDefined();
			expect(twoFactor.secret).toBeDefined();
			expect(twoFactor.backupCodes).toBeDefined();
		});
	});
});
