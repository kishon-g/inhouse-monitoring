import {
	and,
	count,
	desc,
	eq,
	inArray,
	isNotNull,
	isNull,
	ne,
} from "drizzle-orm";
import { db } from "#/db/index";
import {
	account,
	session,
	sessionActivity,
	twoFactor,
	type UserRole,
	type UserStatus,
	user,
	verification,
} from "#/db/schema";

export async function findUserById(userId: string) {
	return db.query.user.findFirst({
		where: eq(user.id, userId),
	});
}

export async function findUserByEmail(email: string) {
	return db.query.user.findFirst({
		where: eq(user.email, email.trim().toLowerCase()),
	});
}

export async function findCredentialAccountByUserId(userId: string) {
	return db.query.account.findFirst({
		where: and(
			eq(account.userId, userId),
			eq(account.providerId, "credential"),
		),
	});
}

export async function updateUserProfile(
	userId: string,
	data: {
		firstName: string;
		lastName: string;
		name: string;
		image?: string | null;
	},
) {
	const [updated] = await db
		.update(user)
		.set({
			firstName: data.firstName,
			lastName: data.lastName,
			name: data.name,
			...(data.image !== undefined ? { image: data.image } : {}),
		})
		.where(eq(user.id, userId))
		.returning();
	return updated;
}

export async function updateUserEmail(userId: string, email: string) {
	const [updated] = await db
		.update(user)
		.set({ email: email.trim().toLowerCase() })
		.where(eq(user.id, userId))
		.returning();
	return updated;
}

export async function updateUserPasswordHash(
	userId: string,
	passwordHash: string,
) {
	await db.transaction(async (tx) => {
		await tx
			.update(account)
			.set({ password: passwordHash })
			.where(
				and(eq(account.userId, userId), eq(account.providerId, "credential")),
			);
		await tx
			.update(user)
			.set({ mustChangePassword: false, encryptedTempPassword: null })
			.where(eq(user.id, userId));
	});
}

export async function listUserSessions(userId: string) {
	return db
		.select({
			id: session.id,
			ipAddress: session.ipAddress,
			userAgent: session.userAgent,
			createdAt: session.createdAt,
			expiresAt: session.expiresAt,
		})
		.from(session)
		.where(eq(session.userId, userId))
		.orderBy(desc(session.createdAt));
}

export async function deleteSessionByIdForUser(
	userId: string,
	sessionId: string,
) {
	await db.transaction(async (tx) => {
		await tx
			.delete(session)
			.where(and(eq(session.id, sessionId), eq(session.userId, userId)));
		await tx
			.update(sessionActivity)
			.set({ loggedOutAt: new Date() })
			.where(
				and(
					eq(sessionActivity.sessionId, sessionId),
					eq(sessionActivity.userId, userId),
					isNull(sessionActivity.loggedOutAt),
				),
			);
	});
}

export async function deleteOtherSessionsForUser(
	userId: string,
	keepSessionId: string,
) {
	await db.transaction(async (tx) => {
		await tx
			.delete(session)
			.where(and(eq(session.userId, userId), ne(session.id, keepSessionId)));
		await tx
			.update(sessionActivity)
			.set({ loggedOutAt: new Date() })
			.where(
				and(
					eq(sessionActivity.userId, userId),
					ne(sessionActivity.sessionId, keepSessionId),
					isNull(sessionActivity.loggedOutAt),
				),
			);
	});
}

export async function deleteAllSessionsForUser(userId: string) {
	await db.transaction(async (tx) => {
		await tx.delete(session).where(eq(session.userId, userId));
		await tx
			.update(sessionActivity)
			.set({ loggedOutAt: new Date() })
			.where(
				and(
					eq(sessionActivity.userId, userId),
					isNull(sessionActivity.loggedOutAt),
				),
			);
	});
}

export async function countActiveSuperAdmins(): Promise<number> {
	const [{ total }] = await db
		.select({ total: count() })
		.from(user)
		.where(and(eq(user.role, "SUPER_ADMIN"), eq(user.status, "ACTIVE")));
	return total;
}

export async function listUsersByRoles(roles: readonly UserRole[]) {
	if (roles.length === 0) {
		return [];
	}

	return db
		.select({
			id: user.id,
			name: user.name,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			image: user.image,
			role: user.role,
			status: user.status,
			mustChangePassword: user.mustChangePassword,
			twoFactorEnabled: user.twoFactorEnabled,
			createdAt: user.createdAt,
		})
		.from(user)
		.where(inArray(user.role, [...roles]))
		.orderBy(desc(user.createdAt));
}

export async function createUserWithCredential(data: {
	userId: string;
	accountRowId: string;
	firstName: string;
	lastName: string;
	name: string;
	email: string;
	role: UserRole;
	passwordHash: string;
	mustChangePassword: boolean;
	encryptedTempPassword?: string | null;
}) {
	await db.transaction(async (tx) => {
		await tx.insert(user).values({
			id: data.userId,
			firstName: data.firstName,
			lastName: data.lastName,
			name: data.name,
			email: data.email.trim().toLowerCase(),
			emailVerified: true,
			role: data.role,
			status: "ACTIVE",
			mustChangePassword: data.mustChangePassword,
			encryptedTempPassword: data.encryptedTempPassword ?? null,
			twoFactorEnabled: false,
		});

		await tx.insert(account).values({
			id: data.accountRowId,
			accountId: data.userId,
			providerId: "credential",
			userId: data.userId,
			password: data.passwordHash,
		});
	});
}

