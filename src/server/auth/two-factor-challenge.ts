import { deleteCookie, getRequestHeaders } from "@tanstack/react-start/server";
import { parseCookies } from "better-auth/cookies";
import { and, eq, gt, inArray } from "drizzle-orm";
import { db } from "#/db/index";
import { twoFactor, user, verification } from "#/db/schema";
import { getServerEnv } from "#/lib/env";

const TWO_FACTOR_COOKIE_BASE_NAME = "better-auth.two_factor";
const SECURE_TWO_FACTOR_COOKIE_NAME = `__Secure-${TWO_FACTOR_COOKIE_BASE_NAME}`;
const TWO_FACTOR_IDENTIFIER_PREFIX = "2fa-";
const HMAC_ALGORITHM = { name: "HMAC", hash: "SHA-256" } as const;

export interface PendingTwoFactorUser {
	name: string;
	firstName: string;
	email: string;
	image: string | null;
	hasAuthenticator: boolean;
}

function getTwoFactorCookieName(baseUrl: string): string {
	return baseUrl.startsWith("https://")
		? SECURE_TWO_FACTOR_COOKIE_NAME
		: TWO_FACTOR_COOKIE_BASE_NAME;
}

export async function verifySignedTwoFactorCookie(
	rawValue: string,
	secret: string,
): Promise<string | null> {
	const signatureStartPos = rawValue.lastIndexOf(".");
	if (signatureStartPos < 1) {
		return null;
	}

	const signedValue = rawValue.substring(0, signatureStartPos);
	const base64Signature = rawValue.substring(signatureStartPos + 1);

	if (
		!signedValue.startsWith(TWO_FACTOR_IDENTIFIER_PREFIX) ||
		base64Signature.length !== 44 ||
		!base64Signature.endsWith("=")
	) {
		return null;
	}

	try {
		const encoder = new TextEncoder();
		const cryptoKey = await crypto.subtle.importKey(
			"raw",
			encoder.encode(secret),
			HMAC_ALGORITHM,
			false,
			["verify"],
		);

		const signatureBinStr = atob(base64Signature);
		const signatureBytes = new Uint8Array(signatureBinStr.length);
		for (let i = 0; i < signatureBinStr.length; i++) {
			signatureBytes[i] = signatureBinStr.charCodeAt(i);
		}

		const isValid = await crypto.subtle.verify(
			HMAC_ALGORITHM,
			cryptoKey,
			signatureBytes,
			encoder.encode(signedValue),
		);

		return isValid ? signedValue : null;
	} catch {
		return null;
	}
}

async function resolveVerifiedTwoFactorIdentifier(): Promise<{
	identifier: string | null;
	cookieName: string;
	isSecure: boolean;
}> {
	const env = getServerEnv();
	const isSecure = env.BETTER_AUTH_URL.startsWith("https://");
	const cookieName = getTwoFactorCookieName(env.BETTER_AUTH_URL);

	const headers = getRequestHeaders();
	const cookieHeader = headers.get("cookie");
	if (!cookieHeader) {
		return { identifier: null, cookieName, isSecure };
	}

	const cookies = parseCookies(cookieHeader);
	const rawValue = cookies.get(cookieName);
	if (!rawValue) {
		return { identifier: null, cookieName, isSecure };
	}

	const identifier = await verifySignedTwoFactorCookie(
		rawValue,
		env.BETTER_AUTH_SECRET,
	);
	return { identifier, cookieName, isSecure };
}

export async function getPendingTwoFactorChallenge(): Promise<PendingTwoFactorUser | null> {
	const { identifier } = await resolveVerifiedTwoFactorIdentifier();
	if (!identifier) {
		return null;
	}

	const [verificationRow] = await db
		.select({
			value: verification.value,
			expiresAt: verification.expiresAt,
		})
		.from(verification)
		.where(
			and(
				eq(verification.identifier, identifier),
				gt(verification.expiresAt, new Date()),
			),
		)
		.limit(1);

	if (!verificationRow) {
		return null;
	}

	const [accountUser] = await db
		.select({
			name: user.name,
			firstName: user.firstName,
			email: user.email,
			image: user.image,
			status: user.status,
			twoFactorEnabled: user.twoFactorEnabled,
		})
		.from(user)
		.where(eq(user.id, verificationRow.value))
		.limit(1);

	if (
		!accountUser ||
		accountUser.status !== "ACTIVE" ||
		!accountUser.twoFactorEnabled
	) {
		return null;
	}

	const [totpRow] = await db
		.select({ id: twoFactor.id, verified: twoFactor.verified })
		.from(twoFactor)
		.where(eq(twoFactor.userId, verificationRow.value))
		.limit(1);

	return {
		name: accountUser.name,
		firstName: accountUser.firstName,
		email: accountUser.email,
		image: accountUser.image ?? null,
		hasAuthenticator: Boolean(totpRow && totpRow.verified !== false),
	};
}

export async function hasVerifiedAuthenticatorForUser(
	userId: string,
): Promise<{ hasAuthenticator: boolean }> {
	const [totpRow] = await db
		.select({ id: twoFactor.id, verified: twoFactor.verified })
		.from(twoFactor)
		.where(eq(twoFactor.userId, userId))
		.limit(1);

	return {
		hasAuthenticator: Boolean(totpRow && totpRow.verified !== false),
	};
}

export async function skipAuthenticatorSetupForUser(
	userId: string,
): Promise<{ skipped: true }> {
	await db
		.delete(twoFactor)
		.where(and(eq(twoFactor.userId, userId), eq(twoFactor.verified, false)));

	await db
		.update(user)
		.set({ twoFactorEnabled: true })
		.where(eq(user.id, userId));

	return { skipped: true };
}

export async function cancelPendingTwoFactorChallenge(): Promise<{
	cancelled: true;
}> {
	const { identifier, cookieName, isSecure } =
		await resolveVerifiedTwoFactorIdentifier();

	if (identifier) {
		await db
			.delete(verification)
			.where(
				inArray(verification.identifier, [
					identifier,
					`2fa-attempts-${identifier}`,
				]),
			);
	}

	deleteCookie(cookieName, {
		path: "/",
		httpOnly: true,
		sameSite: "lax",
		secure: isSecure,
	});

	return { cancelled: true };
}
