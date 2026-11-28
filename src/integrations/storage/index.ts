import { LocalStorageProvider } from "#/integrations/storage/local.provider";
import { NeonStorageProvider } from "#/integrations/storage/neon.provider";
import { R2StorageProvider } from "#/integrations/storage/r2.provider";
import type { StorageProvider } from "#/integrations/storage/types";
import { getServerEnv } from "#/lib/env";

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
	if (cachedProvider && typeof cachedProvider.getObject === "function") {
		return cachedProvider;
	}

	const env = getServerEnv();
	if (
		env.AWS_ENDPOINT_URL_S3 &&
		env.AWS_ACCESS_KEY_ID &&
		env.AWS_SECRET_ACCESS_KEY
	) {
		cachedProvider = new NeonStorageProvider(env.NEON_STORAGE_BUCKET);
		return cachedProvider;
	}

	if (
		env.R2_ACCOUNT_ID &&
		env.R2_ACCESS_KEY_ID &&
		env.R2_SECRET_ACCESS_KEY &&
		env.R2_BUCKET_NAME
	) {
		cachedProvider = new R2StorageProvider({
			accountId: env.R2_ACCOUNT_ID,
			accessKeyId: env.R2_ACCESS_KEY_ID,
			secretAccessKey: env.R2_SECRET_ACCESS_KEY,
			bucketName: env.R2_BUCKET_NAME,
		});
		return cachedProvider;
	}

	cachedProvider = new LocalStorageProvider();
	return cachedProvider;
}

export * from "#/integrations/storage/types";
