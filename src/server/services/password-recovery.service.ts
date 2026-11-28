import {
	createHash,
	createHmac,
	randomBytes,
	timingSafeEqual,
} from "node:crypto";
import {
	generateRandomString,
	hashPassword,
	symmetricDecrypt,
	symmetricEncrypt,
} from "better-auth/crypto";
import { getServerEnv } from "#/lib/env";
import { recordAuditLog } from "#/server/audit/audit.service";
import {
	sendPasswordChangedNoticeEmail,
	sendPasswordResetOtpEmail,
} from "#/server/email/email.service";
import {
	createPasswordResetToken,
	createPasswordResetTwoFactorChallenge,
	deleteAllSessionsForUser,
	deletePasswordResetOtp,
	deletePasswordResetToken,
	deletePasswordResetTwoFactorChallenge,
	findPasswordResetDailyCounter,
	findPasswordResetOtp,
	findPasswordResetToken,
	findPasswordResetTwoFactorChallenge,
	findTwoFactorRecordByUserId,
	findUserByEmail,
	findUserById,
	updateTwoFactorBackupCodes,
	updateTwoFactorFailureState,
	updateUserPasswordHash,
	updateVerificationValue,
	upsertPasswordResetDailyCounter,
	upsertPasswordResetOtp,
} from "#/server/repositories/user.repository";

export const PASSWORD_RESET_OTP_TTL_MINUTES = 10;
export const PASSWORD_RESET_OTP_MAX_ATTEMPTS = 5;
export const PASSWORD_RESET_DAILY_MAX_SENDS = 3;
export const PASSWORD_RESET_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_RESEND_COOLDOWN_SECONDS = 60;
export const PASSWORD_RESET_2FA_CHALLENGE_TTL_MINUTES = 10;
export const PASSWORD_RESET_2FA_MAX_ATTEMPTS = 5;
export const PASSWORD_RESET_SELF_SERVICE_TOKEN_TTL_MINUTES = 10;
export const PASSWORD_RESET_ADMIN_LINK_TTL_HOURS = 24;
const TWO_FACTOR_LOCKOUT_MAX_ATTEMPTS = 10;
const TWO_FACTOR_LOCKOUT_DURATION_MS = 15 * 60 * 1000;

interface PasswordResetOtpPayload {
	otpHash: string;
	attempts: number;
}

interface PasswordResetDailyPayload {
	timestamps: number[];
}

interface PasswordResetTwoFactorPayload {
	userId: string;
	attempts: number;
}

interface PasswordResetTokenPayload {
	userId: string;
	source: "self_service" | "admin_link";
	issuedBy?: string;
}

