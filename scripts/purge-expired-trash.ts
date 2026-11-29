import "dotenv/config";
import { TRASH_RETENTION_DAYS } from "../src/server/repositories/trash.repository";
import { purgeExpiredTrash } from "../src/server/services/trash.service";

async function main() {
	const rawDays = process.env.TRASH_RETENTION_DAYS;
	const retentionDays = rawDays ? Number(rawDays) : TRASH_RETENTION_DAYS;

	if (!Number.isFinite(retentionDays) || retentionDays < 1) {
		throw new Error("TRASH_RETENTION_DAYS must be a positive integer.");
	}

	const result = await purgeExpiredTrash(retentionDays);
	console.log(
		`Purged expired trash (retentionDays=${result.retentionDays}, deletedStorageObjectCount=${result.deletedStorageObjectCount}):`,
		JSON.stringify(result.purgedCountsByEntity),
	);
}

main()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error("Failed to purge expired trash:", error);
		process.exit(1);
	});
