import { createHash, timingSafeEqual } from "node:crypto";
import {
	generateRandomString,
	hashPassword,
	symmetricDecrypt,
	symmetricEncrypt,
	verifyPassword,
} from "better-auth/crypto";
import { getServerEnv } from "#/lib/env";
import { recordAuditLog } from "#/server/audit/audit.service";
import {
	AuthError,
	requireAuth,
	requirePermission,
} from "#/server/auth/guards";
import {
	sendEmailChangedNoticeEmail,
	sendEmailChangeOtpEmail,
} from "#/server/email/email.service";
import { hasRolePermission } from "#/server/permissions/rbac";
import {
	deleteEmailChangeVerification,
	deleteOtherSessionsForUser,
	deleteSessionByIdForUser,
	deleteUserById,
	disableUserTwoFactorKeepCurrentSession,
	findCredentialAccountByUserId,
	findEmailChangeVerification,
	findTwoFactorByUserId,
	findUserByEmail,
	listPastSessionActivityForUser,
	listUserSessions,
	setUserStatusAndRevokeSessions,
	updateTwoFactorBackupCodes,
	updateUserEmail,
	updateUserPasswordHash,
	updateUserProfile,
	updateVerificationValue,
	upsertEmailChangeVerification,
} from "#/server/repositories/user.repository";

const ALLOWED_IMAGE_PROTOCOLS = new Set(["https:", "http:"]);
const EMAIL_CHANGE_OTP_TTL_MINUTES = 10;
const EMAIL_CHANGE_MAX_ATTEMPTS = 5;

interface EmailChangeVerificationPayload {
	pendingEmail: string;
	otpHash: string;
	attempts: number;
}

function hashOtp(otp: string): string {
	return createHash("sha256").update(otp).digest("hex");
}

function otpHashesMatch(aHex: string, bHex: string): boolean {
	const aBuf = Buffer.from(aHex, "hex");
	const bBuf = Buffer.from(bHex, "hex");
	if (aBuf.length !== bBuf.length) {
		return false;
	}
	return timingSafeEqual(aBuf, bBuf);
}

function validateAvatarInput(image: string | null | undefined): string | null {
	if (!image || image.trim().length === 0) {
		return null;
	}
	const trimmed = image.trim();

	if (trimmed.startsWith("data:")) {
		const isAllowedDataImage = /^data:image\/(jpeg|png|webp);base64,/i.test(
			trimmed,
		);
		if (!isAllowedDataImage) {
			throw new Error("INVALID_AVATAR_TYPE");
		}
		if (trimmed.length > 2_800_000) {
			throw new Error("AVATAR_TOO_LARGE");
		}
		return trimmed;
	}

	try {
		const url = new URL(trimmed);
		if (!ALLOWED_IMAGE_PROTOCOLS.has(url.protocol)) {
			throw new Error("INVALID_AVATAR_TYPE");
		}
		if (url.pathname.toLowerCase().endsWith(".svg")) {
			throw new Error("INVALID_AVATAR_TYPE");
		}
		return trimmed;
	} catch {
		throw new Error("INVALID_AVATAR_TYPE");
	}
}

async function assertCurrentPassword(userId: string, password: string) {
	const cred = await findCredentialAccountByUserId(userId);
	if (!cred?.password) {
		throw new Error("INVALID_PASSWORD");
	}
	const valid = await verifyPassword({ hash: cred.password, password });
	if (!valid) {
		throw new Error("INVALID_PASSWORD");
	}
}

export async function updateOwnProfile(input: {
	firstName: string;
	lastName: string;
	image?: string | null;
}) {
	const session = await requirePermission("settings.profile.edit");
	const firstName = input.firstName.trim();
	const lastName = input.lastName.trim();
	const fullName = `${firstName} ${lastName}`.trim() || session.user.email;
	const validatedImage =
		input.image !== undefined ? validateAvatarInput(input.image) : undefined;

	const updated = await updateUserProfile(session.user.id, {
		firstName,
		lastName,
		name: fullName,
		...(validatedImage !== undefined ? { image: validatedImage } : {}),
	});

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.profile.updated",
		resource: "user",
		resourceId: session.user.id,
	});

	return updated;
}