export function hashSecret(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

function hashesMatch(aHex: string, bHex: string): boolean {
	const aBuf = Buffer.from(aHex, "hex");
	const bBuf = Buffer.from(bHex, "hex");
	if (aBuf.length !== bBuf.length) {
		return false;
	}
	return timingSafeEqual(aBuf, bBuf);
}

export function generateSecureToken(): string {
	return randomBytes(32).toString("base64url");
}

function decodeBase32(input: string): Buffer {
	const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
	const cleaned = input.replace(/=+$/, "").toUpperCase();
	let bits = 0;
	let value = 0;
	const output: number[] = [];

	for (const char of cleaned) {
		const idx = alphabet.indexOf(char);
		if (idx === -1) continue;
		value = (value << 5) | idx;
		bits += 5;
		if (bits >= 8) {
			output.push((value >>> (bits - 8)) & 0xff);
			bits -= 8;
		}
	}

	return Buffer.from(output);
}

export function generateTotpCode(
	secret: string | Buffer,
	counter: number,
	digits = 6,
): string {
	const keyBuffer =
		typeof secret === "string" ? Buffer.from(secret, "utf-8") : secret;
	const counterBuf = Buffer.alloc(8);
	counterBuf.writeBigUInt64BE(BigInt(counter));
	const hmac = createHmac("sha1", keyBuffer).update(counterBuf).digest();
	const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
	const binary =
		(((hmac[offset] ?? 0) & 0x7f) << 24) |
		(((hmac[offset + 1] ?? 0) & 0xff) << 16) |
		(((hmac[offset + 2] ?? 0) & 0xff) << 8) |
		((hmac[offset + 3] ?? 0) & 0xff);
	return String(binary % 10 ** digits).padStart(digits, "0");
}

export function verifyTotpCode(
	secret: string | Buffer,
	submittedCode: string,
	nowMs = Date.now(),
	periodSeconds = 30,
	window = 1,
): boolean {
	const cleaned = submittedCode.trim();
	if (!/^\d{6}$/.test(cleaned)) {
		return false;
	}
	const currentCounter = Math.floor(nowMs / 1000 / periodSeconds);
	for (let step = -window; step <= window; step++) {
		const expected = generateTotpCode(secret, currentCounter + step);
		if (
			timingSafeEqual(
				Buffer.from(cleaned, "utf-8"),
				Buffer.from(expected, "utf-8"),
			)
		) {
			return true;
		}
	}
	return false;
}

async function decryptBetterAuthTotpSecret(
	encryptedSecret: string,
	key: string,
): Promise<string | Buffer> {
	const decrypted = await symmetricDecrypt({
		key,
		data: encryptedSecret,
	});
	if (decrypted.startsWith("base32:")) {
		return decodeBase32(decrypted.slice(7));
	}
	return decrypted;
}

async function decryptBetterAuthBackupCodes(
	encryptedBackupCodes: string,
	key: string,
): Promise<string[] | null> {
	try {
		const decrypted = await symmetricDecrypt({
			key,
			data: encryptedBackupCodes,
		});
		const parsed = JSON.parse(decrypted) as unknown;
		if (Array.isArray(parsed)) {
			return parsed.filter((item): item is string => typeof item === "string");
		}
		return null;
	} catch {
		return null;
	}
}

export async function requestPasswordResetOtp(input: {
	email: string;
	isResend?: boolean;
}): Promise<{ ok: true; dailyLimitReached?: boolean }> {
	const normalizedEmail = input.email.trim().toLowerCase();
	const user = await findUserByEmail(normalizedEmail);

	// Zero enumeration: never reveal whether email exists or is suspended
	if (!user || user.status !== "ACTIVE") {
		return { ok: true };
	}

	const now = Date.now();
	const windowStart = now - PASSWORD_RESET_DAILY_WINDOW_MS;
	const dailyRecord = await findPasswordResetDailyCounter(user.id);
	let recentTimestamps: number[] = [];

	if (dailyRecord) {
		try {
			const parsed = JSON.parse(dailyRecord.value) as PasswordResetDailyPayload;
			if (Array.isArray(parsed.timestamps)) {
				recentTimestamps = parsed.timestamps.filter(
					(ts) => typeof ts === "number" && ts > windowStart,
				);
			}
		} catch {
			recentTimestamps = [];
		}
	}

	if (recentTimestamps.length >= PASSWORD_RESET_DAILY_MAX_SENDS) {
		if (input.isResend) {
			throw new Error("DAILY_LIMIT_REACHED");
		}
		return { ok: true };
	}

	const lastSentAt = recentTimestamps[recentTimestamps.length - 1];
	if (
		input.isResend &&
		lastSentAt &&
		now - lastSentAt < PASSWORD_RESET_RESEND_COOLDOWN_SECONDS * 1000
	) {
		throw new Error("COOLDOWN_ACTIVE");
	}

	const otp = generateRandomString(6, "0-9");
	const otpPayload: PasswordResetOtpPayload = {
		otpHash: hashSecret(otp),
		attempts: 0,
	};
	const otpExpiresAt = new Date(
		now + PASSWORD_RESET_OTP_TTL_MINUTES * 60 * 1000,
	);

	await upsertPasswordResetOtp({
		id: generateRandomString(32),
		userId: user.id,
		value: JSON.stringify(otpPayload),
		expiresAt: otpExpiresAt,
	});

	const updatedTimestamps = [...recentTimestamps, now];
	await upsertPasswordResetDailyCounter({
		id: generateRandomString(32),
		userId: user.id,
		value: JSON.stringify({ timestamps: updatedTimestamps }),
		expiresAt: new Date(now + PASSWORD_RESET_DAILY_WINDOW_MS),
	});

	try {
		await sendPasswordResetOtpEmail({
			toEmail: user.email,
			toName: user.name,
			otp,
			expiresInMinutes: PASSWORD_RESET_OTP_TTL_MINUTES,
		});
	} catch {
		await deletePasswordResetOtp(user.id);
		throw new Error("EMAIL_DELIVERY_FAILED");
	}

	await recordAuditLog({
		actorId: user.id,
		action: "user.password.reset_otp_sent",
		resource: "user",
		resourceId: user.id,
		metadata: { sendsInLast24h: updatedTimestamps.length },
	});

	return { ok: true };
}

export async function verifyPasswordResetOtp(input: {
	email: string;
	otp: string;
}): Promise<
	| { nextStep: "two_factor"; challengeToken: string }
	| { nextStep: "reset_password"; resetToken: string }
> {
	const normalizedEmail = input.email.trim().toLowerCase();
	const user = await findUserByEmail(normalizedEmail);

	if (!user || user.status !== "ACTIVE") {
		throw new Error("INVALID_OTP");
	}

	const record = await findPasswordResetOtp(user.id);
	if (!record) {
		throw new Error("OTP_EXPIRED");
	}

	if (record.expiresAt.getTime() < Date.now()) {
		await deletePasswordResetOtp(user.id);
		throw new Error("OTP_EXPIRED");
	}

	let payload: PasswordResetOtpPayload;
	try {
		payload = JSON.parse(record.value) as PasswordResetOtpPayload;
	} catch {
		await deletePasswordResetOtp(user.id);
		throw new Error("OTP_EXPIRED");
	}

	if (payload.attempts >= PASSWORD_RESET_OTP_MAX_ATTEMPTS) {
		await deletePasswordResetOtp(user.id);
		throw new Error("TOO_MANY_ATTEMPTS");
	}

	const submittedHash = hashSecret(input.otp.trim());
	if (!hashesMatch(submittedHash, payload.otpHash)) {
		const nextAttempts = payload.attempts + 1;
		if (nextAttempts >= PASSWORD_RESET_OTP_MAX_ATTEMPTS) {
			await deletePasswordResetOtp(user.id);
			throw new Error("TOO_MANY_ATTEMPTS");
		}
		await updateVerificationValue(
			record.id,
			JSON.stringify({ ...payload, attempts: nextAttempts }),
		);
		throw new Error("INVALID_OTP");
	}

	// OTP verified — consume it immediately
	await deletePasswordResetOtp(user.id);

	if (user.twoFactorEnabled) {
		const challengeToken = generateSecureToken();
		const challengePayload: PasswordResetTwoFactorPayload = {
			userId: user.id,
			attempts: 0,
		};
		await createPasswordResetTwoFactorChallenge({
			id: generateRandomString(32),
			tokenHash: hashSecret(challengeToken),
			value: JSON.stringify(challengePayload),
			expiresAt: new Date(
				Date.now() + PASSWORD_RESET_2FA_CHALLENGE_TTL_MINUTES * 60 * 1000,
			),
		});

		return {
			nextStep: "two_factor",
			challengeToken,
		};
	}

	const resetToken = generateSecureToken();
	const resetPayload: PasswordResetTokenPayload = {
		userId: user.id,
		source: "self_service",
	};
	await createPasswordResetToken({
		id: generateRandomString(32),
		pointerId: generateRandomString(32),
		userId: user.id,
		tokenHash: hashSecret(resetToken),
		value: JSON.stringify(resetPayload),
		expiresAt: new Date(
			Date.now() + PASSWORD_RESET_SELF_SERVICE_TOKEN_TTL_MINUTES * 60 * 1000,
		),
	});

	return {
		nextStep: "reset_password",
		resetToken,
	};
}

export async function verifyPasswordResetTwoFactor(input: {
	challengeToken: string;
	method: "totp" | "backup_code";
	code: string;
}): Promise<{ resetToken: string }> {
	const tokenHash = hashSecret(input.challengeToken.trim());
	const record = await findPasswordResetTwoFactorChallenge(tokenHash);

	if (!record) {
		throw new Error("CHALLENGE_EXPIRED");
	}

	if (record.expiresAt.getTime() < Date.now()) {
		await deletePasswordResetTwoFactorChallenge(tokenHash);
		throw new Error("CHALLENGE_EXPIRED");
	}

	let payload: PasswordResetTwoFactorPayload;
	try {
		payload = JSON.parse(record.value) as PasswordResetTwoFactorPayload;
	} catch {
		await deletePasswordResetTwoFactorChallenge(tokenHash);
		throw new Error("CHALLENGE_EXPIRED");
	}

	if (payload.attempts >= PASSWORD_RESET_2FA_MAX_ATTEMPTS) {
		await deletePasswordResetTwoFactorChallenge(tokenHash);
		throw new Error("TOO_MANY_ATTEMPTS");
	}

	const user = await findUserById(payload.userId);
	if (!user || user.status !== "ACTIVE" || !user.twoFactorEnabled) {
		await deletePasswordResetTwoFactorChallenge(tokenHash);
		throw new Error("CHALLENGE_EXPIRED");
	}

	const twoFactorRecord = await findTwoFactorRecordByUserId(user.id);
	if (!twoFactorRecord) {
		await deletePasswordResetTwoFactorChallenge(tokenHash);
		throw new Error("TWO_FACTOR_NOT_CONFIGURED");
	}

	if (
		twoFactorRecord.lockedUntil &&
		twoFactorRecord.lockedUntil.getTime() > Date.now()
	) {
		throw new Error("TWO_FACTOR_LOCKED");
	}

	const secretKey = getServerEnv().BETTER_AUTH_SECRET;
	let verified = false;

	if (input.method === "totp") {
		const secret = await decryptBetterAuthTotpSecret(
			twoFactorRecord.secret,
			secretKey,
		);
		verified = verifyTotpCode(secret, input.code);
	} else {
		const backupCodes = await decryptBetterAuthBackupCodes(
			twoFactorRecord.backupCodes,
			secretKey,
		);
		const normalizedCode = input.code.trim();
		if (backupCodes && backupCodes.includes(normalizedCode)) {
			verified = true;
			const remaining = backupCodes.filter((c) => c !== normalizedCode);
			const reEncrypted = await symmetricEncrypt({
				key: secretKey,
				data: JSON.stringify(remaining),
			});
			await updateTwoFactorBackupCodes(twoFactorRecord.id, reEncrypted);
		}
	}

	if (!verified) {
		const nextTwoFactorFailures =
			(twoFactorRecord.failedVerificationCount ?? 0) + 1;
		const lockedUntil =
			nextTwoFactorFailures >= TWO_FACTOR_LOCKOUT_MAX_ATTEMPTS
				? new Date(Date.now() + TWO_FACTOR_LOCKOUT_DURATION_MS)
				: null;
		await updateTwoFactorFailureState(twoFactorRecord.id, {
			failedVerificationCount: nextTwoFactorFailures,
			lockedUntil,
		});

		const nextChallengeAttempts = payload.attempts + 1;
		if (nextChallengeAttempts >= PASSWORD_RESET_2FA_MAX_ATTEMPTS) {
			await deletePasswordResetTwoFactorChallenge(tokenHash);
			throw new Error("TOO_MANY_ATTEMPTS");
		}
		await updateVerificationValue(
			record.id,
			JSON.stringify({ ...payload, attempts: nextChallengeAttempts }),
		);
		throw new Error("INVALID_2FA_CODE");
	}

	// Reset 2FA failure counter on success and consume challenge
	if ((twoFactorRecord.failedVerificationCount ?? 0) > 0) {
		await updateTwoFactorFailureState(twoFactorRecord.id, {
			failedVerificationCount: 0,
			lockedUntil: null,
		});
	}
	await deletePasswordResetTwoFactorChallenge(tokenHash);

	const resetToken = generateSecureToken();
	const resetPayload: PasswordResetTokenPayload = {
		userId: user.id,
		source: "self_service",
	};
	await createPasswordResetToken({
		id: generateRandomString(32),
		pointerId: generateRandomString(32),
		userId: user.id,
		tokenHash: hashSecret(resetToken),
		value: JSON.stringify(resetPayload),
		expiresAt: new Date(
			Date.now() + PASSWORD_RESET_SELF_SERVICE_TOKEN_TTL_MINUTES * 60 * 1000,
		),
	});

	return { resetToken };
}

export async function validatePasswordResetToken(token: string): Promise<{
	valid: boolean;
}> {
	const cleaned = token.trim();
	if (!cleaned) {
		return { valid: false };
	}

	const record = await findPasswordResetToken(hashSecret(cleaned));
	if (!record || record.expiresAt.getTime() < Date.now()) {
		return { valid: false };
	}

	try {
		const payload = JSON.parse(record.value) as PasswordResetTokenPayload;
		const user = await findUserById(payload.userId);
		if (!user || user.status !== "ACTIVE") {
			return { valid: false };
		}
		return { valid: true };
	} catch {
		return { valid: false };
	}
}

export async function completePasswordReset(input: {
	token: string;
	newPassword: string;
}): Promise<{ success: true }> {
	const cleanedToken = input.token.trim();
	const tokenHash = hashSecret(cleanedToken);
	const record = await findPasswordResetToken(tokenHash);

	if (!record || record.expiresAt.getTime() < Date.now()) {
		if (record) {
			await deletePasswordResetToken(tokenHash);
		}
		throw new Error("TOKEN_INVALID_OR_EXPIRED");
	}

	let payload: PasswordResetTokenPayload;
	try {
		payload = JSON.parse(record.value) as PasswordResetTokenPayload;
	} catch {
		await deletePasswordResetToken(tokenHash);
		throw new Error("TOKEN_INVALID_OR_EXPIRED");
	}

	const user = await findUserById(payload.userId);
	if (!user || user.status !== "ACTIVE") {
		await deletePasswordResetToken(tokenHash, payload.userId);
		throw new Error("TOKEN_INVALID_OR_EXPIRED");
	}

	const passwordHash = await hashPassword(input.newPassword);
	await updateUserPasswordHash(user.id, passwordHash);
	await deleteAllSessionsForUser(user.id);
	await deletePasswordResetToken(tokenHash, user.id);

	await recordAuditLog({
		actorId: user.id,
		action: "user.password.reset_completed",
		resource: "user",
		resourceId: user.id,
		metadata: { source: payload.source },
	});

	// Best-effort security alert email
	try {
		await sendPasswordChangedNoticeEmail({
			toEmail: user.email,
			toName: user.name,
		});
	} catch {
		// Do not fail password reset if notice email fails
	}

	return { success: true };
}
