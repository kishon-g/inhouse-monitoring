import { generateRandomString, hashPassword } from "better-auth/crypto";
import type { UserRole, UserStatus } from "#/db/schema";
import { getPublicAppUrl } from "#/lib/env";
import { recordAuditLog } from "#/server/audit/audit.service";
import { AuthError, requirePermission } from "#/server/auth/guards";
import {
	decryptTemporaryPassword,
	encryptTemporaryPassword,
	generateCompliantTemporaryPassword,
} from "#/server/crypto/temp-password-cipher";
import {
	sendAdminPasswordResetLinkEmail,
	sendUserInviteEmail,
} from "#/server/email/email.service";
import {
	canAssignRole,
	canCreateRole,
	canManageUser,
	getVisibleUserRoles,
} from "#/server/permissions/roles";
import {
	countActiveSuperAdmins,
	createPasswordResetToken,
	createUserWithCredential,
	deleteUserById,
	findUserByEmail,
	findUserById,
	listUsersByRoles,
	resetUserTwoFactorAndRevokeSessions,
	setUserStatusAndRevokeSessions,
	setUserTempPassword,
	updateManagedUserById,
} from "#/server/repositories/user.repository";
import {
	generateSecureToken,
	hashSecret,
	PASSWORD_RESET_ADMIN_LINK_TTL_HOURS,
} from "#/server/services/password-recovery.service";

export async function listManageableUsers() {
	const session = await requirePermission("users.list.view");
	const visibleRoles = getVisibleUserRoles(session.user.role);
	const rows = await listUsersByRoles(visibleRoles);

	return rows.map((row) => ({
		...row,
		createdAt: row.createdAt.toISOString(),
	}));
}

const USER_INVITE_EXPIRES_IN_HOURS = 24;

export async function createManagedUser(input: {
	firstName: string;
	lastName: string;
	email: string;
	role: UserRole;
}) {
	const session = await requirePermission("users.create");

	if (!canCreateRole(session.user.role, input.role)) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	const normalizedEmail = input.email.trim().toLowerCase();
	const existing = await findUserByEmail(normalizedEmail);
	if (existing) {
		throw new Error("EMAIL_ALREADY_IN_USE");
	}

	const firstName = input.firstName.trim();
	const lastName = input.lastName.trim();
	const name = `${firstName} ${lastName}`.trim() || normalizedEmail;
	const userId = generateRandomString(32);
	const accountRowId = generateRandomString(32);
	const temporaryPassword = generateCompliantTemporaryPassword();
	const passwordHash = await hashPassword(temporaryPassword);
	const encryptedTempPassword = encryptTemporaryPassword(temporaryPassword);

	await createUserWithCredential({
		userId,
		accountRowId,
		firstName,
		lastName,
		name,
		email: normalizedEmail,
		role: input.role,
		passwordHash,
		mustChangePassword: true,
		encryptedTempPassword,
	});

	const baseUrl = getPublicAppUrl();
	const loginUrl = `${baseUrl}/login`;
	let emailSent = true;
	try {
		await sendUserInviteEmail({
			toEmail: normalizedEmail,
			toName: name,
			temporaryPassword,
			loginUrl,
			expiresInHours: USER_INVITE_EXPIRES_IN_HOURS,
		});
	} catch {
		emailSent = false;
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.created",
		resource: "user",
		resourceId: userId,
		metadata: { targetRole: input.role, inviteEmailSent: emailSent },
	});

	return { id: userId, email: normalizedEmail, role: input.role, emailSent };
}

export async function updateManagedUser(input: {
	targetUserId: string;
	firstName: string;
	lastName: string;
	email: string;
	role: UserRole;
}) {
	const session = await requirePermission("users.edit");
	const target = await findUserById(input.targetUserId);

	if (!target) {
		throw new Error("USER_NOT_FOUND");
	}

	if (
		target.id === session.user.id ||
		!canManageUser(session.user.role, target.role) ||
		!canAssignRole(session.user.role, input.role)
	) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	const roleChanged = target.role !== input.role;
	if (
		roleChanged &&
		target.role === "SUPER_ADMIN" &&
		target.status === "ACTIVE"
	) {
		const activeSuperAdmins = await countActiveSuperAdmins();
		if (activeSuperAdmins <= 1) {
			throw new Error("LAST_SUPER_ADMIN");
		}
	}

	const normalizedEmail = input.email.trim().toLowerCase();
	const emailChanged = target.email.toLowerCase() !== normalizedEmail;
	if (emailChanged) {
		const existing = await findUserByEmail(normalizedEmail);
		if (existing && existing.id !== target.id) {
			throw new Error("EMAIL_ALREADY_IN_USE");
		}
	}

	const firstName = input.firstName.trim();
	const lastName = input.lastName.trim();
	const name = `${firstName} ${lastName}`.trim() || normalizedEmail;
	const nameChanged =
		target.firstName !== firstName || target.lastName !== lastName;
	const revokeSessions = roleChanged || emailChanged;

	await updateManagedUserById(
		target.id,
		{
			firstName,
			lastName,
			name,
			email: normalizedEmail,
			role: input.role,
		},
		revokeSessions,
	);

	await recordAuditLog({
		actorId: session.user.id,
		actorEmail: session.user.email,
		actorRole: session.user.role,
		action: "user.updated",
		resource: "user",
		resourceId: target.id,
		metadata: {
			previousRole: target.role,
			newRole: input.role,
			roleChanged,
			nameChanged,
			emailChanged,
			sessionsRevoked: revokeSessions,
		},
	});

	return {
		id: target.id,
		email: normalizedEmail,
		role: input.role,
		sessionsRevoked: revokeSessions,
	};
}

