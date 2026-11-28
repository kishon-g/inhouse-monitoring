import { createHash } from "node:crypto";
import {
	hashPassword,
	symmetricDecrypt,
	symmetricEncrypt,
} from "better-auth/crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const TEST_AUTH_SECRET = "test-better-auth-secret-key-for-backup-codes";

const mocks = vi.hoisted(() => ({
	requireAuth: vi.fn(),
	requirePermission: vi.fn(),
	hasRolePermission: vi.fn(),
	recordAuditLog: vi.fn(),
	sendEmailChangeOtpEmail: vi.fn(),
	sendEmailChangedNoticeEmail: vi.fn(),
	deleteEmailChangeVerification: vi.fn(),
	deleteOtherSessionsForUser: vi.fn(),
	deleteSessionByIdForUser: vi.fn(),
	deleteUserById: vi.fn(),
	disableUserTwoFactorKeepCurrentSession: vi.fn(),
	findCredentialAccountByUserId: vi.fn(),
	findEmailChangeVerification: vi.fn(),
	findTwoFactorByUserId: vi.fn(),
	findUserByEmail: vi.fn(),
	listPastSessionActivityForUser: vi.fn(),
	listUserSessions: vi.fn(),
	setUserStatusAndRevokeSessions: vi.fn(),
	updateTwoFactorBackupCodes: vi.fn(),
	updateUserEmail: vi.fn(),
	updateUserPasswordHash: vi.fn(),
	updateUserProfile: vi.fn(),
	updateVerificationValue: vi.fn(),
	upsertEmailChangeVerification: vi.fn(),
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: () => ({
		BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
	}),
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
		requireAuth: mocks.requireAuth,
		requirePermission: mocks.requirePermission,
	};
});

