import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	requirePermission: vi.fn(),
	findUserById: vi.fn(),
	findUserByEmail: vi.fn(),
	countActiveSuperAdmins: vi.fn(),
	createUserWithCredential: vi.fn(),
	deleteUserById: vi.fn(),
	listUsersByRoles: vi.fn(),
	resetUserTwoFactorAndRevokeSessions: vi.fn(),
	setUserStatusAndRevokeSessions: vi.fn(),
	setUserTempPassword: vi.fn(),
	updateManagedUserById: vi.fn(),
	createPasswordResetToken: vi.fn(),
	sendAdminPasswordResetLinkEmail: vi.fn(),
	sendUserInviteEmail: vi.fn(),
	recordAuditLog: vi.fn(),
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: () => ({
		BETTER_AUTH_URL: "https://registry.example.com",
		BETTER_AUTH_SECRET: "test-secret-key-at-least-32-characters-long",
	}),
	getPublicAppUrl: () => "https://registry.example.com",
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
		requirePermission: mocks.requirePermission,
	};
});

vi.mock("#/server/repositories/user.repository", () => ({
	countActiveSuperAdmins: mocks.countActiveSuperAdmins,
	createPasswordResetToken: mocks.createPasswordResetToken,
	findUserById: mocks.findUserById,
	findUserByEmail: mocks.findUserByEmail,
	createUserWithCredential: mocks.createUserWithCredential,
	deleteUserById: mocks.deleteUserById,
	listUsersByRoles: mocks.listUsersByRoles,
	resetUserTwoFactorAndRevokeSessions:
		mocks.resetUserTwoFactorAndRevokeSessions,
	setUserStatusAndRevokeSessions: mocks.setUserStatusAndRevokeSessions,
	setUserTempPassword: mocks.setUserTempPassword,
	updateManagedUserById: mocks.updateManagedUserById,
}));

vi.mock("#/server/email/email.service", () => ({
	sendAdminPasswordResetLinkEmail: mocks.sendAdminPasswordResetLinkEmail,
	sendUserInviteEmail: mocks.sendUserInviteEmail,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

import { encryptTemporaryPassword } from "#/server/crypto/temp-password-cipher";
import {
	createManagedUser,
	deleteManagedUser,
	getInactiveUserCredentials,
	listManageableUsers,
	resetManagedUserTwoFactor,
	sendManagedUserPasswordResetLink,
	updateManagedUser,
	updateManagedUserStatus,
} from "#/server/services/user-management.service";

describe("sendManagedUserPasswordResetLink", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("rejects ADMIN targeting ADMIN, SUPER_ADMIN, or self", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "admin-1", role: "ADMIN" },
		});

		mocks.findUserById.mockResolvedValueOnce({
			id: "admin-2",
			role: "ADMIN",
			status: "ACTIVE",
		});
		await expect(
			sendManagedUserPasswordResetLink("admin-2"),
		).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });

		mocks.findUserById.mockResolvedValueOnce({
			id: "admin-1",
			role: "ADMIN",
			status: "ACTIVE",
		});
		await expect(
			sendManagedUserPasswordResetLink("admin-1"),
		).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });
	});

	it("rejects targeting a SUSPENDED user", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN" },
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-susp",
			role: "USER",
			status: "SUSPENDED",
		});

		await expect(sendManagedUserPasswordResetLink("u-susp")).rejects.toThrow(
			"USER_SUSPENDED",
		);
		expect(mocks.createPasswordResetToken).not.toHaveBeenCalled();
	});

	it("creates a 24-hour hashed token, emails the reset link, and writes audit log", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "admin-1", role: "ADMIN" },
		});
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			role: "USER",
			status: "ACTIVE",
			email: "officer@example.com",
			name: "Field Officer",
		});

		const result = await sendManagedUserPasswordResetLink("u-1");
		expect(result).toEqual({ success: true });
		expect(mocks.requirePermission).toHaveBeenCalledWith(
			"users.password.reset",
		);
		expect(mocks.createPasswordResetToken).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "u-1",
			}),
		);
		expect(mocks.sendAdminPasswordResetLinkEmail).toHaveBeenCalledWith(
			expect.objectContaining({
				toEmail: "officer@example.com",
				expiresInHours: 24,
				resetUrl: expect.stringMatching(
					/^https:\/\/registry\.example\.com\/reset-password\?token=/,
				),
			}),
		);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "admin-1",
				action: "user.password.reset_link_sent",
				resourceId: "u-1",
			}),
		);
	});
});

