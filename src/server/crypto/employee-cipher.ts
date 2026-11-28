import crypto from "node:crypto";
import {
	EmployeeEncryptionError,
	type EmployeeKeyProvider,
	getEmployeeKeyProvider,
} from "#/server/crypto/key-provider";

if (typeof window !== "undefined") {
	throw new Error(
		"src/server/crypto/employee-cipher.ts must only be imported on the server.",
	);
}

export type EncryptedString = string & {
	readonly __brand: "EncryptedString";
};

export interface EmployeeAadContext {
	organizationId: string;
	table: "employee" | "employee_attachment";
	column: string;
	recordId: string;
}

const ENVELOPE_PREFIX_REGEX = /^enc:v\d+:/;
const ENVELOPE_FULL_REGEX =
	/^enc:v1:([a-z0-9_-]{1,16}):([A-Za-z0-9_-]+):([A-Za-z0-9_-]+):([A-Za-z0-9_-]*)$/;

function buildAad(ctx: EmployeeAadContext): Buffer {
	return Buffer.from(
		`inhouse-monitoring:v1:${ctx.organizationId}:${ctx.table}:${ctx.column}:${ctx.recordId}`,
		"utf8",
	);
}

export function isEncryptedEnvelope(value: string): value is EncryptedString {
	return ENVELOPE_FULL_REGEX.test(value);
}

export function assertEncryptedValue(
	value: string | null | undefined,
	fieldName: string,
): void {
	if (value === null || value === undefined) {
		return;
	}
	if (!isEncryptedEnvelope(value)) {
		throw new EmployeeEncryptionError(
			"PLAINTEXT_WRITE_BLOCKED",
			`Refusing to persist unencrypted Tier-1 PII for field '${fieldName}'.`,
		);
	}
}

export function assertEncryptedPayload(
	payload: Record<string, string | null | undefined>,
): void {
	for (const [field, value] of Object.entries(payload)) {
		assertEncryptedValue(value, field);
	}
}

export function encryptEmployeeField(
	plaintext: string,
	ctx: EmployeeAadContext,
	provider: EmployeeKeyProvider = getEmployeeKeyProvider(),
): EncryptedString {
	if (ENVELOPE_PREFIX_REGEX.test(plaintext)) {
		throw new EmployeeEncryptionError(
			"DOUBLE_ENCRYPTION_BLOCKED",
			`Refusing to double-encrypt value for '${ctx.table}.${ctx.column}'.`,
		);
	}

	const { kid, dek } = provider.getActiveKey();
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv("aes-256-gcm", dek, iv);
	cipher.setAAD(buildAad(ctx));

	const ciphertext = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();

	return `enc:v1:${kid}:${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}` as EncryptedString;
}

export function encryptOptionalEmployeeField(
	plaintext: string | null | undefined,
	ctx: EmployeeAadContext,
	provider: EmployeeKeyProvider = getEmployeeKeyProvider(),
): EncryptedString | null {
	if (plaintext === null || plaintext === undefined) {
		return null;
	}
	const trimmed = plaintext.trim();
	if (trimmed.length === 0) {
		return null;
	}
	return encryptEmployeeField(trimmed, ctx, provider);
}

export function decryptEmployeeField(
	envelope: string,
	ctx: EmployeeAadContext,
	provider: EmployeeKeyProvider = getEmployeeKeyProvider(),
): string {
	const match = ENVELOPE_FULL_REGEX.exec(envelope);
	if (!match) {
		throw new EmployeeEncryptionError(
			"INVALID_CIPHERTEXT",
			`Invalid ciphertext envelope for '${ctx.table}.${ctx.column}' (${ctx.recordId}).`,
		);
	}

	const [, kid, ivB64, tagB64, ctB64] = match;
	const { dek } = provider.getKeyById(kid);

	try {
		const iv = Buffer.from(ivB64, "base64url");
		const tag = Buffer.from(tagB64, "base64url");
		const ciphertext = Buffer.from(ctB64, "base64url");

		if (iv.length !== 12 || tag.length !== 16) {
			throw new Error("Invalid IV or auth tag length");
		}

		const decipher = crypto.createDecipheriv("aes-256-gcm", dek, iv);
		decipher.setAAD(buildAad(ctx));
		decipher.setAuthTag(tag);

		const plaintext = Buffer.concat([
			decipher.update(ciphertext),
			decipher.final(),
		]);
		return plaintext.toString("utf8");
	} catch {
		throw new EmployeeEncryptionError(
			"DECRYPTION_FAILED",
			`Failed to decrypt '${ctx.table}.${ctx.column}' (${ctx.recordId}) with key '${kid}'.`,
		);
	}
}

export function decryptOptionalEmployeeField(
	envelope: string | null | undefined,
	ctx: EmployeeAadContext,
	provider: EmployeeKeyProvider = getEmployeeKeyProvider(),
): string | null {
	if (envelope === null || envelope === undefined) {
		return null;
	}
	return decryptEmployeeField(envelope, ctx, provider);
}

export function normalizeNationalIdForBlindIndex(value: string): string {
	return value.trim().toUpperCase();
}

export function normalizePhoneForBlindIndex(value: string): string {
	return value.replace(/[\s\-()]/g, "").trim();
}

export function computeEmployeeBlindIndex(
	organizationId: string,
	domain: "employee:national_id" | "employee:primary_phone",
	normalizedValue: string,
	provider: EmployeeKeyProvider = getEmployeeKeyProvider(),
): string {
	const { bik } = provider.getActiveKey();
	return crypto
		.createHmac("sha256", bik)
		.update(`${organizationId}:${domain}:${normalizedValue}`, "utf8")
		.digest("hex");
}