vi.mock("#/server/permissions/rbac", () => ({
	hasRolePermission: mocks.hasRolePermission,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

vi.mock("#/server/email/email.service", () => ({
	sendEmailChangeOtpEmail: mocks.sendEmailChangeOtpEmail,
	sendEmailChangedNoticeEmail: mocks.sendEmailChangedNoticeEmail,
}));

vi.mock("#/server/repositories/user.repository", () => ({
	deleteEmailChangeVerification: mocks.deleteEmailChangeVerification,
	deleteOtherSessionsForUser: mocks.deleteOtherSessionsForUser,
	deleteSessionByIdForUser: mocks.deleteSessionByIdForUser,
	deleteUserById: mocks.deleteUserById,
	disableUserTwoFactorKeepCurrentSession:
		mocks.disableUserTwoFactorKeepCurrentSession,
	findCredentialAccountByUserId: mocks.findCredentialAccountByUserId,
	findEmailChangeVerification: mocks.findEmailChangeVerification,
	findTwoFactorByUserId: mocks.findTwoFactorByUserId,
	findUserByEmail: mocks.findUserByEmail,
	listPastSessionActivityForUser: mocks.listPastSessionActivityForUser,
	listUserSessions: mocks.listUserSessions,
	setUserStatusAndRevokeSessions: mocks.setUserStatusAndRevokeSessions,
	updateTwoFactorBackupCodes: mocks.updateTwoFactorBackupCodes,
	updateUserEmail: mocks.updateUserEmail,
	updateUserPasswordHash: mocks.updateUserPasswordHash,
	updateUserProfile: mocks.updateUserProfile,
	updateVerificationValue: mocks.updateVerificationValue,
	upsertEmailChangeVerification: mocks.upsertEmailChangeVerification,
}));

import {
	changeOwnPassword,
	confirmOwnEmailChange,
	deactivateOwnAccount,
	deleteOwnAccount,
	disableOwnTwoFactor,
	getOwnActiveSessions,
	getOwnPastActivity,
	getOwnTwoFactorStatus,
	regenerateOwnBackupCodes,
	requestOwnEmailChange,
	revealOwnBackupCodes,
	revokeAllOtherOwnSessions,
	revokeOwnSession,
	updateOwnProfile,
	verifyOwnEmailChange,
	verifyOwnPassword,
} from "#/server/services/settings.service";

const VALID_PASSWORD = "CurrentPassword1!";
let validPasswordHash = "";

function makeSession(userOverrides: Record<string, unknown> = {}) {
	return {
		session: { id: "sess-current" },
		user: {
			id: "user-1",
			email: "user@example.com",
			name: "Nimal Perera",
			role: "USER",
			status: "ACTIVE",
			twoFactorEnabled: true,
			mustChangePassword: false,
			updatedAt: new Date("2026-11-20T00:00:00Z"),
			...userOverrides,
		},
	};
}

function sha256(val: string) {
	return createHash("sha256").update(val).digest("hex");
}

describe("settings.service (ADR-006)", () => {
	beforeAll(async () => {
		validPasswordHash = await hashPassword(VALID_PASSWORD);
	});

	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe("updateOwnProfile & avatar validation", () => {
		it("updates profile name, accepts safe image URLs/data URIs, and records audit log", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession());
			mocks.updateUserProfile.mockResolvedValueOnce({
				id: "user-1",
				name: "Kamal Silva",
			});

			const result = await updateOwnProfile({
				firstName: "  Kamal ",
				lastName: " Silva ",
				image: "data:image/png;base64,iVBORw0KGgo=",
			});

			expect(result).toEqual({ id: "user-1", name: "Kamal Silva" });
			expect(mocks.updateUserProfile).toHaveBeenCalledWith("user-1", {
				firstName: "Kamal",
				lastName: "Silva",
				name: "Kamal Silva",
				image: "data:image/png;base64,iVBORw0KGgo=",
			});
			expect(mocks.recordAuditLog).toHaveBeenCalledWith({
				actorId: "user-1",
				action: "user.profile.updated",
				resource: "user",
				resourceId: "user-1",
			});

			// Accepts https image URL and null/empty removal
			mocks.updateUserProfile.mockResolvedValueOnce({ id: "user-1" });
			await updateOwnProfile({
				firstName: " ",
				lastName: " ",
				image: "https://cdn.example.com/avatar.webp",
			});
			expect(mocks.updateUserProfile).toHaveBeenLastCalledWith("user-1", {
				firstName: "",
				lastName: "",
				name: "user@example.com",
				image: "https://cdn.example.com/avatar.webp",
			});

			mocks.updateUserProfile.mockResolvedValueOnce({ id: "user-1" });
			await updateOwnProfile({
				firstName: "Kamal",
				lastName: "Silva",
				image: "   ",
			});
			expect(mocks.updateUserProfile).toHaveBeenLastCalledWith("user-1", {
				firstName: "Kamal",
				lastName: "Silva",
				name: "Kamal Silva",
				image: null,
			});
		});

		it("blocks SVG avatars, disallowed protocols, invalid URLs, and oversized images", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession());

			await expect(
				updateOwnProfile({
					firstName: "A",
					lastName: "B",
					image: "data:image/svg+xml;base64,PHN2Zz4=",
				}),
			).rejects.toThrow("INVALID_AVATAR_TYPE");

			await expect(
				updateOwnProfile({
					firstName: "A",
					lastName: "B",
					image: "https://cdn.example.com/evil.SVG",
				}),
			).rejects.toThrow("INVALID_AVATAR_TYPE");

			await expect(
				updateOwnProfile({
					firstName: "A",
					lastName: "B",
					image: "javascript:alert(1)",
				}),
			).rejects.toThrow("INVALID_AVATAR_TYPE");

			await expect(
				updateOwnProfile({
					firstName: "A",
					lastName: "B",
					image: "not a url",
				}),
			).rejects.toThrow("INVALID_AVATAR_TYPE");

			await expect(
				updateOwnProfile({
					firstName: "A",
					lastName: "B",
					image: `data:image/jpeg;base64,${"A".repeat(2_800_001)}`,
				}),
			).rejects.toThrow("AVATAR_TOO_LARGE");
		});
	});

	describe("inbox-verified email change OTP flow", () => {
		it("verifyOwnEmailChange validates password, same-email, and uniqueness", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession());
			mocks.findCredentialAccountByUserId.mockResolvedValueOnce(null);
			await expect(
				verifyOwnEmailChange({
					newEmail: "next@example.com",
					currentPassword: VALID_PASSWORD,
				}),
			).rejects.toThrow("INVALID_PASSWORD");

			mocks.findCredentialAccountByUserId.mockResolvedValue({
				password: validPasswordHash,
			});
			await expect(
				verifyOwnEmailChange({
					newEmail: "next@example.com",
					currentPassword: "WrongPassword1!",
				}),
			).rejects.toThrow("INVALID_PASSWORD");

			await expect(
				verifyOwnEmailChange({
					newEmail: "USER@example.com",
					currentPassword: VALID_PASSWORD,
				}),
			).rejects.toThrow("SAME_EMAIL");

			mocks.findUserByEmail.mockResolvedValueOnce({ id: "other-user" });
			await expect(
				verifyOwnEmailChange({
					newEmail: "taken@example.com",
					currentPassword: VALID_PASSWORD,
				}),
			).rejects.toThrow("EMAIL_ALREADY_IN_USE");

			mocks.findUserByEmail.mockResolvedValueOnce(null);
			await expect(
				verifyOwnEmailChange({
					newEmail: "fresh@example.com",
					currentPassword: VALID_PASSWORD,
				}),
			).resolves.toEqual({ ok: true });
		});

		it("requestOwnEmailChange stores hashed OTP, sends email, audits, and rolls back on delivery error", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession());
			mocks.findCredentialAccountByUserId.mockResolvedValue({
				password: validPasswordHash,
			});
			mocks.findUserByEmail.mockResolvedValue(null);
			mocks.sendEmailChangeOtpEmail.mockResolvedValueOnce({
				messageId: "m-1",
				provider: "resend",
			});

			const result = await requestOwnEmailChange({
				newEmail: " New@Example.com ",
				currentPassword: VALID_PASSWORD,
			});

			expect(result).toEqual({ pendingEmail: "new@example.com" });
			expect(mocks.upsertEmailChangeVerification).toHaveBeenCalledTimes(1);
			expect(mocks.sendEmailChangeOtpEmail).toHaveBeenCalledWith(
				expect.objectContaining({
					toEmail: "new@example.com",
					expiresInMinutes: 10,
				}),
			);
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({
					action: "user.email.change_requested",
				}),
			);

			// Delivery failure cleans up verification record
			mocks.sendEmailChangeOtpEmail.mockRejectedValueOnce(
				new Error("Resend down"),
			);
			await expect(
				requestOwnEmailChange({
					newEmail: "new2@example.com",
					currentPassword: VALID_PASSWORD,
				}),
			).rejects.toThrow("EMAIL_DELIVERY_FAILED");
			expect(mocks.deleteEmailChangeVerification).toHaveBeenCalledWith(
				"user-1",
			);
		});

		it("confirmOwnEmailChange handles expired, corrupt, invalid, max-attempts, duplicate, and valid OTPs", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession());

			// Missing record
			mocks.findEmailChangeVerification.mockResolvedValueOnce(null);
			await expect(confirmOwnEmailChange({ otp: "123456" })).rejects.toThrow(
				"OTP_EXPIRED",
			);

			// Expired record
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-1",
				expiresAt: new Date(Date.now() - 1000),
				value: "{}",
			});
			await expect(confirmOwnEmailChange({ otp: "123456" })).rejects.toThrow(
				"OTP_EXPIRED",
			);

			// Corrupt JSON
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-2",
				expiresAt: new Date(Date.now() + 60_000),
				value: "not-json",
			});
			await expect(confirmOwnEmailChange({ otp: "123456" })).rejects.toThrow(
				"OTP_EXPIRED",
			);

			// Already at max attempts
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-3",
				expiresAt: new Date(Date.now() + 60_000),
				value: JSON.stringify({
					pendingEmail: "new@example.com",
					otpHash: sha256("654321"),
					attempts: 5,
				}),
			});
			await expect(confirmOwnEmailChange({ otp: "654321" })).rejects.toThrow(
				"TOO_MANY_ATTEMPTS",
			);

			// Wrong OTP increments attempts
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-4",
				expiresAt: new Date(Date.now() + 60_000),
				value: JSON.stringify({
					pendingEmail: "new@example.com",
					otpHash: sha256("654321"),
					attempts: 1,
				}),
			});
			await expect(confirmOwnEmailChange({ otp: "000000" })).rejects.toThrow(
				"INVALID_OTP",
			);
			expect(mocks.updateVerificationValue).toHaveBeenCalledWith(
				"v-4",
				expect.stringContaining('"attempts":2'),
			);

			// Wrong OTP hitting max attempts deletes record
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-5",
				expiresAt: new Date(Date.now() + 60_000),
				value: JSON.stringify({
					pendingEmail: "new@example.com",
					otpHash: sha256("654321"),
					attempts: 4,
				}),
			});
			await expect(confirmOwnEmailChange({ otp: "000000" })).rejects.toThrow(
				"TOO_MANY_ATTEMPTS",
			);

			// Valid OTP but email claimed by another user
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-6",
				expiresAt: new Date(Date.now() + 60_000),
				value: JSON.stringify({
					pendingEmail: "taken@example.com",
					otpHash: sha256("654321"),
					attempts: 0,
				}),
			});
			mocks.findUserByEmail.mockResolvedValueOnce({ id: "other-user" });
			await expect(confirmOwnEmailChange({ otp: "654321" })).rejects.toThrow(
				"EMAIL_ALREADY_IN_USE",
			);

			// Valid OTP succeeds even if notice email throws
			mocks.findEmailChangeVerification.mockResolvedValueOnce({
				id: "v-7",
				expiresAt: new Date(Date.now() + 60_000),
				value: JSON.stringify({
					pendingEmail: "new@example.com",
					otpHash: sha256("654321"),
					attempts: 0,
				}),
			});
			mocks.findUserByEmail.mockResolvedValueOnce(null);
			mocks.updateUserEmail.mockResolvedValueOnce({
				id: "user-1",
				email: "new@example.com",
			});
			mocks.sendEmailChangedNoticeEmail.mockRejectedValueOnce(
				new Error("Notice failed"),
			);

			const updated = await confirmOwnEmailChange({ otp: " 654321 " });
			expect(updated).toEqual({ id: "user-1", email: "new@example.com" });
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({ action: "user.email.updated" }),
			);
		});
	});

	describe("changeOwnPassword, sessions, 2FA, and past activity", () => {
		it("enforces password change permission unless mustChangePassword is true, and revokes other sessions", async () => {
			mocks.requireAuth.mockResolvedValueOnce(
				makeSession({ mustChangePassword: false }),
			);
			mocks.hasRolePermission.mockResolvedValueOnce(false);
			await expect(
				changeOwnPassword({
					currentPassword: VALID_PASSWORD,
					newPassword: "NewStrongPassword1!",
				}),
			).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_PERMISSION" });

			mocks.requireAuth.mockResolvedValueOnce(
				makeSession({ mustChangePassword: true }),
			);
			mocks.findCredentialAccountByUserId.mockResolvedValueOnce({
				password: validPasswordHash,
			});

			await expect(
				changeOwnPassword({
					currentPassword: VALID_PASSWORD,
					newPassword: "NewStrongPassword1!",
				}),
			).resolves.toEqual({ success: true });

			expect(mocks.updateUserPasswordHash).toHaveBeenCalledWith(
				"user-1",
				expect.any(String),
			);
			expect(mocks.deleteOtherSessionsForUser).toHaveBeenCalledWith(
				"user-1",
				"sess-current",
			);
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({ action: "user.password.changed" }),
			);
		});

		it("lists active sessions, revokes one or all other sessions, and lists past activity", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession());
			mocks.listUserSessions.mockResolvedValueOnce([
				{
					id: "sess-current",
					ipAddress: "127.0.0.1",
					userAgent: "Chrome",
					createdAt: new Date("2026-11-25T10:00:00Z"),
					expiresAt: new Date("2026-12-01T10:00:00Z"),
				},
				{
					id: "sess-other",
					ipAddress: "10.0.0.2",
					userAgent: "Safari",
					createdAt: new Date("2026-11-24T10:00:00Z"),
					expiresAt: new Date("2026-11-30T10:00:00Z"),
				},
			]);

			const sessions = await getOwnActiveSessions();
			expect(sessions[0]?.isCurrent).toBe(true);
			expect(sessions[1]?.isCurrent).toBe(false);

			await expect(revokeOwnSession("sess-other")).resolves.toEqual({
				success: true,
			});
			expect(mocks.deleteSessionByIdForUser).toHaveBeenCalledWith(
				"user-1",
				"sess-other",
			);

			await expect(revokeAllOtherOwnSessions()).resolves.toEqual({
				success: true,
			});
			expect(mocks.deleteOtherSessionsForUser).toHaveBeenCalledWith(
				"user-1",
				"sess-current",
			);

			mocks.listPastSessionActivityForUser.mockResolvedValueOnce([
				{
					id: "act-1",
					ipAddress: "10.0.0.2",
					userAgent: "Safari",
					loggedInAt: new Date("2026-11-20T08:00:00Z"),
					loggedOutAt: new Date("2026-11-20T09:00:00Z"),
				},
				{
					id: "act-2",
					ipAddress: null,
					userAgent: null,
					loggedInAt: new Date("2026-11-21T08:00:00Z"),
					loggedOutAt: null,
				},
			]);
			const activity = await getOwnPastActivity();
			expect(activity[0]?.loggedOutAt).toBe("2026-11-20T09:00:00.000Z");
			expect(activity[1]?.loggedOutAt).toBeNull();
		});

		it("returns 2FA status with available backup code count and supports disabling 2FA while keeping current session", async () => {
			mocks.requireAuth.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);
			expect(await getOwnTwoFactorStatus()).toEqual({
				enabled: false,
				enabledAt: null,
				backupCodesCount: 0,
			});

			const encryptedBackupCodes = await symmetricEncrypt({
				key: TEST_AUTH_SECRET,
				data: JSON.stringify(["abcde-12345", "fghij-67890"]),
			});

			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findTwoFactorByUserId.mockResolvedValueOnce({
				id: "tf-1",
				createdAt: new Date("2026-11-01T00:00:00Z"),
				backupCodes: encryptedBackupCodes,
			});
			expect(await getOwnTwoFactorStatus()).toEqual({
				enabled: true,
				enabledAt: "2026-11-01T00:00:00.000Z",
				backupCodesCount: 2,
			});

			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findTwoFactorByUserId.mockResolvedValueOnce(null);
			expect(await getOwnTwoFactorStatus()).toEqual({
				enabled: true,
				enabledAt: "2026-11-20T00:00:00.000Z",
				backupCodesCount: 0,
			});

			mocks.requirePermission.mockResolvedValueOnce(makeSession());
			await expect(disableOwnTwoFactor()).resolves.toEqual({ success: true });
			expect(mocks.disableUserTwoFactorKeepCurrentSession).toHaveBeenCalledWith(
				"user-1",
				"sess-current",
			);
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({ action: "user.two_factor.disabled" }),
			);
		});

		it("reveals backup codes only after verifying current password and records an audit log", async () => {
			mocks.requireAuth.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);
			await expect(
				revealOwnBackupCodes({ currentPassword: VALID_PASSWORD }),
			).rejects.toThrow("TWO_FACTOR_NOT_ENABLED");

			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findCredentialAccountByUserId.mockResolvedValueOnce({
				password: validPasswordHash,
			});
			await expect(
				revealOwnBackupCodes({ currentPassword: "WrongPassword1!" }),
			).rejects.toThrow("INVALID_PASSWORD");

			const encryptedBackupCodes = await symmetricEncrypt({
				key: TEST_AUTH_SECRET,
				data: JSON.stringify(["abcde-12345", "fghij-67890"]),
			});
			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findCredentialAccountByUserId.mockResolvedValueOnce({
				password: validPasswordHash,
			});
			mocks.findTwoFactorByUserId.mockResolvedValueOnce({
				id: "tf-1",
				createdAt: new Date("2026-11-01T00:00:00Z"),
				backupCodes: encryptedBackupCodes,
			});

			await expect(
				revealOwnBackupCodes({ currentPassword: VALID_PASSWORD }),
			).resolves.toEqual({
				backupCodes: ["abcde-12345", "fghij-67890"],
			});
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({
					action: "user.two_factor.backup_codes_viewed",
				}),
			);
		});

		it("regenerates 8 encrypted backup codes and records an audit log", async () => {
			mocks.requireAuth.mockResolvedValueOnce(
				makeSession({ twoFactorEnabled: false }),
			);
			await expect(regenerateOwnBackupCodes()).rejects.toThrow(
				"TWO_FACTOR_NOT_ENABLED",
			);

			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findTwoFactorByUserId.mockResolvedValueOnce(null);
			await expect(regenerateOwnBackupCodes()).rejects.toThrow(
				"TWO_FACTOR_NOT_ENABLED",
			);

			const existingEncrypted = await symmetricEncrypt({
				key: TEST_AUTH_SECRET,
				data: JSON.stringify(["abcde-12345"]),
			});
			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findTwoFactorByUserId.mockResolvedValueOnce({
				id: "tf-1",
				createdAt: new Date("2026-11-01T00:00:00Z"),
				backupCodes: existingEncrypted,
			});
			await expect(regenerateOwnBackupCodes()).rejects.toThrow(
				"BACKUP_CODES_STILL_AVAILABLE",
			);

			mocks.requireAuth.mockResolvedValueOnce(makeSession());
			mocks.findTwoFactorByUserId.mockResolvedValueOnce({
				id: "tf-1",
				createdAt: new Date("2026-11-01T00:00:00Z"),
				backupCodes: "",
			});

			const result = await regenerateOwnBackupCodes();
			expect(result.backupCodes).toHaveLength(8);
			for (const code of result.backupCodes) {
				expect(code).toMatch(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/);
			}

			expect(mocks.updateTwoFactorBackupCodes).toHaveBeenCalledTimes(1);
			const [recordId, encrypted] = mocks.updateTwoFactorBackupCodes.mock
				.calls[0] as [string, string];
			expect(recordId).toBe("tf-1");
			const decrypted = await symmetricDecrypt({
				key: TEST_AUTH_SECRET,
				data: encrypted,
			});
			expect(JSON.parse(decrypted)).toEqual(result.backupCodes);
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({
					action: "user.two_factor.backup_codes_regenerated",
				}),
			);
		});
	});

	describe("Danger Zone & SUPER_ADMIN governance rule", () => {
		it("blocks SUPER_ADMIN from verifyOwnPassword, deactivateOwnAccount, and deleteOwnAccount with 403", async () => {
			const saSession = makeSession({ role: "SUPER_ADMIN" });
			mocks.requireAuth.mockResolvedValue(saSession);
			mocks.requirePermission.mockResolvedValue(saSession);
			mocks.findCredentialAccountByUserId.mockResolvedValue({
				password: validPasswordHash,
			});

			await expect(
				verifyOwnPassword({ currentPassword: VALID_PASSWORD }),
			).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });

			await expect(
				deactivateOwnAccount({
					currentPassword: VALID_PASSWORD,
					confirmEmail: "user@example.com",
				}),
			).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });

			await expect(
				deleteOwnAccount({
					currentPassword: VALID_PASSWORD,
					confirmEmail: "user@example.com",
				}),
			).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });
		});

		it("verifyOwnPassword enforces danger-zone permissions for non-SUPER_ADMIN", async () => {
			mocks.requireAuth.mockResolvedValue(makeSession({ role: "ADMIN" }));
			mocks.findCredentialAccountByUserId.mockResolvedValue({
				password: validPasswordHash,
			});

			mocks.hasRolePermission
				.mockResolvedValueOnce(false)
				.mockResolvedValueOnce(false);
			await expect(
				verifyOwnPassword({ currentPassword: VALID_PASSWORD }),
			).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_PERMISSION" });

			mocks.hasRolePermission
				.mockResolvedValueOnce(true)
				.mockResolvedValueOnce(false);
			await expect(
				verifyOwnPassword({ currentPassword: VALID_PASSWORD }),
			).resolves.toEqual({ ok: true });
		});

		it("allows ADMIN/USER to self-deactivate and self-delete with email confirmation and audit logs", async () => {
			mocks.requirePermission.mockResolvedValue(makeSession({ role: "USER" }));
			mocks.findCredentialAccountByUserId.mockResolvedValue({
				password: validPasswordHash,
			});

			await expect(
				deactivateOwnAccount({
					currentPassword: VALID_PASSWORD,
					confirmEmail: "wrong@example.com",
				}),
			).rejects.toThrow("CONFIRMATION_MISMATCH");

			await expect(
				deactivateOwnAccount({
					currentPassword: VALID_PASSWORD,
					confirmEmail: "USER@example.com",
				}),
			).resolves.toEqual({ success: true });
			expect(mocks.setUserStatusAndRevokeSessions).toHaveBeenCalledWith(
				"user-1",
				"SUSPENDED",
			);
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({ action: "user.account.self_deactivated" }),
			);

			await expect(
				deleteOwnAccount({
					currentPassword: VALID_PASSWORD,
					confirmEmail: "wrong@example.com",
				}),
			).rejects.toThrow("CONFIRMATION_MISMATCH");

			await expect(
				deleteOwnAccount({
					currentPassword: VALID_PASSWORD,
					confirmEmail: "user@example.com",
				}),
			).resolves.toEqual({ success: true });
			expect(mocks.deleteUserById).toHaveBeenCalledWith("user-1");
			expect(mocks.recordAuditLog).toHaveBeenCalledWith(
				expect.objectContaining({ action: "user.account.self_deleted" }),
			);
		});
	});
});