describe("updateManagedUser", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("allows SUPER_ADMIN to promote USER to ADMIN, revoking sessions and writing audit log", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", email: "sa@example.com", role: "SUPER_ADMIN" },
		});
		mocks.findUserById.mockResolvedValue({
			id: "u-1",
			firstName: "Nimal",
			lastName: "Perera",
			name: "Nimal Perera",
			email: "nimal@example.com",
			role: "USER",
			status: "ACTIVE",
		});

		const result = await updateManagedUser({
			targetUserId: "u-1",
			firstName: "Nimal",
			lastName: "Silva",
			email: "nimal@example.com",
			role: "ADMIN",
		});

		expect(result).toEqual({
			id: "u-1",
			email: "nimal@example.com",
			role: "ADMIN",
			sessionsRevoked: true,
		});
		expect(mocks.requirePermission).toHaveBeenCalledWith("users.edit");
		expect(mocks.updateManagedUserById).toHaveBeenCalledWith(
			"u-1",
			{
				firstName: "Nimal",
				lastName: "Silva",
				name: "Nimal Silva",
				email: "nimal@example.com",
				role: "ADMIN",
			},
			true,
		);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "sa-1",
				action: "user.updated",
				resource: "user",
				resourceId: "u-1",
				metadata: expect.objectContaining({
					previousRole: "USER",
					newRole: "ADMIN",
					roleChanged: true,
					nameChanged: true,
					emailChanged: false,
					sessionsRevoked: true,
				}),
			}),
		);
	});

	it("allows ADMIN to update a USER name without revoking sessions", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "admin-1", email: "admin@example.com", role: "ADMIN" },
		});
		mocks.findUserById.mockResolvedValue({
			id: "u-1",
			firstName: "Old",
			lastName: "Name",
			name: "Old Name",
			email: "user@example.com",
			role: "USER",
			status: "ACTIVE",
		});

		const result = await updateManagedUser({
			targetUserId: "u-1",
			firstName: "New",
			lastName: "Name",
			email: "user@example.com",
			role: "USER",
		});

		expect(result.sessionsRevoked).toBe(false);
		expect(mocks.updateManagedUserById).toHaveBeenCalledWith(
			"u-1",
			expect.objectContaining({ name: "New Name", role: "USER" }),
			false,
		);
	});

	it("blocks ADMIN from promoting a USER to ADMIN or editing an ADMIN or self", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "admin-1", email: "admin@example.com", role: "ADMIN" },
		});

		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			email: "u@example.com",
			role: "USER",
			status: "ACTIVE",
		});
		await expect(
			updateManagedUser({
				targetUserId: "u-1",
				firstName: "Field",
				lastName: "Officer",
				email: "u@example.com",
				role: "ADMIN",
			}),
		).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });

		mocks.findUserById.mockResolvedValueOnce({
			id: "admin-1",
			email: "admin@example.com",
			role: "ADMIN",
			status: "ACTIVE",
		});
		await expect(
			updateManagedUser({
				targetUserId: "admin-1",
				firstName: "Admin",
				lastName: "One",
				email: "admin@example.com",
				role: "USER",
			}),
		).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });
	});

	it("blocks demoting the last active SUPER_ADMIN and rejects duplicate email", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", email: "sa1@example.com", role: "SUPER_ADMIN" },
		});

		mocks.findUserById.mockResolvedValueOnce({
			id: "sa-2",
			firstName: "Super",
			lastName: "Two",
			email: "sa2@example.com",
			role: "SUPER_ADMIN",
			status: "ACTIVE",
		});
		mocks.countActiveSuperAdmins.mockResolvedValueOnce(1);

		await expect(
			updateManagedUser({
				targetUserId: "sa-2",
				firstName: "Super",
				lastName: "Two",
				email: "sa2@example.com",
				role: "ADMIN",
			}),
		).rejects.toThrow("LAST_SUPER_ADMIN");

		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			firstName: "Field",
			lastName: "Officer",
			email: "old@example.com",
			role: "USER",
			status: "ACTIVE",
		});
		mocks.findUserByEmail.mockResolvedValueOnce({
			id: "u-other",
			email: "taken@example.com",
		});

		await expect(
			updateManagedUser({
				targetUserId: "u-1",
				firstName: "Field",
				lastName: "Officer",
				email: "taken@example.com",
				role: "USER",
			}),
		).rejects.toThrow("EMAIL_ALREADY_IN_USE");
	});
});