export async function verifyOwnEmailChange(input: {
	newEmail: string;
	currentPassword: string;
}) {
	const session = await requirePermission("settings.email.change");
	const normalizedEmail = input.newEmail.trim().toLowerCase();

	await assertCurrentPassword(session.user.id, input.currentPassword);

	if (normalizedEmail === session.user.email.trim().toLowerCase()) {
		throw new Error("SAME_EMAIL");
	}

	const existing = await findUserByEmail(normalizedEmail);
	if (existing && existing.id !== session.user.id) {
		throw new Error("EMAIL_ALREADY_IN_USE");
	}

	return { ok: true };
}

export async function requestOwnEmailChange(input: {
	newEmail: string;
	currentPassword: string;
}) {
	const session = await requirePermission("settings.email.change");
	const normalizedEmail = input.newEmail.trim().toLowerCase();

	await assertCurrentPassword(session.user.id, input.currentPassword);

	if (normalizedEmail === session.user.email.trim().toLowerCase()) {
		throw new Error("SAME_EMAIL");
	}

	const existing = await findUserByEmail(normalizedEmail);
	if (existing && existing.id !== session.user.id) {
		throw new Error("EMAIL_ALREADY_IN_USE");
	}

	const otp = generateRandomString(6, "0-9");
	const payload: EmailChangeVerificationPayload = {
		pendingEmail: normalizedEmail,
		otpHash: hashOtp(otp),
		attempts: 0,
	};

	const expiresAt = new Date(
		Date.now() + EMAIL_CHANGE_OTP_TTL_MINUTES * 60 * 1000,
	);

	await upsertEmailChangeVerification({
		id: generateRandomString(32),
		userId: session.user.id,
		value: JSON.stringify(payload),
		expiresAt,
	});

	try {
		await sendEmailChangeOtpEmail({
			toEmail: normalizedEmail,
			toName: session.user.name,
			otp,
			expiresInMinutes: EMAIL_CHANGE_OTP_TTL_MINUTES,
		});
	} catch {
		await deleteEmailChangeVerification(session.user.id);
		throw new Error("EMAIL_DELIVERY_FAILED");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.email.change_requested",
		resource: "user",
		resourceId: session.user.id,
	});

	return { pendingEmail: normalizedEmail };
}

export async function confirmOwnEmailChange(input: { otp: string }) {
	const session = await requirePermission("settings.email.change");
	const record = await findEmailChangeVerification(session.user.id);

	if (!record) {
		throw new Error("OTP_EXPIRED");
	}

	if (record.expiresAt.getTime() < Date.now()) {
		await deleteEmailChangeVerification(session.user.id);
		throw new Error("OTP_EXPIRED");
	}

	let payload: EmailChangeVerificationPayload;
	try {
		payload = JSON.parse(record.value) as EmailChangeVerificationPayload;
	} catch {
		await deleteEmailChangeVerification(session.user.id);
		throw new Error("OTP_EXPIRED");
	}

	if (payload.attempts >= EMAIL_CHANGE_MAX_ATTEMPTS) {
		await deleteEmailChangeVerification(session.user.id);
		throw new Error("TOO_MANY_ATTEMPTS");
	}

	const submittedHash = hashOtp(input.otp.trim());
	if (!otpHashesMatch(submittedHash, payload.otpHash)) {
		const nextAttempts = payload.attempts + 1;
		if (nextAttempts >= EMAIL_CHANGE_MAX_ATTEMPTS) {
			await deleteEmailChangeVerification(session.user.id);
			throw new Error("TOO_MANY_ATTEMPTS");
		}
		await updateVerificationValue(
			record.id,
			JSON.stringify({ ...payload, attempts: nextAttempts }),
		);
		throw new Error("INVALID_OTP");
	}

	const existing = await findUserByEmail(payload.pendingEmail);
	if (existing && existing.id !== session.user.id) {
		await deleteEmailChangeVerification(session.user.id);
		throw new Error("EMAIL_ALREADY_IN_USE");
	}

	const previousEmail = session.user.email;
	const updated = await updateUserEmail(session.user.id, payload.pendingEmail);
	await deleteEmailChangeVerification(session.user.id);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.email.updated",
		resource: "user",
		resourceId: session.user.id,
	});

	// Best-effort security notice to the previous email address
	try {
		await sendEmailChangedNoticeEmail({
			toEmail: previousEmail,
			toName: session.user.name,
			newEmail: payload.pendingEmail,
		});
	} catch {
		// Do not fail the verified email switch if the notice email fails
	}

	return updated;
}

