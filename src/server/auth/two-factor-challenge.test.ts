import { describe, expect, it } from "vitest";
import { verifySignedTwoFactorCookie } from "#/server/auth/two-factor-challenge";

async function signCookieValue(value: string, secret: string): Promise<string> {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const signature = await crypto.subtle.sign(
		"HMAC",
		key,
		encoder.encode(value),
	);
	const base64Signature = btoa(
		String.fromCharCode(...new Uint8Array(signature)),
	);
	return `${value}.${base64Signature}`;
}

describe("verifySignedTwoFactorCookie", () => {
	const secret = "test-better-auth-secret-value-1234567890";

	it("returns the verified 2FA identifier for a validly signed cookie", async () => {
		const identifier = "2fa-AbCdEfGhIjKlMnOpQrSt";
		const signed = await signCookieValue(identifier, secret);

		await expect(verifySignedTwoFactorCookie(signed, secret)).resolves.toBe(
			identifier,
		);
	});

	it("rejects cookies signed with a different secret", async () => {
		const signed = await signCookieValue(
			"2fa-AbCdEfGhIjKlMnOpQrSt",
			"wrong-secret",
		);

		await expect(
			verifySignedTwoFactorCookie(signed, secret),
		).resolves.toBeNull();
	});

	it("rejects tampered cookie values", async () => {
		const signed = await signCookieValue("2fa-AbCdEfGhIjKlMnOpQrSt", secret);
		const tampered = signed.replace("AbCd", "XXXX");

		await expect(
			verifySignedTwoFactorCookie(tampered, secret),
		).resolves.toBeNull();
	});

	it("rejects identifiers that do not have the 2fa- prefix", async () => {
		const signed = await signCookieValue("session-token-value", secret);

		await expect(
			verifySignedTwoFactorCookie(signed, secret),
		).resolves.toBeNull();
	});

	it("rejects malformed values without a valid signature separator", async () => {
		await expect(
			verifySignedTwoFactorCookie("2fa-no-signature", secret),
		).resolves.toBeNull();
		await expect(
			verifySignedTwoFactorCookie("2fa-short.abc=", secret),
		).resolves.toBeNull();
	});
});