describe("ADR-006 user lifecycle operations", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("listManageableUsers filters by visible roles and serializes createdAt", async () => {
		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "admin-1", role: "ADMIN" },
		});
		mocks.listUsersByRoles.mockResolvedValueOnce([
			{
				id: "u-1",
				role: "USER",
				createdAt: new Date("2026-11-26T00:00:00Z"),
			},
		]);

		const rows = await listManageableUsers();
		expect(mocks.listUsersByRoles).toHaveBeenCalledWith(["USER"]);
		expect(rows[0]?.createdAt).toBe("2026-11-26T00:00:00.000Z");
	});

	it("createManagedUser enforces role hierarchy, uniqueness, generates temp password, sends invite email, and writes audit log", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "admin-1", role: "ADMIN" },
		});

		await expect(
			createManagedUser({
				firstName: "Boss",
				lastName: "Admin",
				email: "boss@example.com",
				role: "ADMIN",
			}),
		).rejects.toMatchObject({ status: 403, message: "FORBIDDEN_ROLE" });

		mocks.findUserByEmail.mockResolvedValueOnce({ id: "existing" });
		await expect(
			createManagedUser({
				firstName: "Dup",
				lastName: "User",
				email: "dup@example.com",
				role: "USER",
			}),
		).rejects.toThrow("EMAIL_ALREADY_IN_USE");

		mocks.findUserByEmail.mockResolvedValueOnce(null);
		mocks.sendUserInviteEmail.mockResolvedValueOnce({
			messageId: "invite-1",
			provider: "resend",
		});
		const created = await createManagedUser({
			firstName: "  Nimal ",
			lastName: " Perera ",
			email: " Nimal@Example.com ",
			role: "USER",
		});

		expect(created).toMatchObject({
			email: "nimal@example.com",
			role: "USER",
			emailSent: true,
		});
		expect(mocks.createUserWithCredential).toHaveBeenCalledWith(
			expect.objectContaining({
				email: "nimal@example.com",
				mustChangePassword: true,
				encryptedTempPassword: expect.stringMatching(/^[^:]+:[^:]+:[^:]+$/),
			}),
		);
		expect(mocks.sendUserInviteEmail).toHaveBeenCalledWith(
			expect.objectContaining({
				toEmail: "nimal@example.com",
				toName: "Nimal Perera",
				loginUrl: "https://registry.example.com/login",
				expiresInHours: 24,
				temporaryPassword: expect.stringMatching(/^.{16}$/),
			}),
		);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "user.created",
				metadata: { targetRole: "USER", inviteEmailSent: true },
			}),
		);

		mocks.findUserByEmail.mockResolvedValueOnce(null);
		mocks.sendUserInviteEmail.mockRejectedValueOnce(new Error("SMTP down"));
		const createdWithoutEmail = await createManagedUser({
			firstName: "Kamal",
			lastName: "Silva",
			email: "kamal@example.com",
			role: "USER",
		});

		expect(createdWithoutEmail).toMatchObject({
			email: "kamal@example.com",
			role: "USER",
			emailSent: false,
		});
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "user.created",
				metadata: { targetRole: "USER", inviteEmailSent: false },
			}),
		);
	});

	it("updateManagedUserStatus, resetManagedUserTwoFactor, and deleteManagedUser enforce guards and audit", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN" },
		});

		mocks.findUserById.mockResolvedValueOnce(null);
		await expect(
			updateManagedUserStatus({ targetUserId: "missing", status: "SUSPENDED" }),
		).rejects.toThrow("USER_NOT_FOUND");

		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			role: "USER",
		});
		await expect(
			updateManagedUserStatus({ targetUserId: "u-1", status: "SUSPENDED" }),
		).resolves.toEqual({ success: true });
		expect(mocks.setUserStatusAndRevokeSessions).toHaveBeenCalledWith(
			"u-1",
			"SUSPENDED",
		);
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({ action: "user.suspended" }),
		);

		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			role: "USER",
		});
		await expect(
			updateManagedUserStatus({ targetUserId: "u-1", status: "ACTIVE" }),
		).resolves.toEqual({ success: true });
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({ action: "user.reactivated" }),
		);

		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			role: "ADMIN",
		});
		await expect(resetManagedUserTwoFactor("u-1")).resolves.toEqual({
			success: true,
		});
		expect(mocks.resetUserTwoFactorAndRevokeSessions).toHaveBeenCalledWith(
			"u-1",
		);

		mocks.findUserById.mockResolvedValueOnce({
			id: "u-1",
			role: "ADMIN",
		});
		await expect(deleteManagedUser("u-1")).resolves.toEqual({ success: true });
		expect(mocks.deleteUserById).toHaveBeenCalledWith("u-1");
	});

	it("getInactiveUserCredentials decrypts stored temp password, regenerates if missing/corrupt, and blocks active users", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN" },
		});

		// Active user blocked
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-active",
			role: "USER",
			status: "ACTIVE",
			mustChangePassword: false,
		});
		await expect(getInactiveUserCredentials("u-active")).rejects.toMatchObject({
			status: 403,
			message: "USER_ALREADY_ACTIVE",
		});

		// Decrypts existing encryptedTempPassword
		const encrypted = encryptTemporaryPassword("StoredTemp1!");
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-inactive",
			email: "inactive@example.com",
			role: "USER",
			status: "ACTIVE",
			mustChangePassword: true,
			encryptedTempPassword: encrypted,
		});
		await expect(getInactiveUserCredentials("u-inactive")).resolves.toEqual({
			email: "inactive@example.com",
			temporaryPassword: "StoredTemp1!",
		});
		expect(mocks.setUserTempPassword).not.toHaveBeenCalled();

		// Regenerates when encryptedTempPassword is corrupt
		mocks.findUserById.mockResolvedValueOnce({
			id: "u-corrupt",
			email: "corrupt@example.com",
			role: "USER",
			status: "ACTIVE",
			mustChangePassword: true,
			encryptedTempPassword: "corrupt-ciphertext",
		});
		const regenerated = await getInactiveUserCredentials("u-corrupt");
		expect(regenerated.email).toBe("corrupt@example.com");
		expect(regenerated.temporaryPassword).toHaveLength(16);
		expect(mocks.setUserTempPassword).toHaveBeenCalledTimes(1);
	});
});
