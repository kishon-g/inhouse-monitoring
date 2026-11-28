import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetServerEnvCache } from "#/lib/env";
import {
	assertEncryptedPayload,
	computeEmployeeBlindIndex,
	decryptEmployeeField,
	decryptOptionalEmployeeField,
	encryptEmployeeField,
	encryptOptionalEmployeeField,
	normalizeNationalIdForBlindIndex,
	normalizePhoneForBlindIndex,
} from "#/server/crypto/employee-cipher";
import {
	EmployeeEncryptionError,
	resetEmployeeKeyProvider,
} from "#/server/crypto/key-provider";

const KEY_1 = crypto.randomBytes(32).toString("base64");
const KEY_2 = crypto.randomBytes(32).toString("base64");

describe("employee-cipher (ADR-010)", () => {
	const originalEnv = { ...process.env };

	beforeEach(() => {
		resetServerEnvCache();
		resetEmployeeKeyProvider();
		process.env.NODE_ENV = "test";
		process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/testdb";
		process.env.BETTER_AUTH_SECRET = "test-secret";
		process.env.BETTER_AUTH_URL = "http://localhost:3000";
		process.env.EMPLOYEE_ENCRYPTION_KEYS = `k1:${KEY_1},k2:${KEY_2}`;
		process.env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID = "k1";
	});

	afterEach(() => {
		resetServerEnvCache();
		resetEmployeeKeyProvider();
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, originalEnv);
	});

	it("round-trips Unicode (English, Tamil, Sinhala) and optional null values", () => {
		const ctx = {
			organizationId: "org-1",
			table: "employee" as const,
			column: "address_street_1",
			recordId: "emp-1",
		};
		const value = "No. 42, காலி வீதி / ගාලු පාර, Colombo 03";
		const encrypted = encryptEmployeeField(value, ctx);

		expect(encrypted.startsWith("enc:v1:k1:")).toBe(true);
		expect(decryptEmployeeField(encrypted, ctx)).toBe(value);
		expect(encryptOptionalEmployeeField("   ", ctx)).toBeNull();
		expect(decryptOptionalEmployeeField(null, ctx)).toBeNull();
	});

	it("is IND-CPA non-deterministic (distinct IVs and ciphertexts for identical input)", () => {
		const ctx = {
			organizationId: "org-1",
			table: "employee" as const,
			column: "national_id",
			recordId: "emp-1",
		};
		const a = encryptEmployeeField("199012345678", ctx);
		const b = encryptEmployeeField("199012345678", ctx);

		expect(a).not.toBe(b);
		expect(decryptEmployeeField(a, ctx)).toBe("199012345678");
		expect(decryptEmployeeField(b, ctx)).toBe("199012345678");
	});

	it("rejects tampered ciphertext and mismatched tenant/record/column AAD", () => {
		const ctx = {
			organizationId: "org-1",
			table: "employee" as const,
			column: "national_id",
			recordId: "emp-1",
		};
		const encrypted = encryptEmployeeField("199012345678", ctx);

		// Cross-organization AAD swap fails
		expect(() =>
			decryptEmployeeField(encrypted, { ...ctx, organizationId: "org-2" }),
		).toThrow(EmployeeEncryptionError);

		// Cross-record AAD swap fails
		expect(() =>
			decryptEmployeeField(encrypted, { ...ctx, recordId: "emp-2" }),
		).toThrow(EmployeeEncryptionError);

		// Cross-column AAD swap fails
		expect(() =>
			decryptEmployeeField(encrypted, { ...ctx, column: "primary_phone" }),
		).toThrow(EmployeeEncryptionError);

		// Tampered payload fails
		const parts = encrypted.split(":");
		const tampered = `${parts.slice(0, 5).join(":")}:${parts[5]?.slice(0, -2)}AA`;
		expect(() => decryptEmployeeField(tampered, ctx)).toThrow(
			EmployeeEncryptionError,
		);
	});

	it("supports zero-downtime key rotation from k1 to k2", () => {
		const ctx = {
			organizationId: "org-1",
			table: "employee" as const,
			column: "primary_phone",
			recordId: "emp-9",
		};
		const encK1 = encryptEmployeeField("+94771234567", ctx);
		expect(encK1.startsWith("enc:v1:k1:")).toBe(true);

		process.env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID = "k2";
		resetServerEnvCache();

		// Old k1 ciphertext still decrypts cleanly
		expect(decryptEmployeeField(encK1, ctx)).toBe("+94771234567");
		// New writes encrypt with k2
		const encK2 = encryptEmployeeField("+94771234567", ctx);
		expect(encK2.startsWith("enc:v1:k2:")).toBe(true);
		expect(decryptEmployeeField(encK2, ctx)).toBe("+94771234567");
	});

	it("blocks double encryption and fails closed on plaintext persistence attempts", () => {
		const ctx = {
			organizationId: "org-1",
			table: "employee" as const,
			column: "national_id",
			recordId: "emp-1",
		};
		const encrypted = encryptEmployeeField("901234567V", ctx);

		expect(() => encryptEmployeeField(encrypted, ctx)).toThrow(
			/double-encrypt/i,
		);
		expect(() =>
			assertEncryptedPayload({
				nationalId: "901234567V",
			}),
		).toThrow(/unencrypted Tier-1 PII/i);
		expect(() =>
			assertEncryptedPayload({
				nationalId: encrypted,
				secondaryPhone: null,
			}),
		).not.toThrow();
	});

	it("computes deterministic tenant-scoped HMAC-SHA256 blind indexes", () => {
		const normNic = normalizeNationalIdForBlindIndex(" 901234567v ");
		const normPhone = normalizePhoneForBlindIndex("+94 77-123-4567");
		expect(normNic).toBe("901234567V");
		expect(normPhone).toBe("+94771234567");

		const hOrg1 = computeEmployeeBlindIndex(
			"org-1",
			"employee:national_id",
			normNic,
		);
		const hOrg1Repeat = computeEmployeeBlindIndex(
			"org-1",
			"employee:national_id",
			normNic,
		);
		const hOrg2 = computeEmployeeBlindIndex(
			"org-2",
			"employee:national_id",
			normNic,
		);

		expect(hOrg1).toHaveLength(64);
		expect(hOrg1).toBe(hOrg1Repeat);
		expect(hOrg1).not.toBe(hOrg2);
	});
});