export async function changeOwnPassword(input: {
	currentPassword: string;
	newPassword: string;
}) {
	const session = await requireAuth({ allowPasswordChangePending: true });
	if (!session.user.mustChangePassword) {
		const allowed = await hasRolePermission(
			session.user.role,
			"settings.security.password_change",
		);
		if (!allowed) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
	}

	await assertCurrentPassword(session.user.id, input.currentPassword);

	const newHash = await hashPassword(input.newPassword);
	await updateUserPasswordHash(session.user.id, newHash);
	await deleteOtherSessionsForUser(session.user.id, session.session.id);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.password.changed",
		resource: "user",
		resourceId: session.user.id,
	});

	return { success: true };
}

export async function getOwnActiveSessions() {
	const session = await requirePermission("settings.security.sessions_manage");
	const sessions = await listUserSessions(session.user.id);

	return sessions.map((item) => ({
		id: item.id,
		ipAddress: item.ipAddress,
		userAgent: item.userAgent,
		createdAt: item.createdAt.toISOString(),
		expiresAt: item.expiresAt.toISOString(),
		isCurrent: item.id === session.session.id,
	}));
}

export async function revokeOwnSession(sessionId: string) {
	const session = await requirePermission("settings.security.sessions_manage");
	await deleteSessionByIdForUser(session.user.id, sessionId);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.session.revoked",
		resource: "session",
		resourceId: sessionId,
	});

	return { success: true };
}

export async function revokeAllOtherOwnSessions() {
	const session = await requirePermission("settings.security.sessions_manage");
	await deleteOtherSessionsForUser(session.user.id, session.session.id);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.sessions.revoked_others",
		resource: "session",
		resourceId: session.user.id,
	});

	return { success: true };
}

export async function verifyOwnPassword(input: { currentPassword: string }) {
	const session = await requireAuth();
	await assertCurrentPassword(session.user.id, input.currentPassword);

	if (session.user.role === "SUPER_ADMIN") {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	const [canDeactivate, canDelete] = await Promise.all([
		hasRolePermission(session.user.role, "settings.danger_zone.deactivate"),
		hasRolePermission(session.user.role, "settings.danger_zone.delete"),
	]);
	if (!canDeactivate && !canDelete) {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}

	return { ok: true };
}
export async function deactivateOwnAccount(input: {
	currentPassword: string;
	confirmEmail: string;
}) {
	const session = await requirePermission("settings.danger_zone.deactivate");

	if (
		input.confirmEmail.trim().toLowerCase() !==
		session.user.email.trim().toLowerCase()
	) {
		throw new Error("CONFIRMATION_MISMATCH");
	}

	await assertCurrentPassword(session.user.id, input.currentPassword);

	if (session.user.role === "SUPER_ADMIN") {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.account.self_deactivated",
		resource: "user",
		resourceId: session.user.id,
		metadata: { role: session.user.role },
	});

	await setUserStatusAndRevokeSessions(session.user.id, "SUSPENDED");

	return { success: true };
}

export async function deleteOwnAccount(input: {
	currentPassword: string;
	confirmEmail: string;
}) {
	const session = await requirePermission("settings.danger_zone.delete");

	if (
		input.confirmEmail.trim().toLowerCase() !==
		session.user.email.trim().toLowerCase()
	) {
		throw new Error("CONFIRMATION_MISMATCH");
	}

	await assertCurrentPassword(session.user.id, input.currentPassword);

	if (session.user.role === "SUPER_ADMIN") {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.account.self_deleted",
		resource: "user",
		resourceId: session.user.id,
		metadata: { role: session.user.role },
	});

	await deleteUserById(session.user.id);

	return { success: true };
}

const BACKUP_CODE_AMOUNT = 8;
const BACKUP_CODE_LENGTH = 10;

