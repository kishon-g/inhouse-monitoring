import { createHash, createHmac } from "node:crypto";
import { reportServerError } from "#/integrations/rollbar/server";
import type {
	StorageProvider,
	UploadObjectInput,
	UploadObjectResult,
} from "#/integrations/storage/types";

interface R2Config {
	accountId: string;
	accessKeyId: string;
	secretAccessKey: string;
	bucketName: string;
}

const REGION = "auto";
const SERVICE = "s3";

function sha256Hex(data: Uint8Array | string): string {
	return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(
	key: Buffer | string,
	data: string,
	encoding?: "hex",
): Buffer | string {
	const hmac = createHmac("sha256", key).update(data);
	return encoding ? hmac.digest(encoding) : hmac.digest();
}

function getSigningKey(
	secretAccessKey: string,
	dateStamp: string,
	region: string,
	service: string,
): Buffer {
	const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp) as Buffer;
	const kRegion = hmacSha256(kDate, region) as Buffer;
	const kService = hmacSha256(kRegion, service) as Buffer;
	return hmacSha256(kService, "aws4_request") as Buffer;
}

function encodeRfc3986(value: string): string {
	return encodeURIComponent(value).replace(
		/[!'()*]/g,
		(char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
	);
}

function encodeKeyPath(key: string): string {
	return key
		.replace(/^\/+/, "")
		.split("/")
		.map((segment) => encodeRfc3986(segment))
		.join("/");
}

function formatAmzDates(now: Date): { amzDate: string; dateStamp: string } {
	const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
	return {
		amzDate: iso,
		dateStamp: iso.slice(0, 8),
	};
}

export class R2StorageProvider implements StorageProvider {
	readonly name = "cloudflare-r2";
	private readonly config: R2Config;
	private readonly host: string;

	constructor(config: R2Config) {
		this.config = config;
		this.host = `${config.accountId}.r2.cloudflarestorage.com`;
	}

	private getCanonicalUri(key: string): string {
		return `/${encodeRfc3986(this.config.bucketName)}/${encodeKeyPath(key)}`;
	}

	private buildSignedHeaders(params: {
		method: "PUT" | "DELETE";
		canonicalUri: string;
		payloadHash: string;
		contentType?: string;
	}): Record<string, string> {
		const { amzDate, dateStamp } = formatAmzDates(new Date());
		const headers: Record<string, string> = {
			host: this.host,
			"x-amz-content-sha256": params.payloadHash,
			"x-amz-date": amzDate,
		};
		if (params.contentType) {
			headers["content-type"] = params.contentType;
		}

		const sortedKeys = Object.keys(headers).sort();
		const canonicalHeaders = `${sortedKeys
			.map((key) => `${key}:${headers[key]}`)
			.join("\n")}\n`;
		const signedHeaders = sortedKeys.join(";");

		const canonicalRequest = [
			params.method,
			params.canonicalUri,
			"",
			canonicalHeaders,
			signedHeaders,
			params.payloadHash,
		].join("\n");

		const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
		const stringToSign = [
			"AWS4-HMAC-SHA256",
			amzDate,
			credentialScope,
			sha256Hex(canonicalRequest),
		].join("\n");

		const signingKey = getSigningKey(
			this.config.secretAccessKey,
			dateStamp,
			REGION,
			SERVICE,
		);
		const signature = hmacSha256(signingKey, stringToSign, "hex") as string;

		return {
			...headers,
			Authorization: `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
		};
	}

	async uploadObject(input: UploadObjectInput): Promise<UploadObjectResult> {
		const canonicalUri = this.getCanonicalUri(input.key);
		const payloadHash = sha256Hex(input.body);
		const headers = this.buildSignedHeaders({
			method: "PUT",
			canonicalUri,
			payloadHash,
			contentType: input.contentType,
		});

		const response = await fetch(`https://${this.host}${canonicalUri}`, {
			method: "PUT",
			headers,
			body: Buffer.from(input.body),
		});

		if (!response.ok) {
			const errorText = await response.text().catch(() => "");
			const error = new Error(
				`R2 upload failed (${response.status}): ${errorText || response.statusText}`,
			);
			reportServerError(error, {
				provider: "cloudflare-r2",
				operation: "uploadObject",
				status: response.status,
			});
			throw error;
		}

		return {
			key: input.key,
			sizeBytes: input.body.byteLength,
			contentType: input.contentType,
		};
	}

	async deleteObject(key: string): Promise<void> {
		const canonicalUri = this.getCanonicalUri(key);
		const payloadHash = sha256Hex("");
		const headers = this.buildSignedHeaders({
			method: "DELETE",
			canonicalUri,
			payloadHash,
		});

		const response = await fetch(`https://${this.host}${canonicalUri}`, {
			method: "DELETE",
			headers,
		});

		if (!response.ok && response.status !== 404) {
			const errorText = await response.text().catch(() => "");
			const error = new Error(
				`R2 delete failed (${response.status}): ${errorText || response.statusText}`,
			);
			reportServerError(error, {
				provider: "cloudflare-r2",
				operation: "deleteObject",
				status: response.status,
			});
			throw error;
		}
	}

	async getObject(key: string): Promise<Uint8Array | null> {
		const url = await this.getPresignedUrl(key, 300);
		const response = await fetch(url);
		if (response.status === 404) {
			return null;
		}
		if (!response.ok) {
			const error = new Error(`R2 get failed (${response.status})`);
			reportServerError(error, {
				provider: "cloudflare-r2",
				operation: "getObject",
				status: response.status,
			});
			throw error;
		}
		return new Uint8Array(await response.arrayBuffer());
	}

	async getPresignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
		const canonicalUri = this.getCanonicalUri(key);
		const { amzDate, dateStamp } = formatAmzDates(new Date());
		const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
		const credential = `${this.config.accessKeyId}/${credentialScope}`;

		const queryParams: Record<string, string> = {
			"X-Amz-Algorithm": "AWS4-HMAC-SHA256",
			"X-Amz-Credential": credential,
			"X-Amz-Date": amzDate,
			"X-Amz-Expires": String(Math.max(60, Math.min(3600, expiresInSeconds))),
			"X-Amz-SignedHeaders": "host",
		};

		const canonicalQuery = Object.keys(queryParams)
			.sort()
			.map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(queryParams[k])}`)
			.join("&");

		const canonicalRequest = [
			"GET",
			canonicalUri,
			canonicalQuery,
			`host:${this.host}\n`,
			"host",
			"UNSIGNED-PAYLOAD",
		].join("\n");

		const stringToSign = [
			"AWS4-HMAC-SHA256",
			amzDate,
			credentialScope,
			sha256Hex(canonicalRequest),
		].join("\n");

		const signingKey = getSigningKey(
			this.config.secretAccessKey,
			dateStamp,
			REGION,
			SERVICE,
		);
		const signature = hmacSha256(signingKey, stringToSign, "hex") as string;

		return `https://${this.host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
	}
}
