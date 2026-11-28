import { symmetricEncrypt } from "better-auth/crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	findUserByEmail: vi.fn(),
	findUserById: vi.fn(),
	findPasswordResetDailyCounter: vi.fn(),
	upsertPasswordResetDailyCounter: vi.fn(),
	upsertPasswordResetOtp: vi.fn(),
	findPasswordResetOtp: vi.fn(),
	deletePasswordResetOtp: vi.fn(),
	updateVerificationValue: vi.fn(),
	createPasswordResetTwoFactorChallenge: vi.fn(),
	findPasswordResetTwoFactorChallenge: vi.fn(),
	deletePasswordResetTwoFactorChallenge: vi.fn(),
	findTwoFactorRecordByUserId: vi.fn(),
	updateTwoFactorFailureState: vi.fn(),
	updateTwoFactorBackupCodes: vi.fn(),
	createPasswordResetToken: vi.fn(),
	findPasswordResetToken: vi.fn(),
	deletePasswordResetToken: vi.fn(),
	updateUserPasswordHash: vi.fn(),
	deleteAllSessionsForUser: vi.fn(),
	sendPasswordResetOtpEmail: vi.fn(),
	sendPasswordChangedNoticeEmail: vi.fn(),
	recordAuditLog: vi.fn(),
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: () => ({
		BETTER_AUTH_SECRET: "test-secret-key-at-least-32-characters-long",
		BETTER_AUTH_URL: "https://registry.example.com",
	}),
}));

vi.mock("#/server/repositories/user.repository", () => ({
	findUserByEmail: mocks.findUserByEmail,
	findUserById: mocks.findUserById,
	findPasswordResetDailyCounter: mocks.findPasswordResetDailyCounter,
	upsertPasswordResetDailyCounter: mocks.upsertPasswordResetDailyCounter,
	upsertPasswordResetOtp: mocks.upsertPasswordResetOtp,
	findPasswordResetOtp: mocks.findPasswordResetOtp,
	deletePasswordResetOtp: mocks.deletePasswordResetOtp,
	updateVerificationValue: mocks.updateVerificationValue,
	createPasswordResetTwoFactorChallenge:
		mocks.createPasswordResetTwoFactorChallenge,
	findPasswordResetTwoFactorChallenge:
		mocks.findPasswordResetTwoFactorChallenge,
	deletePasswordResetTwoFactorChallenge:
		mocks.deletePasswordResetTwoFactorChallenge,
	findTwoFactorRecordByUserId: mocks.findTwoFactorRecordByUserId,
	updateTwoFactorFailureState: mocks.updateTwoFactorFailureState,
	updateTwoFactorBackupCodes: mocks.updateTwoFactorBackupCodes,
	createPasswordResetToken: mocks.createPasswordResetToken,
	findPasswordResetToken: mocks.findPasswordResetToken,
	deletePasswordResetToken: mocks.deletePasswordResetToken,
	updateUserPasswordHash: mocks.updateUserPasswordHash,
	deleteAllSessionsForUser: mocks.deleteAllSessionsForUser,
}));

