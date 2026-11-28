import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ZodType } from "zod";

const mocks = vi.hoisted(() => ({
	getServerSession: vi.fn(),
	getPendingTwoFactorChallenge: vi.fn(),
	cancelPendingTwoFactorChallenge: vi.fn(),
	requestPasswordResetOtp: vi.fn(),
	verifyPasswordResetOtp: vi.fn(),
	verifyPasswordResetTwoFactor: vi.fn(),
	validatePasswordResetToken: vi.fn(),
	completePasswordReset: vi.fn(),
	hashPassword: vi.fn(),
	updateUserPasswordHash: vi.fn(),
	deleteAllSessionsForUser: vi.fn(),
	recordAuditLog: vi.fn(),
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
					__validator: validatorSchema,
					__handler: fn,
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

vi.mock("better-auth/crypto", () => ({
	hashPassword: mocks.hashPassword,
}));

vi.mock("#/server/repositories/user.repository", () => ({
	updateUserPasswordHash: mocks.updateUserPasswordHash,
	deleteAllSessionsForUser: mocks.deleteAllSessionsForUser,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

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
		getServerSession: mocks.getServerSession,
	};
});

vi.mock("#/server/auth/two-factor-challenge", () => ({
	getPendingTwoFactorChallenge: mocks.getPendingTwoFactorChallenge,
	cancelPendingTwoFactorChallenge: mocks.cancelPendingTwoFactorChallenge,
}));

vi.mock("#/server/services/password-recovery.service", () => ({
	requestPasswordResetOtp: mocks.requestPasswordResetOtp,
	verifyPasswordResetOtp: mocks.verifyPasswordResetOtp,
	verifyPasswordResetTwoFactor: mocks.verifyPasswordResetTwoFactor,
	validatePasswordResetToken: mocks.validatePasswordResetToken,
	completePasswordReset: mocks.completePasswordReset,
}));

import {
	cancelPendingTwoFactorChallengeFn,
	completeInitialPasswordChangeFn,
	completePasswordResetFn,
	getPendingTwoFactorChallengeFn,
	getSessionFn,
	requestPasswordResetOtpFn,
	validatePasswordResetTokenFn,
	verifyPasswordResetOtpFn,
	verifyPasswordResetTwoFactorFn,
} from "#/features/authentication/server";

type MockServerFn = {
	__method: string;
	invoke: (rawData?: unknown) => Promise<unknown>;
};

describe("authentication server functions (ADR-002)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("getSessionFn delegates GET requests to getServerSession", async () => {
		const fn = getSessionFn as unknown as MockServerFn;
		expect(fn.__method).toBe("GET");

		const session = { user: { id: "u-1", role: "SUPER_ADMIN" } };
		mocks.getServerSession.mockResolvedValueOnce(session);

		expect(await fn.invoke()).toBe(session);
		expect(mocks.getServerSession).toHaveBeenCalledTimes(1);
	});

	it("getPendingTwoFactorChallengeFn delegates GET requests to getPendingTwoFactorChallenge", async () => {
		const fn = getPendingTwoFactorChallengeFn as unknown as MockServerFn;
		expect(fn.__method).toBe("GET");

		const pending = {
			name: "Jane Doe",
			firstName: "Jane",
			email: "jane@example.com",
			image: null,
		};
		mocks.getPendingTwoFactorChallenge.mockResolvedValueOnce(pending);

		expect(await fn.invoke()).toBe(pending);
		expect(mocks.getPendingTwoFactorChallenge).toHaveBeenCalledTimes(1);
	});

	it("cancelPendingTwoFactorChallengeFn delegates POST requests to cancelPendingTwoFactorChallenge", async () => {
		const fn = cancelPendingTwoFactorChallengeFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.cancelPendingTwoFactorChallenge.mockResolvedValueOnce({
			cancelled: true,
		});

		await expect(fn.invoke()).resolves.toEqual({ cancelled: true });
		expect(mocks.cancelPendingTwoFactorChallenge).toHaveBeenCalledTimes(1);
	});

	it("requestPasswordResetOtpFn validates email and delegates to service", async () => {
		const fn = requestPasswordResetOtpFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.requestPasswordResetOtp.mockResolvedValueOnce({ sent: true });
		await expect(
			fn.invoke({ email: "admin@example.com", isResend: true }),
		).resolves.toEqual({ sent: true });
		expect(mocks.requestPasswordResetOtp).toHaveBeenCalledWith({
			email: "admin@example.com",
			isResend: true,
		});

		await expect(fn.invoke({ email: "bad-email" })).rejects.toThrow();
	});

	it("verifyPasswordResetOtpFn validates 6-digit OTP and delegates to service", async () => {
		const fn = verifyPasswordResetOtpFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.verifyPasswordResetOtp.mockResolvedValueOnce({
			challengeToken: "tok-1",
		});
		await expect(
			fn.invoke({ email: "admin@example.com", otp: " 654321 " }),
		).resolves.toEqual({ challengeToken: "tok-1" });
		expect(mocks.verifyPasswordResetOtp).toHaveBeenCalledWith({
			email: "admin@example.com",
			otp: "654321",
		});

		await expect(
			fn.invoke({ email: "admin@example.com", otp: "12345" }),
		).rejects.toThrow();
	});

	it("verifyPasswordResetTwoFactorFn validates method and code", async () => {
		const fn = verifyPasswordResetTwoFactorFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.verifyPasswordResetTwoFactor.mockResolvedValueOnce({
			resetToken: "reset-1",
		});
		await expect(
			fn.invoke({
				challengeToken: "chal-1",
				method: "totp",
				code: " 123456 ",
			}),
		).resolves.toEqual({ resetToken: "reset-1" });
		expect(mocks.verifyPasswordResetTwoFactor).toHaveBeenCalledWith({
			challengeToken: "chal-1",
			method: "totp",
			code: "123456",
		});

		await expect(
			fn.invoke({
				challengeToken: "chal-1",
				method: "sms",
				code: "123456",
			}),
		).rejects.toThrow();
	});

	it("validatePasswordResetTokenFn validates non-empty token via GET", async () => {
		const fn = validatePasswordResetTokenFn as unknown as MockServerFn;
		expect(fn.__method).toBe("GET");

		mocks.validatePasswordResetToken.mockResolvedValueOnce({ valid: true });
		await expect(fn.invoke({ token: "valid-token" })).resolves.toEqual({
			valid: true,
		});
		expect(mocks.validatePasswordResetToken).toHaveBeenCalledWith(
			"valid-token",
		);

		await expect(fn.invoke({ token: "" })).rejects.toThrow();
	});

	it("completePasswordResetFn enforces strong password policy before calling service", async () => {
		const fn = completePasswordResetFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.completePasswordReset.mockResolvedValueOnce({ success: true });
		await expect(
			fn.invoke({
				token: "valid-token",
				newPassword: "StrongPassword1!",
			}),
		).resolves.toEqual({ success: true });
		expect(mocks.completePasswordReset).toHaveBeenCalledWith({
			token: "valid-token",
			newPassword: "StrongPassword1!",
		});

		await expect(
			fn.invoke({
				token: "valid-token",
				newPassword: "weak",
			}),
		).rejects.toThrow();
	});

	it("completeInitialPasswordChangeFn updates password, clears sessions, and audits only when mustChangePassword is true", async () => {
		const fn = completeInitialPasswordChangeFn as unknown as MockServerFn;
		expect(fn.__method).toBe("POST");

		mocks.getServerSession.mockResolvedValueOnce(null);
		await expect(
			fn.invoke({ newPassword: "StrongPassword1!" }),
		).rejects.toMatchObject({ status: 401 });

		mocks.getServerSession.mockResolvedValueOnce({
			user: { id: "u-1", mustChangePassword: false },
		});
		await expect(
			fn.invoke({ newPassword: "StrongPassword1!" }),
		).rejects.toMatchObject({
			status: 403,
			message: "PASSWORD_CHANGE_NOT_REQUIRED",
		});

		mocks.getServerSession.mockResolvedValueOnce({
			user: { id: "u-1", mustChangePassword: true },
		});
		mocks.hashPassword.mockResolvedValueOnce("hashed-new-pw");
		await expect(
			fn.invoke({ newPassword: "StrongPassword1!" }),
		).resolves.toEqual({ success: true });
		expect(mocks.updateUserPasswordHash).toHaveBeenCalledWith(
			"u-1",
			"hashed-new-pw",
		);
		expect(mocks.deleteAllSessionsForUser).toHaveBeenCalledWith("u-1");
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "u-1",
				action: "user.password.initial_changed",
			}),
		);
	});
});
