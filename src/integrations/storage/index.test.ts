import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	env: {} as Record<string, string | undefined>,
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: () => mocks.env,
}));

vi.mock("#/integrations/storage/neon.provider", () => ({
	NeonStorageProvider: class {
		readonly name = "neon";
		readonly bucket: string;
		constructor(bucket: string) {
			this.bucket = bucket;
		}
		getObject = vi.fn();
		uploadObject = vi.fn();
		deleteObject = vi.fn();
		getPresignedUrl = vi.fn();
	},
}));

vi.mock("#/integrations/storage/r2.provider", () => ({
	R2StorageProvider: class {
		readonly name = "r2";
		getObject = vi.fn();
		uploadObject = vi.fn();
		deleteObject = vi.fn();
		getPresignedUrl = vi.fn();
	},
}));

vi.mock("#/integrations/storage/local.provider", () => ({
	LocalStorageProvider: class {
		readonly name = "local-dev";
		getObject = vi.fn();
		uploadObject = vi.fn();
		deleteObject = vi.fn();
		getPresignedUrl = vi.fn();
	},
}));

describe("ADR-008 storage provider resolution priority", () => {
	beforeEach(() => {
		vi.resetModules();
		mocks.env = {};
	});

	it("prioritizes Neon Object Storage when AWS S3 credentials are configured and caches provider", async () => {
		mocks.env = {
			AWS_ENDPOINT_URL_S3: "https://s3.neon.tech",
			AWS_ACCESS_KEY_ID: "neon-key",
			AWS_SECRET_ACCESS_KEY: "neon-secret",
			NEON_STORAGE_BUCKET: "uploads",
			R2_ACCOUNT_ID: "r2-acc",
			R2_ACCESS_KEY_ID: "r2-key",
			R2_SECRET_ACCESS_KEY: "r2-secret",
			R2_BUCKET_NAME: "r2-bucket",
		};

		const { getStorageProvider } = await import("#/integrations/storage/index");
		const first = getStorageProvider();
		const second = getStorageProvider();

		expect(first.name).toBe("neon");
		expect(second).toBe(first);
	});

	it("selects Cloudflare R2 when R2 credentials are configured without Neon S3", async () => {
		mocks.env = {
			R2_ACCOUNT_ID: "r2-acc",
			R2_ACCESS_KEY_ID: "r2-key",
			R2_SECRET_ACCESS_KEY: "r2-secret",
			R2_BUCKET_NAME: "r2-bucket",
		};

		const { getStorageProvider } = await import("#/integrations/storage/index");
		expect(getStorageProvider().name).toBe("r2");
	});

	it("falls back to LocalStorageProvider when neither Neon nor R2 is configured", async () => {
		mocks.env = {};

		const { getStorageProvider } = await import("#/integrations/storage/index");
		expect(getStorageProvider().name).toBe("local-dev");
	});
});