export async function setUserTempPassword(
	userId: string,
	passwordHash: string,
	encryptedTempPassword: string,
) {
	await db.transaction(async (tx) => {
		await tx
			.update(account)
			.set({ password: passwordHash })
			.where(
				and(eq(account.userId, userId), eq(account.providerId, "credential")),
			);
		await tx
			.update(user)
			.set({ mustChangePassword: true, encryptedTempPassword })
			.where(eq(user.id, userId));
	});
}

export async function setUserStatusAndRevokeSessions(
	userId: string,
	status: UserStatus,
) {
	await db.transaction(async (tx) => {
		await tx.update(user).set({ status }).where(eq(user.id, userId));
		if (status === "SUSPENDED") {
			await tx.delete(session).where(eq(session.userId, userId));
		}
	});
}

export async function updateManagedUserById(
	userId: string,
	data: {
		firstName: string;
		lastName: string;
		name: string;
		email: string;
		role: UserRole;
	},
	revokeSessions: boolean,
) {
	await db.transaction(async (tx) => {
		await tx
			.update(user)
			.set({
				firstName: data.firstName,
				lastName: data.lastName,
				name: data.name,
				email: data.email,
				role: data.role,
			})
			.where(eq(user.id, userId));

		if (revokeSessions) {
			await tx.delete(session).where(eq(session.userId, userId));
			await tx
				.update(sessionActivity)
				.set({ loggedOutAt: new Date() })
				.where(
					and(
						eq(sessionActivity.userId, userId),
						isNull(sessionActivity.loggedOutAt),
					),
				);
		}
	});
}

export async function resetUserTwoFactorAndRevokeSessions(userId: string) {
	await db.transaction(async (tx) => {
		await tx.delete(twoFactor).where(eq(twoFactor.userId, userId));
		await tx
			.update(user)
			.set({ twoFactorEnabled: false })
			.where(eq(user.id, userId));
		await tx.delete(session).where(eq(session.userId, userId));
	});
}

export async function deleteUserById(userId: string) {
	await db.delete(user).where(eq(user.id, userId));
}

function emailChangeIdentifier(userId: string) {
	return `email-change:${userId}`;
}

export async function upsertEmailChangeVerification(data: {
	id: string;
	userId: string;
	value: string;
	expiresAt: Date;
}) {
	const identifier = emailChangeIdentifier(data.userId);
	await db.transaction(async (tx) => {
		await tx
			.delete(verification)
			.where(eq(verification.identifier, identifier));
		await tx.insert(verification).values({
			id: data.id,
			identifier,
			value: data.value,
			expiresAt: data.expiresAt,
		});
	});
}

export async function findEmailChangeVerification(userId: string) {
	return db.query.verification.findFirst({
		where: eq(verification.identifier, emailChangeIdentifier(userId)),
	});
}

export async function updateVerificationValue(id: string, value: string) {
	await db.update(verification).set({ value }).where(eq(verification.id, id));
}

export async function deleteEmailChangeVerification(userId: string) {
	await db
		.delete(verification)
		.where(eq(verification.identifier, emailChangeIdentifier(userId)));
}

export async function findTwoFactorByUserId(userId: string) {
	return db.query.twoFactor.findFirst({
		where: eq(twoFactor.userId, userId),
		columns: {
			id: true,
			createdAt: true,
			backupCodes: true,
		},
	});
}

export async function findTwoFactorRecordByUserId(userId: string) {
	return db.query.twoFactor.findFirst({
		where: eq(twoFactor.userId, userId),
	});
}

export async function updateTwoFactorFailureState(
	id: string,
	data: { failedVerificationCount: number; lockedUntil: Date | null },
) {
	await db
		.update(twoFactor)
		.set({
			failedVerificationCount: data.failedVerificationCount,
			lockedUntil: data.lockedUntil,
		})
		.where(eq(twoFactor.id, id));
}

export async function updateTwoFactorBackupCodes(
	id: string,
	backupCodes: string,
) {
	await db.update(twoFactor).set({ backupCodes }).where(eq(twoFactor.id, id));
}

function passwordResetOtpIdentifier(userId: string) {
	return `pwd-reset-otp:${userId}`;
}

function passwordResetDailyIdentifier(userId: string) {
	return `pwd-reset-daily:${userId}`;
}

function passwordResetTwoFactorIdentifier(tokenHash: string) {
	return `pwd-reset-2fa:${tokenHash}`;
}

function passwordResetTokenIdentifier(tokenHash: string) {
	return `pwd-reset-token:${tokenHash}`;
}

function passwordResetActiveTokenIdentifier(userId: string) {
	return `pwd-reset-active-token:${userId}`;
}

