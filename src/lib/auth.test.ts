import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
	const insertValues = vi.fn();
	const insert = vi.fn(() => ({ values: insertValues }));
	const updateWhere = vi.fn();
	const updateSet = vi.fn(() => ({ where: updateWhere }));
	const update = vi.fn(() => ({ set: updateSet }));

	return {
		betterAuth: vi.fn((config: unknown) => ({
			__config: config,
			handler: vi.fn(),
			api: { getSession: vi.fn() },
		})),
		getServerEnv: vi.fn(() => ({
			BETTER_AUTH_URL: "https://registry.example.com",
			BETTER_AUTH_SECRET: "super-secret-auth-key",
		})),
		recordAuditLog: vi.fn(),
		sendTwoFactorOtpEmail: vi.fn(),
		db: {
			insert,
			update,
		},
		insertValues,
		updateSet,
		updateWhere,
	};
});

vi.mock("better-auth", () => ({
	betterAuth: mocks.betterAuth,
}));

vi.mock("#/db/index", () => ({
	db: mocks.db,
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: mocks.getServerEnv,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

vi.mock("#/server/email/email.service", () => ({
	sendTwoFactorOtpEmail: mocks.sendTwoFactorOtpEmail,
}));

import * as schema from "#/db/schema";
import { auth } from "#/lib/auth";

interface CapturedTwoFactorPlugin {
	id: string;
	options: {
		issuer: string;
		totpOptions: { digits: number; period: number };
		otpOptions: {
			period: number;
			digits: number;
			allowedAttempts: number;
			storeOTP: string;
			sendOTP: (params: {
				user: { email: string; name: string };
				otp: string;
			}) => Promise<void>;
		};
		accountLockout: {
			enabled: boolean;
			maxFailedAttempts: number;
			durationSeconds: number;
		};
	};
}

interface CapturedAuthConfig {
	appName: string;
	baseURL: string;
	secret: string;
	database: unknown;
	emailAndPassword: {
		enabled: boolean;
		disableSignUp: boolean;
	};
	user: {
		additionalFields: Record<
			string,
			{
				type: unknown;
				required: boolean;
				defaultValue: unknown;
				input: boolean;
			}
		>;
	};
	databaseHooks: {
		session: {
			create: {
				after: (session: {
					id: string;
					userId: string;
					ipAddress?: string | null;
					userAgent?: string | null;
					createdAt?: Date;
				}) => Promise<void>;
			};
			delete: {
				after: (session: {
					id: string;
					userId: string;
					ipAddress?: string | null;
					userAgent?: string | null;
				}) => Promise<void>;
			};
		};
	};
	rateLimit: {
		enabled: boolean;
		window: number;
		max: number;
		customRules: Record<string, { window: number; max: number }>;
	};
	plugins: Array<{ id: string }>;
}

const config = (auth as unknown as { __config: CapturedAuthConfig }).__config;

describe("Better Auth server configuration (ADR-002)", () => {
	beforeEach(() => {
		mocks.insertValues.mockReset();
		mocks.updateSet.mockClear();
		mocks.updateWhere.mockReset();
		mocks.db.insert.mockClear();
		mocks.db.update.mockClear();
		mocks.recordAuditLog.mockReset();
		mocks.sendTwoFactorOtpEmail.mockReset();
	});

	it("configures app metadata, env secrets, Drizzle PG adapter, and disables public sign-up", () => {
		expect(config.appName).toBe("Inhouse Monitoring");
		expect(config.baseURL).toBe("https://registry.example.com");
		expect(config.secret).toBe("super-secret-auth-key");
		expect(typeof config.database).toBe("function");
		expect(config.emailAndPassword).toEqual({
			enabled: true,
			disableSignUp: true,
		});
	});

	it("marks privileged user additionalFields as input: false to prevent client tampering", () => {
		const { additionalFields } = config.user;

		expect(additionalFields.role).toEqual({
			type: ["SUPER_ADMIN", "ADMIN", "USER"],
			required: true,
			defaultValue: "USER",
			input: false,
		});
		expect(additionalFields.status).toEqual({
			type: ["ACTIVE", "SUSPENDED"],
			required: true,
			defaultValue: "ACTIVE",
			input: false,
		});
		expect(additionalFields.mustChangePassword).toEqual({
			type: "boolean",
			required: false,
			defaultValue: false,
			input: false,
		});
		expect(additionalFields.firstName.input).toBe(true);
		expect(additionalFields.lastName.input).toBe(true);
	});

	it("enforces rate limiting on sign-in and 2FA OTP/TOTP endpoints", () => {
		expect(config.rateLimit).toEqual({
			enabled: true,
			window: 60,
			max: 100,
			customRules: {
				"/sign-in/email": { window: 60, max: 5 },
				"/two-factor/send-otp": { window: 60, max: 3 },
				"/two-factor/verify-otp": { window: 60, max: 5 },
				"/two-factor/verify-totp": { window: 60, max: 5 },
			},
		});
	});

	it("configures twoFactor (TOTP + Email OTP + lockout), dash, and tanstackStartCookies plugins", async () => {
		expect(config.plugins.map((plugin) => plugin.id)).toEqual([
			"two-factor",
			"dash",
			"tanstack-start-cookies",
		]);

		const twoFactorPlugin = config
			.plugins[0] as unknown as CapturedTwoFactorPlugin;
		const twoFactorOpts = twoFactorPlugin.options;

		expect(twoFactorOpts.issuer).toBe("Inhouse Monitoring");
		expect(twoFactorOpts.totpOptions).toEqual({ digits: 6, period: 30 });
		expect(twoFactorOpts.otpOptions).toMatchObject({
			period: 5,
			digits: 6,
			allowedAttempts: 5,
			storeOTP: "hashed",
		});
		expect(twoFactorOpts.accountLockout).toEqual({
			enabled: true,
			maxFailedAttempts: 10,
			durationSeconds: 900,
		});

		mocks.sendTwoFactorOtpEmail.mockResolvedValueOnce({
			messageId: "msg-1",
			provider: "resend",
		});

		await twoFactorOpts.otpOptions.sendOTP({
			user: { email: "admin@example.com", name: "Admin User" },
			otp: "654321",
		});

		expect(mocks.sendTwoFactorOtpEmail).toHaveBeenCalledWith({
			toEmail: "admin@example.com",
			toName: "Admin User",
			otp: "654321",
			expiresInMinutes: 5,
		});
	});

	describe("databaseHooks.session.create.after", () => {
		it("records session activity and auth.login audit log", async () => {
			mocks.insertValues.mockResolvedValueOnce(undefined);
			mocks.recordAuditLog.mockResolvedValueOnce(undefined);
			const createdAt = new Date("2026-11-26T04:00:00Z");

			await config.databaseHooks.session.create.after({
				id: "sess-123",
				userId: "user-1",
				ipAddress: "203.0.113.10",
				userAgent: "VitestBrowser/1.0",
				createdAt,
			});

			expect(mocks.db.insert).toHaveBeenCalledWith(schema.sessionActivity);
			expect(mocks.insertValues).toHaveBeenCalledWith({
				id: expect.any(String),
				sessionId: "sess-123",
				userId: "user-1",
				ipAddress: "203.0.113.10",
				userAgent: "VitestBrowser/1.0",
				loggedInAt: createdAt,
			});
			expect(mocks.recordAuditLog).toHaveBeenCalledWith({
				actorId: "user-1",
				action: "auth.login",
				resource: "session",
				resourceId: "sess-123",
				ipAddress: "203.0.113.10",
				userAgent: "VitestBrowser/1.0",
			});
		});

		it("normalizes missing ipAddress/userAgent to null and defaults loggedInAt", async () => {
			mocks.insertValues.mockResolvedValueOnce(undefined);
			mocks.recordAuditLog.mockResolvedValueOnce(undefined);

			await config.databaseHooks.session.create.after({
				id: "sess-456",
				userId: "user-2",
			});

			expect(mocks.insertValues).toHaveBeenCalledWith({
				id: expect.any(String),
				sessionId: "sess-456",
				userId: "user-2",
				ipAddress: null,
				userAgent: null,
				loggedInAt: expect.any(Date),
			});
			expect(mocks.recordAuditLog).toHaveBeenCalledWith({
				actorId: "user-2",
				action: "auth.login",
				resource: "session",
				resourceId: "sess-456",
				ipAddress: null,
				userAgent: null,
			});
		});

		it("swallows sessionActivity and audit log errors so sign-in is never blocked", async () => {
			mocks.insertValues.mockRejectedValueOnce(new Error("DB write failed"));
			mocks.recordAuditLog.mockRejectedValueOnce(
				new Error("Audit write failed"),
			);

			await expect(
				config.databaseHooks.session.create.after({
					id: "sess-err",
					userId: "user-1",
				}),
			).resolves.toBeUndefined();

			expect(mocks.recordAuditLog).toHaveBeenCalledTimes(1);
		});
	});

	describe("databaseHooks.session.delete.after", () => {
		it("marks session activity loggedOutAt and records auth.logout audit log", async () => {
			mocks.updateWhere.mockResolvedValueOnce(undefined);
			mocks.recordAuditLog.mockResolvedValueOnce(undefined);

			await config.databaseHooks.session.delete.after({
				id: "sess-789",
				userId: "user-1",
				ipAddress: "198.51.100.5",
				userAgent: "VitestBrowser/1.0",
			});

			expect(mocks.db.update).toHaveBeenCalledWith(schema.sessionActivity);
			expect(mocks.updateSet).toHaveBeenCalledWith({
				loggedOutAt: expect.any(Date),
			});
			expect(mocks.updateWhere).toHaveBeenCalledTimes(1);
			expect(mocks.recordAuditLog).toHaveBeenCalledWith({
				actorId: "user-1",
				action: "auth.logout",
				resource: "session",
				resourceId: "sess-789",
				ipAddress: "198.51.100.5",
				userAgent: "VitestBrowser/1.0",
			});
		});

		it("swallows sessionActivity and audit log errors so sign-out is never blocked", async () => {
			mocks.updateWhere.mockRejectedValueOnce(new Error("DB update failed"));
			mocks.recordAuditLog.mockRejectedValueOnce(
				new Error("Audit write failed"),
			);

			await expect(
				config.databaseHooks.session.delete.after({
					id: "sess-del-err",
					userId: "user-1",
				}),
			).resolves.toBeUndefined();

			expect(mocks.recordAuditLog).toHaveBeenCalledWith({
				actorId: "user-1",
				action: "auth.logout",
				resource: "session",
				resourceId: "sess-del-err",
				ipAddress: null,
				userAgent: null,
			});
		});
	});
});