export async function updateManagedUserStatus(input: {
	targetUserId: string;
	status: UserStatus;
}) {
	const session = await requirePermission("users.status.manage");
	const target = await findUserById(input.targetUserId);

	if (!target) {
		throw new Error("USER_NOT_FOUND");
	}

	if (
		target.id === session.user.id ||
		!canManageUser(session.user.role, target.role)
	) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	await setUserStatusAndRevokeSessions(target.id, input.status);

	await recordAuditLog({
		actorId: session.user.id,
		action:
			input.status === "SUSPENDED" ? "user.suspended" : "user.reactivated",
		resource: "user",
		resourceId: target.id,
		metadata: { targetRole: target.role },
	});

	return { success: true };
}

export async function resetManagedUserTwoFactor(targetUserId: string) {
	const session = await requirePermission("users.two_factor.reset");
	const target = await findUserById(targetUserId);

	if (!target) {
		throw new Error("USER_NOT_FOUND");
	}

	if (
		target.id === session.user.id ||
		!canManageUser(session.user.role, target.role)
	) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	await resetUserTwoFactorAndRevokeSessions(target.id);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.two_factor.reset",
		resource: "user",
		resourceId: target.id,
		metadata: { targetRole: target.role },
	});

	return { success: true };
}

export async function deleteManagedUser(targetUserId: string) {
	const session = await requirePermission("users.delete");
	const target = await findUserById(targetUserId);

	if (!target) {
		throw new Error("USER_NOT_FOUND");
	}

	if (
		target.id === session.user.id ||
		!canManageUser(session.user.role, target.role)
	) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.deleted",
		resource: "user",
		resourceId: target.id,
		metadata: { targetRole: target.role },
	});

	await deleteUserById(target.id);

	return { success: true };
}

export async function getInactiveUserCredentials(targetUserId: string) {
	const session = await requirePermission("users.credentials.copy");
	const target = await findUserById(targetUserId);

	if (!target) {
		throw new Error("USER_NOT_FOUND");
	}

	if (
		target.id === session.user.id ||
		!canManageUser(session.user.role, target.role)
	) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	if (target.status !== "ACTIVE" || !target.mustChangePassword) {
		throw new AuthError("USER_ALREADY_ACTIVE", 403);
	}

	let temporaryPassword: string | null = null;
	if (target.encryptedTempPassword) {
		try {
			temporaryPassword = decryptTemporaryPassword(
				target.encryptedTempPassword,
			);
		} catch {
			temporaryPassword = null;
		}
	}

	if (!temporaryPassword) {
		temporaryPassword = generateCompliantTemporaryPassword();
		const passwordHash = await hashPassword(temporaryPassword);
		const encryptedTempPassword = encryptTemporaryPassword(temporaryPassword);
		await setUserTempPassword(target.id, passwordHash, encryptedTempPassword);
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.credentials.copied",
		resource: "user",
		resourceId: target.id,
		metadata: { targetRole: target.role },
	});

	return {
		email: target.email,
		temporaryPassword,
	};
}

export async function sendManagedUserPasswordResetLink(targetUserId: string) {
	const session = await requirePermission("users.password.reset");
	const target = await findUserById(targetUserId);

	if (!target) {
		throw new Error("USER_NOT_FOUND");
	}

	if (
		target.id === session.user.id ||
		!canManageUser(session.user.role, target.role)
	) {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	if (target.status === "SUSPENDED") {
		throw new Error("USER_SUSPENDED");
	}

	const rawToken = generateSecureToken();
	const tokenHash = hashSecret(rawToken);
	const expiresAt = new Date(
		Date.now() + PASSWORD_RESET_ADMIN_LINK_TTL_HOURS * 60 * 60 * 1000,
	);

	await createPasswordResetToken({
		id: generateRandomString(32),
		pointerId: generateRandomString(32),
		userId: target.id,
		tokenHash,
		value: JSON.stringify({
			userId: target.id,
			source: "admin_link",
			issuedBy: session.user.id,
		}),
		expiresAt,
	});

	const baseUrl = getPublicAppUrl();
	const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

	try {
		await sendAdminPasswordResetLinkEmail({
			toEmail: target.email,
			toName: target.name,
			resetUrl,
			expiresInHours: PASSWORD_RESET_ADMIN_LINK_TTL_HOURS,
		});
	} catch {
		throw new Error("EMAIL_DELIVERY_FAILED");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.password.reset_link_sent",
		resource: "user",
		resourceId: target.id,
		metadata: {
			targetRole: target.role,
			expiresInHours: PASSWORD_RESET_ADMIN_LINK_TTL_HOURS,
		},
	});

	return { success: true };
}
