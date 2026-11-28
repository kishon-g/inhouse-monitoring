import { dash } from "@better-auth/infra";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { generateRandomString } from "better-auth/crypto";
import { twoFactor } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "#/db/index";
import * as schema from "#/db/schema";
import { getServerEnv } from "#/lib/env";
import { recordAuditLog } from "#/server/audit/audit.service";
import { sendTwoFactorOtpEmail } from "#/server/email/email.service";

const env = getServerEnv();

export const auth = betterAuth({
	appName: "Inhouse Monitoring",
	baseURL: env.BETTER_AUTH_URL,
	secret: env.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, {
		provider: "pg",
		schema,
	}),
	emailAndPassword: {
		enabled: true,
		disableSignUp: true,
	},
	user: {
		additionalFields: {
			role: {
				type: ["SUPER_ADMIN", "ADMIN", "USER"] as const,
				required: true,
				defaultValue: "USER",
				input: false,
			},
			status: {
				type: ["ACTIVE", "SUSPENDED"] as const,
				required: true,
				defaultValue: "ACTIVE",
				input: false,
			},
			firstName: {
				type: "string",
				required: false,
				defaultValue: "",
				input: true,
			},
			lastName: {
				type: "string",
				required: false,
				defaultValue: "",
				input: true,
			},
			mustChangePassword: {
				type: "boolean",
				required: false,
				defaultValue: false,
				input: false,
			},
			organizationId: {
				type: "string",
				required: false,
				input: false,
			},
		},
	},
	databaseHooks: {
		session: {
			create: {
				after: async (createdSession) => {
					try {
						await db.insert(schema.sessionActivity).values({
							id: generateRandomString(32),
							sessionId: createdSession.id,
							userId: createdSession.userId,
							ipAddress: createdSession.ipAddress ?? null,
							userAgent: createdSession.userAgent ?? null,
							loggedInAt: createdSession.createdAt ?? new Date(),
						});
					} catch {
						// Do not block sign-in if activity logging fails
					}
					try {
						await recordAuditLog({
							actorId: createdSession.userId,
							action: "auth.login",
							resource: "session",
							resourceId: createdSession.id,
							ipAddress: createdSession.ipAddress ?? null,
							userAgent: createdSession.userAgent ?? null,
						});
					} catch {
						// Do not block sign-in if audit logging fails
					}
				},
			},
			delete: {
				after: async (deletedSession) => {
					try {
						await db
							.update(schema.sessionActivity)
							.set({ loggedOutAt: new Date() })
							.where(
								and(
									eq(schema.sessionActivity.sessionId, deletedSession.id),
									isNull(schema.sessionActivity.loggedOutAt),
								),
							);
					} catch {
						// Do not block sign-out if activity logging fails
					}
					try {
						await recordAuditLog({
							actorId: deletedSession.userId,
							action: "auth.logout",
							resource: "session",
							resourceId: deletedSession.id,
							ipAddress: deletedSession.ipAddress ?? null,
							userAgent: deletedSession.userAgent ?? null,
						});
					} catch {
						// Do not block sign-out if audit logging fails
					}
				},
			},
		},
	},
	rateLimit: {
		enabled: true,
		window: 60,
		max: 100,
		customRules: {
			"/sign-in/email": {
				window: 60,
				max: 5,
			},
			"/two-factor/send-otp": {
				window: 60,
				max: 3,
			},
			"/two-factor/verify-otp": {
				window: 60,
				max: 5,
			},
			"/two-factor/verify-totp": {
				window: 60,
				max: 5,
			},
		},
	},
	plugins: [
		twoFactor({
			issuer: "Inhouse Monitoring",
			totpOptions: {
				digits: 6,
				period: 30,
			},
			backupCodeOptions: {
				amount: 8,
			},
			otpOptions: {
				period: 5,
				digits: 6,
				allowedAttempts: 5,
				storeOTP: "hashed",
				async sendOTP({ user, otp }) {
					await sendTwoFactorOtpEmail({
						toEmail: user.email,
						toName: user.name,
						otp,
						expiresInMinutes: 5,
					});
				},
			},
			accountLockout: {
				enabled: true,
				maxFailedAttempts: 10,
				durationSeconds: 900,
			},
		}),
		dash(),
		tanstackStartCookies(),
	],
});

export type Auth = typeof auth;
export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = AuthSession["user"];