export async function upsertPasswordResetOtp(data: {
	id: string;
	userId: string;
	value: string;
	expiresAt: Date;
}) {
	const identifier = passwordResetOtpIdentifier(data.userId);
	await db.transaction(async (tx) => {
		await tx
			.delete(verification)
			.where(eq(verification.identifier, identifier));
		await tx.insert(verification).values({
			id: data.id,
			identifier,
			value: data.value,
			expiresAt: data.expiresAt,
		});
	});
}

export async function findPasswordResetOtp(userId: string) {
	return db.query.verification.findFirst({
		where: eq(verification.identifier, passwordResetOtpIdentifier(userId)),
	});
}

export async function deletePasswordResetOtp(userId: string) {
	await db
		.delete(verification)
		.where(eq(verification.identifier, passwordResetOtpIdentifier(userId)));
}

export async function findPasswordResetDailyCounter(userId: string) {
	return db.query.verification.findFirst({
		where: eq(verification.identifier, passwordResetDailyIdentifier(userId)),
	});
}

export async function upsertPasswordResetDailyCounter(data: {
	id: string;
	userId: string;
	value: string;
	expiresAt: Date;
}) {
	const identifier = passwordResetDailyIdentifier(data.userId);
	await db.transaction(async (tx) => {
		await tx
			.delete(verification)
			.where(eq(verification.identifier, identifier));
		await tx.insert(verification).values({
			id: data.id,
			identifier,
			value: data.value,
			expiresAt: data.expiresAt,
		});
	});
}

export async function createPasswordResetTwoFactorChallenge(data: {
	id: string;
	tokenHash: string;
	value: string;
	expiresAt: Date;
}) {
	const identifier = passwordResetTwoFactorIdentifier(data.tokenHash);
	await db.insert(verification).values({
		id: data.id,
		identifier,
		value: data.value,
		expiresAt: data.expiresAt,
	});
}

export async function findPasswordResetTwoFactorChallenge(tokenHash: string) {
	return db.query.verification.findFirst({
		where: eq(
			verification.identifier,
			passwordResetTwoFactorIdentifier(tokenHash),
		),
	});
}

export async function deletePasswordResetTwoFactorChallenge(tokenHash: string) {
	await db
		.delete(verification)
		.where(
			eq(verification.identifier, passwordResetTwoFactorIdentifier(tokenHash)),
		);
}

export async function createPasswordResetToken(data: {
	id: string;
	pointerId: string;
	userId: string;
	tokenHash: string;
	value: string;
	expiresAt: Date;
}) {
	const tokenIdentifier = passwordResetTokenIdentifier(data.tokenHash);
	const pointerIdentifier = passwordResetActiveTokenIdentifier(data.userId);

	await db.transaction(async (tx) => {
		const existingPointer = await tx.query.verification.findFirst({
			where: eq(verification.identifier, pointerIdentifier),
		});
		if (existingPointer) {
			await tx
				.delete(verification)
				.where(
					eq(
						verification.identifier,
						passwordResetTokenIdentifier(existingPointer.value),
					),
				);
			await tx
				.delete(verification)
				.where(eq(verification.identifier, pointerIdentifier));
		}

		await tx.insert(verification).values({
			id: data.id,
			identifier: tokenIdentifier,
			value: data.value,
			expiresAt: data.expiresAt,
		});
		await tx.insert(verification).values({
			id: data.pointerId,
			identifier: pointerIdentifier,
			value: data.tokenHash,
			expiresAt: data.expiresAt,
		});
	});
}

export async function findPasswordResetToken(tokenHash: string) {
	return db.query.verification.findFirst({
		where: eq(verification.identifier, passwordResetTokenIdentifier(tokenHash)),
	});
}

export async function deletePasswordResetToken(
	tokenHash: string,
	userId?: string,
) {
	await db.transaction(async (tx) => {
		await tx
			.delete(verification)
			.where(
				eq(verification.identifier, passwordResetTokenIdentifier(tokenHash)),
			);
		if (userId) {
			await tx
				.delete(verification)
				.where(
					eq(
						verification.identifier,
						passwordResetActiveTokenIdentifier(userId),
					),
				);
		}
	});
}

export async function disableUserTwoFactorKeepCurrentSession(
	userId: string,
	keepSessionId: string,
) {
	await db.transaction(async (tx) => {
		await tx.delete(twoFactor).where(eq(twoFactor.userId, userId));
		await tx
			.update(user)
			.set({ twoFactorEnabled: false })
			.where(eq(user.id, userId));
		await tx
			.delete(session)
			.where(and(eq(session.userId, userId), ne(session.id, keepSessionId)));
	});
}

export async function listPastSessionActivityForUser(
	userId: string,
	limit = 20,
) {
	return db
		.select({
			id: sessionActivity.id,
			ipAddress: sessionActivity.ipAddress,
			userAgent: sessionActivity.userAgent,
			loggedInAt: sessionActivity.loggedInAt,
			loggedOutAt: sessionActivity.loggedOutAt,
		})
		.from(sessionActivity)
		.where(
			and(
				eq(sessionActivity.userId, userId),
				isNotNull(sessionActivity.loggedOutAt),
			),
		)
		.orderBy(desc(sessionActivity.loggedOutAt))
		.limit(limit);
}
