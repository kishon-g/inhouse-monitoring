import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { reportServerError } from "#/integrations/rollbar/server";
import type {
	StorageProvider,
	UploadObjectInput,
	UploadObjectResult,
} from "#/integrations/storage/types";

export class NeonStorageProvider implements StorageProvider {
	readonly name = "neon-object-storage";
	private readonly files: Files;

	constructor(bucket = "uploads") {
		this.files = new Files({
			adapter: neon({ bucket }),
		});
	}

	async uploadObject(input: UploadObjectInput): Promise<UploadObjectResult> {
		await this.files.upload(input.key, input.body, {
			contentType: input.contentType,
		});

		return {
			key: input.key,
			sizeBytes: input.body.byteLength,
			contentType: input.contentType,
		};
	}

	async deleteObject(key: string): Promise<void> {
		try {
			await this.files.delete(key);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (!/not\s*found|404|NoSuchKey/i.test(message)) {
				reportServerError(error, {
					provider: "neon-object-storage",
					operation: "deleteObject",
				});
				throw error;
			}
		}
	}

	async getObject(key: string): Promise<Uint8Array | null> {
		try {
			const file = await this.files.download(key);
			return new Uint8Array(await file.arrayBuffer());
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (/not\s*found|404|NoSuchKey/i.test(message)) {
				return null;
			}
			reportServerError(error, {
				provider: "neon-object-storage",
				operation: "getObject",
			});
			throw error;
		}
	}

	async getPresignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
		return this.files.url(key, {
			expiresIn: Math.max(60, Math.min(3600, expiresInSeconds)),
		});
	}
}
