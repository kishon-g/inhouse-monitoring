import { describe, expect, it, vi } from "vitest";

vi.mock("#/lib/env", () => ({
	getServerEnv: () => ({
		BETTER_AUTH_SECRET: "test-secret-for-aes-256-gcm-temp-password-cipher",
	}),
}));

import {
	decryptTemporaryPassword,
	encryptTemporaryPassword,
	generateCompliantTemporaryPassword,
} from "#/server/crypto/temp-password-cipher";

describe("AES-256-GCM temporary password cipher (ADR-006)", () => {
	it("encrypts and decrypts temporary passwords with random IVs", () => {
		const plaintext = "TempPass!2026#Secure";
		const first = encryptTemporaryPassword(plaintext);
		const second = encryptTemporaryPassword(plaintext);

		expect(first).not.toBe(plaintext);
		expect(first.split(":")).toHaveLength(3);
		expect(first).not.toBe(second);
		expect(decryptTemporaryPassword(first)).toBe(plaintext);
		expect(decryptTemporaryPassword(second)).toBe(plaintext);
	});

	it("rejects malformed or tampered ciphertext", () => {
		expect(() => decryptTemporaryPassword("not-valid-format")).toThrow(
			"INVALID_CIPHERTEXT",
		);
		expect(() => decryptTemporaryPassword("only:two")).toThrow(
			"INVALID_CIPHERTEXT",
		);

		const encrypted = encryptTemporaryPassword("SecretPass!99");
		const [iv, tag, data] = encrypted.split(":");
		const tamperedData = Buffer.from(data, "base64");
		tamperedData[0] = (tamperedData[0] ?? 0) ^ 0xff;
		const tampered = `${iv}:${tag}:${tamperedData.toString("base64")}`;

		expect(() => decryptTemporaryPassword(tampered)).toThrow();
	});

	it("generates 16-character passwords meeting all complexity requirements", () => {
		for (let i = 0; i < 10; i++) {
			const pw = generateCompliantTemporaryPassword();
			expect(pw).toHaveLength(16);
			expect(pw).toMatch(/[A-Z]/);
			expect(pw).toMatch(/[a-z]/);
			expect(pw).toMatch(/\d/);
			expect(pw).toMatch(/[^A-Za-z0-9]/);
		}
	});
});
