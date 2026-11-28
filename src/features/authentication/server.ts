import { createServerFn } from "@tanstack/react-start";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { recordAuditLog } from "#/server/audit/audit.service";
import { AuthError, getServerSession } from "#/server/auth/guards";
import {
	cancelPendingTwoFactorChallenge,
	getPendingTwoFactorChallenge,
	hasVerifiedAuthenticatorForUser,
	skipAuthenticatorSetupForUser,
} from "#/server/auth/two-factor-challenge";
import {
	deleteAllSessionsForUser,
	updateUserPasswordHash,
} from "#/server/repositories/user.repository";
import {
	completePasswordReset,
	requestPasswordResetOtp,
	validatePasswordResetToken,
	verifyPasswordResetOtp,
	verifyPasswordResetTwoFactor,
} from "#/server/services/password-recovery.service";

const strongPasswordSchema = z
	.string()
	.min(12)
	.max(128)
	.regex(/[A-Z]/)
	.regex(/[a-z]/)
	.regex(/\d/)
	.regex(/[^A-Za-z0-9]/);

export const getSessionFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getServerSession();
	},
);

export const getPendingTwoFactorChallengeFn = createServerFn({
	method: "GET",
}).handler(async () => {
	return getPendingTwoFactorChallenge();
});

export const cancelPendingTwoFactorChallengeFn = createServerFn({
	method: "POST",
}).handler(async () => {
	return cancelPendingTwoFactorChallenge();
});

export const hasVerifiedAuthenticatorFn = createServerFn({
	method: "GET",
}).handler(async () => {
	const session = await getServerSession();
	if (!session) {
		return { hasAuthenticator: false };
	}
	return hasVerifiedAuthenticatorForUser(session.user.id);
});

export const skipAuthenticatorSetupFn = createServerFn({
	method: "POST",
}).handler(async () => {
	const session = await getServerSession();
	if (!session) {
		throw new AuthError("Authentication required", 401);
	}
	const result = await skipAuthenticatorSetupForUser(session.user.id);
	try {
		await recordAuditLog({
			actorId: session.user.id,
			action: "user.two_factor.authenticator_skipped",
			resource: "two_factor",
			resourceId: session.user.id,
		});
	} catch {
		// Do not block onboarding completion if audit logging fails
	}
	return result;
});

export const requestPasswordResetOtpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			email: z.email(),
			isResend: z.boolean().optional(),
		}),
	)
	.handler(async ({ data }) => {
		return requestPasswordResetOtp(data);
	});

export const verifyPasswordResetOtpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			email: z.email(),
			otp: z
				.string()
				.trim()
				.regex(/^\d{6}$/),
		}),
	)
	.handler(async ({ data }) => {
		return verifyPasswordResetOtp(data);
	});

export const verifyPasswordResetTwoFactorFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			challengeToken: z.string().min(1),
			method: z.enum(["totp", "backup_code"]),
			code: z.string().trim().min(1).max(32),
		}),
	)
	.handler(async ({ data }) => {
		return verifyPasswordResetTwoFactor(data);
	});

export const validatePasswordResetTokenFn = createServerFn({ method: "GET" })
	.validator(z.object({ token: z.string().min(1) }))
	.handler(async ({ data }) => {
		return validatePasswordResetToken(data.token);
	});

export const completePasswordResetFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			token: z.string().min(1),
			newPassword: strongPasswordSchema,
		}),
	)
	.handler(async ({ data }) => {
		return completePasswordReset(data);
	});

export const completeInitialPasswordChangeFn = createServerFn({
	method: "POST",
})
	.validator(
		z.object({
			newPassword: strongPasswordSchema,
		}),
	)
	.handler(async ({ data }) => {
		const session = await getServerSession();
		if (!session) {
			throw new AuthError("Authentication required", 401);
		}
		if (!session.user.mustChangePassword) {
			throw new AuthError("PASSWORD_CHANGE_NOT_REQUIRED", 403);
		}

		const newHash = await hashPassword(data.newPassword);
		await updateUserPasswordHash(session.user.id, newHash);
		await deleteAllSessionsForUser(session.user.id);

		try {
			await recordAuditLog({
				actorId: session.user.id,
				action: "user.password.initial_changed",
				resource: "user",
				resourceId: session.user.id,
			});
		} catch {
			// Do not block activation if audit logging fails
		}

		return { success: true };
	});
