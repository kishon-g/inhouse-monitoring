import crypto from "node:crypto";
import { getServerEnv } from "#/lib/env";

if (typeof window !== "undefined") {
	throw new Error(
		"src/server/crypto/key-provider.ts must only be imported on the server.",
	);
}

const KEY_ID_PATTERN = /^[a-z0-9_-]{1,16}$/;
const HKDF_SALT = Buffer.from("inhouse-monitoring:employee-crypto:v1", "utf8");

export interface DerivedKeyMaterial {
	kid: string;
	dek: Buffer;
	bik: Buffer;
}

export interface EmployeeKeyProvider {
	getActiveKey(): DerivedKeyMaterial;
	getKeyById(kid: string): DerivedKeyMaterial;
}

export class EmployeeEncryptionError extends Error {
	readonly code:
		| "KEYRING_UNCONFIGURED"
		| "INVALID_KEYRING"
		| "UNKNOWN_KEY_ID"
		| "DOUBLE_ENCRYPTION_BLOCKED"
		| "PLAINTEXT_WRITE_BLOCKED"
		| "INVALID_CIPHERTEXT"
		| "DECRYPTION_FAILED";

	constructor(code: EmployeeEncryptionError["code"], message: string) {
		super(message);
		this.name = "EmployeeEncryptionError";
		this.code = code;
	}
}

function deriveSubkeys(kid: string, masterKey: Buffer): DerivedKeyMaterial {
	const dek = Buffer.from(
		crypto.hkdfSync(
			"sha256",
			masterKey,
			HKDF_SALT,
			Buffer.from(`inhouse-monitoring:employee:dek:v1:${kid}`, "utf8"),
			32,
		),
	);
	const bik = Buffer.from(
		crypto.hkdfSync(
			"sha256",
			masterKey,
			HKDF_SALT,
			Buffer.from(`inhouse-monitoring:employee:bik:v1:${kid}`, "utf8"),
			32,
		),
	);
	return { kid, dek, bik };
}

export function parseEmployeeEncryptionKeyring(
	rawKeys: string | undefined,
	activeKeyId: string | undefined,
): { activeKeyId: string; keys: Map<string, DerivedKeyMaterial> } {
	const trimmed = rawKeys?.trim();
	if (!trimmed) {
		throw new EmployeeEncryptionError(
			"KEYRING_UNCONFIGURED",
			"EMPLOYEE_ENCRYPTION_KEYS is not configured in the server environment.",
		);
	}

	const keys = new Map<string, DerivedKeyMaterial>();
	let firstKid: string | undefined;

	for (const entry of trimmed
		.split(",")
		.map((part) => part.trim())
		.filter(Boolean)) {
		const sepIdx = entry.indexOf(":");
		if (sepIdx <= 0) {
			throw new EmployeeEncryptionError(
				"INVALID_KEYRING",
				"EMPLOYEE_ENCRYPTION_KEYS entries must use <kid>:<base64-32-byte-key> format.",
			);
		}
		const kid = entry.slice(0, sepIdx).trim();
		const b64 = entry.slice(sepIdx + 1).trim();
		if (!KEY_ID_PATTERN.test(kid)) {
			throw new EmployeeEncryptionError(
				"INVALID_KEYRING",
				`Invalid encryption key id '${kid}'.`,
			);
		}
		const masterKey = Buffer.from(b64, "base64");
		if (masterKey.length !== 32) {
			throw new EmployeeEncryptionError(
				"INVALID_KEYRING",
				`Encryption key '${kid}' must decode to 32 bytes (256 bits).`,
			);
		}
		if (!firstKid) {
			firstKid = kid;
		}
		keys.set(kid, deriveSubkeys(kid, masterKey));
	}

	if (keys.size === 0 || !firstKid) {
		throw new EmployeeEncryptionError(
			"INVALID_KEYRING",
			"EMPLOYEE_ENCRYPTION_KEYS must contain at least one valid 256-bit key.",
		);
	}

	const resolvedActiveKid = activeKeyId?.trim() || firstKid;
	if (!keys.has(resolvedActiveKid)) {
		throw new EmployeeEncryptionError(
			"UNKNOWN_KEY_ID",
			`Active key id '${resolvedActiveKid}' not found in EMPLOYEE_ENCRYPTION_KEYS.`,
		);
	}

	return { activeKeyId: resolvedActiveKid, keys };
}

export function createEnvEmployeeKeyProvider(): EmployeeKeyProvider {
	let cached: {
		rawKeys: string | undefined;
		activeKeyId: string | undefined;
		parsed: { activeKeyId: string; keys: Map<string, DerivedKeyMaterial> };
	} | null = null;

	function load() {
		const env = getServerEnv();
		if (
			cached &&
			cached.rawKeys === env.EMPLOYEE_ENCRYPTION_KEYS &&
			cached.activeKeyId === env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID
		) {
			return cached.parsed;
		}
		const parsed = parseEmployeeEncryptionKeyring(
			env.EMPLOYEE_ENCRYPTION_KEYS,
			env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID,
		);
		cached = {
			rawKeys: env.EMPLOYEE_ENCRYPTION_KEYS,
			activeKeyId: env.EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID,
			parsed,
		};
		return parsed;
	}

	return {
		getActiveKey() {
			const { activeKeyId, keys } = load();
			const key = keys.get(activeKeyId);
			if (!key) {
				throw new EmployeeEncryptionError(
					"UNKNOWN_KEY_ID",
					`Active key '${activeKeyId}' not found.`,
				);
			}
			return key;
		},
		getKeyById(kid: string) {
			const { keys } = load();
			const key = keys.get(kid);
			if (!key) {
				throw new EmployeeEncryptionError(
					"UNKNOWN_KEY_ID",
					`Encryption key '${kid}' not found in keyring.`,
				);
			}
			return key;
		},
	};
}

let activeProvider: EmployeeKeyProvider = createEnvEmployeeKeyProvider();

export function getEmployeeKeyProvider(): EmployeeKeyProvider {
	return activeProvider;
}

export function setEmployeeKeyProvider(provider: EmployeeKeyProvider): void {
	activeProvider = provider;
}

export function resetEmployeeKeyProvider(): void {
	activeProvider = createEnvEmployeeKeyProvider();
}
