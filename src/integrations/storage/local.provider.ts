import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
	StorageProvider,
	UploadObjectInput,
	UploadObjectResult,
} from "#/integrations/storage/types";

export class LocalStorageProvider implements StorageProvider {
	readonly name = "local-dev";
	private readonly rootDir: string;

	constructor(rootDir = path.resolve(process.cwd(), ".local-storage")) {
		this.rootDir = rootDir;
	}

	private resolveSafePath(key: string): string {
		const normalizedKey = key.replace(/^\/+/, "");
		const resolved = path.resolve(this.rootDir, normalizedKey);
		const rootWithSep = this.rootDir.endsWith(path.sep)
			? this.rootDir
			: `${this.rootDir}${path.sep}`;

		if (!resolved.startsWith(rootWithSep)) {
			throw new Error("Invalid storage key path.");
		}
		return resolved;
	}

	async uploadObject(input: UploadObjectInput): Promise<UploadObjectResult> {
		const targetPath = this.resolveSafePath(input.key);
		await mkdir(path.dirname(targetPath), { recursive: true });
		await writeFile(targetPath, input.body);

		return {
			key: input.key,
			sizeBytes: input.body.byteLength,
			contentType: input.contentType,
		};
	}

	async deleteObject(key: string): Promise<void> {
		const targetPath = this.resolveSafePath(key);
		try {
			await unlink(targetPath);
		} catch (error) {
			if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
				throw error;
			}
		}
	}

	async getObject(key: string): Promise<Uint8Array | null> {
		const targetPath = this.resolveSafePath(key);
		try {
			const buf = await readFile(targetPath);
			return new Uint8Array(buf);
		} catch (error) {
			if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
				return null;
			}
			throw error;
		}
	}

	async getPresignedUrl(key: string): Promise<string> {
		return `local-storage://${key.replace(/^\/+/, "")}`;
	}
}