async function decryptTwoFactorBackupCodes(
	encryptedBackupCodes: string | null | undefined,
	key: string,
): Promise<string[]> {
	if (!encryptedBackupCodes) {
		return [];
	}

	try {
		const decrypted = await symmetricDecrypt({
			key,
			data: encryptedBackupCodes,
		});
		const parsed = JSON.parse(decrypted) as unknown;
		if (Array.isArray(parsed)) {
			return parsed.filter(
				(item): item is string => typeof item === "string" && item.length > 0,
			);
		}
		return [];
	} catch {
		return [];
	}
}

function generateBackupCodeList(amount = BACKUP_CODE_AMOUNT): string[] {
	return Array.from({ length: amount }, () => {
		const raw = generateRandomString(BACKUP_CODE_LENGTH, "a-z", "0-9", "A-Z");
		return `${raw.slice(0, 5)}-${raw.slice(5)}`;
	});
}

export async function getOwnTwoFactorStatus() {
	const session = await requireAuth({ allowPasswordChangePending: true });
	if (!session.user.twoFactorEnabled) {
		return {
			enabled: false,
			enabledAt: null as string | null,
			backupCodesCount: 0,
		};
	}

	const record = await findTwoFactorByUserId(session.user.id);
	const backupCodes = record?.backupCodes
		? await decryptTwoFactorBackupCodes(
				record.backupCodes,
				getServerEnv().BETTER_AUTH_SECRET,
			)
		: [];

	return {
		enabled: true,
		enabledAt: (record?.createdAt ?? session.user.updatedAt).toISOString(),
		backupCodesCount: backupCodes.length,
	};
}

export async function revealOwnBackupCodes(input: { currentPassword: string }) {
	const session = await requireAuth({ allowPasswordChangePending: true });
	if (!session.user.twoFactorEnabled) {
		throw new Error("TWO_FACTOR_NOT_ENABLED");
	}

	await assertCurrentPassword(session.user.id, input.currentPassword);

	const record = await findTwoFactorByUserId(session.user.id);
	if (!record) {
		throw new Error("TWO_FACTOR_NOT_ENABLED");
	}

	const backupCodes = await decryptTwoFactorBackupCodes(
		record.backupCodes,
		getServerEnv().BETTER_AUTH_SECRET,
	);

	try {
		await recordAuditLog({
			actorId: session.user.id,
			action: "user.two_factor.backup_codes_viewed",
			resource: "user",
			resourceId: session.user.id,
		});
	} catch {
		// Do not block backup code reveal if audit logging fails
	}

	return { backupCodes };
}

export async function regenerateOwnBackupCodes() {
	const session = await requireAuth({ allowPasswordChangePending: true });
	if (!session.user.twoFactorEnabled) {
		throw new Error("TWO_FACTOR_NOT_ENABLED");
	}

	const record = await findTwoFactorByUserId(session.user.id);
	if (!record) {
		throw new Error("TWO_FACTOR_NOT_ENABLED");
	}

	const existingCodes = await decryptTwoFactorBackupCodes(
		record.backupCodes,
		getServerEnv().BETTER_AUTH_SECRET,
	);
	if (existingCodes.length > 0) {
		throw new Error("BACKUP_CODES_STILL_AVAILABLE");
	}

	const backupCodes = generateBackupCodeList();
	const encrypted = await symmetricEncrypt({
		key: getServerEnv().BETTER_AUTH_SECRET,
		data: JSON.stringify(backupCodes),
	});

	await updateTwoFactorBackupCodes(record.id, encrypted);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.two_factor.backup_codes_regenerated",
		resource: "user",
		resourceId: session.user.id,
	});

	return { backupCodes };
}

export async function disableOwnTwoFactor() {
	const session = await requirePermission(
		"settings.security.two_factor_disable",
	);
	await disableUserTwoFactorKeepCurrentSession(
		session.user.id,
		session.session.id,
	);

	await recordAuditLog({
		actorId: session.user.id,
		action: "user.two_factor.disabled",
		resource: "user",
		resourceId: session.user.id,
	});

	return { success: true };
}

export async function getOwnPastActivity() {
	const session = await requirePermission("settings.security.sessions_manage");
	const rows = await listPastSessionActivityForUser(session.user.id, 20);

	return rows.map((row) => ({
		id: row.id,
		ipAddress: row.ipAddress,
		userAgent: row.userAgent,
		loggedInAt: row.loggedInAt.toISOString(),
		loggedOutAt: row.loggedOutAt ? row.loggedOutAt.toISOString() : null,
	}));
}