vi.mock("#/server/email/email.service", () => ({
	sendPasswordResetOtpEmail: mocks.sendPasswordResetOtpEmail,
	sendPasswordChangedNoticeEmail: mocks.sendPasswordChangedNoticeEmail,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

import {
	completePasswordReset,
	generateTotpCode,
	hashSecret,
	requestPasswordResetOtp,
	validatePasswordResetToken,
	verifyPasswordResetOtp,
	verifyPasswordResetTwoFactor,
} from "#/server/services/password-recovery.service";

const TEST_SECRET = "test-secret-key-at-least-32-characters-long";

describe("password-recovery.service", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("returns ok without sending email for unknown or suspended accounts (zero enumeration)", async () => {
		mocks.findUserByEmail.mockResolvedValueOnce(null);
		expect(
			await requestPasswordResetOtp({ email: "unknown@example.com" }),
		).toEqual({ ok: true });
		expect(mocks.sendPasswordResetOtpEmail).not.toHaveBeenCalled();

		mocks.findUserByEmail.mockResolvedValueOnce({
			id: "u-susp",
			email: "susp@example.com",
			name: "Suspended User",
			status: "SUSPENDED",
		});
		expect(
			await requestPasswordResetOtp({ email: "susp@example.com" }),
		).toEqual({ ok: true });
		expect(mocks.sendPasswordResetOtpEmail).not.toHaveBeenCalled();
	});

	it("enforces the rolling 24-hour 3-send OTP cap", async () => {
		const now = Date.now();
		mocks.findUserByEmail.mockResolvedValue({
			id: "u-1",
			email: "user@example.com",
			name: "Active User",
			status: "ACTIVE",
		});
		mocks.findPasswordResetDailyCounter.mockResolvedValueOnce({
			id: "c-1",
			value: JSON.stringify({
				timestamps: [now - 7200_000, now - 3600_000, now - 120_000],
			}),
		});

		await expect(
			requestPasswordResetOtp({ email: "user@example.com", isResend: true }),
		).rejects.toThrow("DAILY_LIMIT_REACHED");
		expect(mocks.sendPasswordResetOtpEmail).not.toHaveBeenCalled();
	});

	it("routes to two_factor step when twoFactorEnabled is true and directly to reset_password when false", async () => {
		const otp = "123456";
		const future = new Date(Date.now() + 600_000);

		// Case 1: twoFactorEnabled = true
		mocks.findUserByEmail.mockResolvedValueOnce({
			id: "u-2fa",
			email: "2fa@example.com",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-1",
			value: JSON.stringify({ otpHash: hashSecret(otp), attempts: 0 }),
			expiresAt: future,
		});

		const res1 = await verifyPasswordResetOtp({
			email: "2fa@example.com",
			otp,
		});
		expect(res1.nextStep).toBe("two_factor");
		expect(mocks.deletePasswordResetOtp).toHaveBeenCalledWith("u-2fa");
		expect(mocks.createPasswordResetTwoFactorChallenge).toHaveBeenCalledTimes(
			1,
		);

		// Case 2: twoFactorEnabled = false
		mocks.findUserByEmail.mockResolvedValueOnce({
			id: "u-no2fa",
			email: "no2fa@example.com",
			status: "ACTIVE",
			twoFactorEnabled: false,
		});
		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-2",
			value: JSON.stringify({ otpHash: hashSecret(otp), attempts: 0 }),
			expiresAt: future,
		});

		const res2 = await verifyPasswordResetOtp({
			email: "no2fa@example.com",
			otp,
		});
		expect(res2.nextStep).toBe("reset_password");
		expect(mocks.createPasswordResetToken).toHaveBeenCalledTimes(1);
	});

	it("verifies TOTP and backup codes in Step 3 and issues reset token", async () => {
		const totpSecret = "JBSWY3DPEHPK3PXP1234567890";
		const encryptedSecret = await symmetricEncrypt({
			key: TEST_SECRET,
			data: totpSecret,
		});
		const encryptedBackupCodes = await symmetricEncrypt({
			key: TEST_SECRET,
			data: JSON.stringify(["AAAAA-11111", "BBBBB-22222"]),
		});

		const challengeToken = "challenge-token-1";
		const future = new Date(Date.now() + 600_000);
		const counter = Math.floor(Date.now() / 1000 / 30);
		const validTotp = generateTotpCode(totpSecret, counter);

		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-1",
			value: JSON.stringify({ userId: "u-2fa", attempts: 0 }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-2fa",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findTwoFactorRecordByUserId.mockResolvedValueOnce({
			id: "tf-1",
			secret: encryptedSecret,
			backupCodes: encryptedBackupCodes,
			failedVerificationCount: 0,
			lockedUntil: null,
		});

		const totpResult = await verifyPasswordResetTwoFactor({
			challengeToken,
			method: "totp",
			code: validTotp,
		});
		expect(totpResult.resetToken).toBeTruthy();
		expect(mocks.deletePasswordResetTwoFactorChallenge).toHaveBeenCalledTimes(
			1,
		);

		// Backup code consumption
		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-2",
			value: JSON.stringify({ userId: "u-2fa", attempts: 0 }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-2fa",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findTwoFactorRecordByUserId.mockResolvedValueOnce({
			id: "tf-1",
			secret: encryptedSecret,
			backupCodes: encryptedBackupCodes,
			failedVerificationCount: 0,
			lockedUntil: null,
		});

		const backupResult = await verifyPasswordResetTwoFactor({
			challengeToken: "challenge-token-2",
			method: "backup_code",
			code: "AAAAA-11111",
		});
		expect(backupResult.resetToken).toBeTruthy();
		expect(mocks.updateTwoFactorBackupCodes).toHaveBeenCalledTimes(1);
	});

	it("validates reset token without consuming it, and completes reset atomically", async () => {
		const rawToken = "valid-reset-token";
		const future = new Date(Date.now() + 3600_000);
		mocks.findPasswordResetToken.mockResolvedValue({
			id: "tok-1",
			value: JSON.stringify({ userId: "u-1", source: "admin_link" }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValue({
			id: "u-1",
			email: "user@example.com",
			name: "User One",
			status: "ACTIVE",
		});

		expect(await validatePasswordResetToken(rawToken)).toEqual({ valid: true });
		expect(mocks.deletePasswordResetToken).not.toHaveBeenCalled();

		expect(
			await completePasswordReset({
				token: rawToken,
				newPassword: "StrongPassword!123",
			}),
		).toEqual({ success: true });

		expect(mocks.updateUserPasswordHash).toHaveBeenCalledWith(
			"u-1",
			expect.any(String),
		);
		expect(mocks.deleteAllSessionsForUser).toHaveBeenCalledWith("u-1");
		expect(mocks.deletePasswordResetToken).toHaveBeenCalledWith(
			hashSecret(rawToken),
			"u-1",
		);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "user.password.reset_completed",
				resourceId: "u-1",
			}),
		);
		expect(mocks.sendPasswordChangedNoticeEmail).toHaveBeenCalledTimes(1);
	});

	it("requestPasswordResetOtp handles happy path, silent daily cap, resend cooldown, corrupt counter, and email failure", async () => {
		const now = Date.now();
		mocks.findUserByEmail.mockResolvedValue({
			id: "u-1",
			email: "user@example.com",
			name: "Active User",
			status: "ACTIVE",
		});

		// Happy path with corrupt counter JSON (falls back cleanly)
		mocks.findPasswordResetDailyCounter.mockResolvedValueOnce({
			id: "c-bad",
			value: "not-json",
		});
		mocks.sendPasswordResetOtpEmail.mockResolvedValueOnce({
			messageId: "m-1",
			provider: "resend",
		});
		expect(
			await requestPasswordResetOtp({ email: " USER@example.com " }),
		).toEqual({ ok: true });
		expect(mocks.upsertPasswordResetOtp).toHaveBeenCalledTimes(1);
		expect(mocks.upsertPasswordResetDailyCounter).toHaveBeenCalledTimes(1);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "user.password.reset_otp_sent",
				metadata: { sendsInLast24h: 1 },
			}),
		);

		// Daily limit reached on initial submit (non-resend) stays zero-enumeration
		mocks.findPasswordResetDailyCounter.mockResolvedValueOnce({
			id: "c-2",
			value: JSON.stringify({
				timestamps: [now - 7200_000, now - 3600_000, now - 120_000],
			}),
		});
		expect(
			await requestPasswordResetOtp({ email: "user@example.com" }),
		).toEqual({ ok: true });

		// Cooldown active on resend (< 60s)
		mocks.findPasswordResetDailyCounter.mockResolvedValueOnce({
			id: "c-3",
			value: JSON.stringify({ timestamps: [now - 10_000] }),
		});
		await expect(
			requestPasswordResetOtp({ email: "user@example.com", isResend: true }),
		).rejects.toThrow("COOLDOWN_ACTIVE");

		// Delivery failure cleans up OTP
		mocks.findPasswordResetDailyCounter.mockResolvedValueOnce(null);
		mocks.sendPasswordResetOtpEmail.mockRejectedValueOnce(
			new Error("Resend timeout"),
		);
		await expect(
			requestPasswordResetOtp({ email: "user@example.com" }),
		).rejects.toThrow("EMAIL_DELIVERY_FAILED");
		expect(mocks.deletePasswordResetOtp).toHaveBeenCalledWith("u-1");
	});

	it("verifyPasswordResetOtp handles unknown user, missing/expired/corrupt OTP, wrong attempts, and max attempts", async () => {
		const future = new Date(Date.now() + 600_000);

		mocks.findUserByEmail.mockResolvedValueOnce(null);
		await expect(
			verifyPasswordResetOtp({ email: "none@example.com", otp: "123456" }),
		).rejects.toThrow("INVALID_OTP");

		mocks.findUserByEmail.mockResolvedValue({
			id: "u-1",
			email: "user@example.com",
			status: "ACTIVE",
			twoFactorEnabled: false,
		});

		mocks.findPasswordResetOtp.mockResolvedValueOnce(null);
		await expect(
			verifyPasswordResetOtp({ email: "user@example.com", otp: "123456" }),
		).rejects.toThrow("OTP_EXPIRED");

		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-exp",
			value: "{}",
			expiresAt: new Date(Date.now() - 1000),
		});
		await expect(
			verifyPasswordResetOtp({ email: "user@example.com", otp: "123456" }),
		).rejects.toThrow("OTP_EXPIRED");

		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-bad",
			value: "not-json",
			expiresAt: future,
		});
		await expect(
			verifyPasswordResetOtp({ email: "user@example.com", otp: "123456" }),
		).rejects.toThrow("OTP_EXPIRED");

		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-max",
			value: JSON.stringify({ otpHash: hashSecret("654321"), attempts: 5 }),
			expiresAt: future,
		});
		await expect(
			verifyPasswordResetOtp({ email: "user@example.com", otp: "654321" }),
		).rejects.toThrow("TOO_MANY_ATTEMPTS");

		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-wrong-1",
			value: JSON.stringify({ otpHash: hashSecret("654321"), attempts: 1 }),
			expiresAt: future,
		});
		await expect(
			verifyPasswordResetOtp({ email: "user@example.com", otp: "000000" }),
		).rejects.toThrow("INVALID_OTP");
		expect(mocks.updateVerificationValue).toHaveBeenCalledWith(
			"otp-wrong-1",
			expect.stringContaining('"attempts":2'),
		);

		mocks.findPasswordResetOtp.mockResolvedValueOnce({
			id: "otp-wrong-5",
			value: JSON.stringify({ otpHash: hashSecret("654321"), attempts: 4 }),
			expiresAt: future,
		});
		await expect(
			verifyPasswordResetOtp({ email: "user@example.com", otp: "000000" }),
		).rejects.toThrow("TOO_MANY_ATTEMPTS");
	});

	it("verifyPasswordResetTwoFactor handles expiry, lockout, base32 TOTP, failed attempts, and counter reset", async () => {
		const future = new Date(Date.now() + 600_000);

		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce(null);
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "missing",
				method: "totp",
				code: "123456",
			}),
		).rejects.toThrow("CHALLENGE_EXPIRED");

		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-exp",
			value: "{}",
			expiresAt: new Date(Date.now() - 1000),
		});
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "exp",
				method: "totp",
				code: "123456",
			}),
		).rejects.toThrow("CHALLENGE_EXPIRED");

		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-bad",
			value: "not-json",
			expiresAt: future,
		});
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "bad",
				method: "totp",
				code: "123456",
			}),
		).rejects.toThrow("CHALLENGE_EXPIRED");

		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-max",
			value: JSON.stringify({ userId: "u-2fa", attempts: 5 }),
			expiresAt: future,
		});
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "max",
				method: "totp",
				code: "123456",
			}),
		).rejects.toThrow("TOO_MANY_ATTEMPTS");

		// Missing 2FA record
		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-notf",
			value: JSON.stringify({ userId: "u-2fa", attempts: 0 }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-2fa",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findTwoFactorRecordByUserId.mockResolvedValueOnce(null);
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "notf",
				method: "totp",
				code: "123456",
			}),
		).rejects.toThrow("TWO_FACTOR_NOT_CONFIGURED");

		// Account locked
		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-lock",
			value: JSON.stringify({ userId: "u-2fa", attempts: 0 }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-2fa",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findTwoFactorRecordByUserId.mockResolvedValueOnce({
			id: "tf-1",
			lockedUntil: new Date(Date.now() + 60_000),
		});
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "lock",
				method: "totp",
				code: "123456",
			}),
		).rejects.toThrow("TWO_FACTOR_LOCKED");

		// Failed TOTP triggers account lockout on 10th failure and challenge deletion on 5th attempt
		const base32Secret = "base32:JBSWY3DPEHPK3PXP";
		const encryptedBase32 = await symmetricEncrypt({
			key: TEST_SECRET,
			data: base32Secret,
		});
		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-fail",
			value: JSON.stringify({ userId: "u-2fa", attempts: 4 }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-2fa",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findTwoFactorRecordByUserId.mockResolvedValueOnce({
			id: "tf-1",
			secret: encryptedBase32,
			backupCodes: "bad",
			failedVerificationCount: 9,
			lockedUntil: null,
		});
		await expect(
			verifyPasswordResetTwoFactor({
				challengeToken: "fail",
				method: "totp",
				code: "not-6-digits",
			}),
		).rejects.toThrow("TOO_MANY_ATTEMPTS");
		expect(mocks.updateTwoFactorFailureState).toHaveBeenCalledWith(
			"tf-1",
			expect.objectContaining({
				failedVerificationCount: 10,
				lockedUntil: expect.any(Date),
			}),
		);

		// Successful backup code resets previous failedVerificationCount to 0
		const encryptedCodes = await symmetricEncrypt({
			key: TEST_SECRET,
			data: JSON.stringify(["CODE-1"]),
		});
		mocks.findPasswordResetTwoFactorChallenge.mockResolvedValueOnce({
			id: "ch-ok",
			value: JSON.stringify({ userId: "u-2fa", attempts: 1 }),
			expiresAt: future,
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-2fa",
			status: "ACTIVE",
			twoFactorEnabled: true,
		});
		mocks.findTwoFactorRecordByUserId.mockResolvedValueOnce({
			id: "tf-1",
			secret: encryptedBase32,
			backupCodes: encryptedCodes,
			failedVerificationCount: 3,
			lockedUntil: null,
		});
		const ok = await verifyPasswordResetTwoFactor({
			challengeToken: "ok",
			method: "backup_code",
			code: "CODE-1",
		});
		expect(ok.resetToken).toBeTruthy();
		expect(mocks.updateTwoFactorFailureState).toHaveBeenLastCalledWith("tf-1", {
			failedVerificationCount: 0,
			lockedUntil: null,
		});
	});

	it("validatePasswordResetToken and completePasswordReset handle invalid/expired/corrupt tokens and notice errors", async () => {
		expect(await validatePasswordResetToken("   ")).toEqual({ valid: false });

		mocks.findPasswordResetToken.mockResolvedValueOnce(null);
		expect(await validatePasswordResetToken("missing")).toEqual({
			valid: false,
		});

		mocks.findPasswordResetToken.mockResolvedValueOnce({
			id: "t-bad",
			value: "not-json",
			expiresAt: new Date(Date.now() + 60_000),
		});
		expect(await validatePasswordResetToken("bad-json")).toEqual({
			valid: false,
		});

		mocks.findPasswordResetToken.mockResolvedValueOnce({
			id: "t-susp",
			value: JSON.stringify({ userId: "u-susp", source: "admin_link" }),
			expiresAt: new Date(Date.now() + 60_000),
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-susp",
			status: "SUSPENDED",
		});
		expect(await validatePasswordResetToken("susp")).toEqual({ valid: false });

		// completePasswordReset expired deletes token
		mocks.findPasswordResetToken.mockResolvedValueOnce({
			id: "t-exp",
			value: "{}",
			expiresAt: new Date(Date.now() - 1000),
		});
		await expect(
			completePasswordReset({ token: "exp", newPassword: "StrongPassword!1" }),
		).rejects.toThrow("TOKEN_INVALID_OR_EXPIRED");
		expect(mocks.deletePasswordResetToken).toHaveBeenCalled();

		// completePasswordReset corrupt JSON
		mocks.findPasswordResetToken.mockResolvedValueOnce({
			id: "t-corrupt",
			value: "not-json",
			expiresAt: new Date(Date.now() + 60_000),
		});
		await expect(
			completePasswordReset({
				token: "corrupt",
				newPassword: "StrongPassword!1",
			}),
		).rejects.toThrow("TOKEN_INVALID_OR_EXPIRED");

		// completePasswordReset suspended user
		mocks.findPasswordResetToken.mockResolvedValueOnce({
			id: "t-susp2",
			value: JSON.stringify({ userId: "u-susp", source: "self_service" }),
			expiresAt: new Date(Date.now() + 60_000),
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-susp",
			status: "SUSPENDED",
		});
		await expect(
			completePasswordReset({
				token: "susp2",
				newPassword: "StrongPassword!1",
			}),
		).rejects.toThrow("TOKEN_INVALID_OR_EXPIRED");
	});
});
