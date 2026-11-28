import {
	createCipheriv,
	createDecipheriv,
	createHash,
	randomBytes,
} from "node:crypto";
import { getServerEnv } from "#/lib/env";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

function getEncryptionKey(): Buffer {
	const secret = getServerEnv().BETTER_AUTH_SECRET;
	return createHash("sha256")
		.update(`cherry-graph:temp-password:${secret}`)
		.digest();
}

export function encryptTemporaryPassword(plaintext: string): string {
	const key = getEncryptionKey();
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv(ALGORITHM, key, iv);
	const encrypted = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();
	return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptTemporaryPassword(ciphertext: string): string {
	const parts = ciphertext.split(":");
	if (parts.length !== 3) {
		throw new Error("INVALID_CIPHERTEXT");
	}
	const [ivB64, tagB64, dataB64] = parts;
	const key = getEncryptionKey();
	const iv = Buffer.from(ivB64, "base64");
	const tag = Buffer.from(tagB64, "base64");
	const encrypted = Buffer.from(dataB64, "base64");

	const decipher = createDecipheriv(ALGORITHM, key, iv);
	decipher.setAuthTag(tag);
	const decrypted = Buffer.concat([
		decipher.update(encrypted),
		decipher.final(),
	]);
	return decrypted.toString("utf8");
}

export function generateCompliantTemporaryPassword(): string {
	const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
	const lower = "abcdefghijkmnopqrstuvwxyz";
	const digits = "23456789";
	const special = "!@#$%^&*";
	const all = upper + lower + digits + special;

	const pick = (charset: string) =>
		charset[randomBytes(1)[0] % charset.length] ?? charset[0];

	const chars = [
		pick(upper),
		pick(lower),
		pick(digits),
		pick(special),
		...Array.from({ length: 12 }, () => pick(all)),
	];

	for (let i = chars.length - 1; i > 0; i--) {
		const j = randomBytes(1)[0] % (i + 1);
		[chars[i], chars[j]] = [chars[j], chars[i]];
	}

	return chars.join("");
}
