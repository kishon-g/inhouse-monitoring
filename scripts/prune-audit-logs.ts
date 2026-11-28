import "dotenv/config";
import { and, eq, lt } from "drizzle-orm";
import { db } from "../src/db/index";
import { auditLog } from "../src/db/schema";

const DEFAULT_RETENTION_DAYS = 90;

async function main() {
	const rawDays = process.env.AUDIT_PAGE_VIEW_RETENTION_DAYS;
	const retentionDays = rawDays ? Number(rawDays) : DEFAULT_RETENTION_DAYS;

	if (!Number.isFinite(retentionDays) || retentionDays < 1) {
		throw new Error(
			"AUDIT_PAGE_VIEW_RETENTION_DAYS must be a positive integer.",
		);
	}

	const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

	const deleted = await db
		.delete(auditLog)
		.where(and(eq(auditLog.action, "page.viewed"), lt(auditLog.createdAt, cutoff)))
		.returning({ id: auditLog.id });

	console.log(
		`Pruned ${deleted.length} page.viewed audit_log rows older than ${retentionDays} days (before ${cutoff.toISOString()}).`,
	);
}

main()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error("Failed to prune page.viewed audit logs:", error);
		process.exit(1);
	});
