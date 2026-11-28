import { describe, expect, it } from "vitest";
import { buildAuditLogExportConfig } from "#/features/settings/export/audit-log-export-adapter";
import type { AuditLogListItem } from "#/server/repositories/audit.repository";

describe("ADR-016 audit-log-export-adapter", () => {
	it("formats active, deleted, email-only, and system actors, targets, IPs, and devices", () => {
		const rows: AuditLogListItem[] = [
			{
				id: "1",
				actorId: "u-1",
				actorName: "Nimal Perera",
				actorEmail: "nimal@example.com",
				actorRole: "SUPER_ADMIN",
				isDeletedActor: false,
				action: "beneficiary.created",
				resource: "beneficiary",
				resourceId: "BEN-00001",
				metadata: null,
				ipAddress: "203.0.113.10",
				userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
				createdAt: "2026-11-26T08:30:00.000Z",
			},
			{
				id: "2",
				actorId: null,
				actorName: null,
				actorEmail: "former@example.com",
				actorRole: "ADMIN",
				isDeletedActor: true,
				action: "user.deleted",
				resource: "user",
				resourceId: null,
				metadata: null,
				ipAddress: null,
				userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
				createdAt: "2026-11-25T10:00:00.000Z",
			},
			{
				id: "3",
				actorId: "u-3",
				actorName: null,
				actorEmail: "noname@example.com",
				actorRole: null,
				isDeletedActor: false,
				action: "page.viewed",
				resource: "page",
				resourceId: "/dashboard",
				metadata: null,
				ipAddress: "127.0.0.1",
				userAgent: null,
				createdAt: "2026-11-24T10:00:00.000Z",
			},
			{
				id: "4",
				actorId: null,
				actorName: null,
				actorEmail: null,
				actorRole: "SYSTEM",
				isDeletedActor: false,
				action: "beneficiary.trash_auto_purged",
				resource: "beneficiary",
				resourceId: "trash_purge",
				metadata: null,
				ipAddress: null,
				userAgent: null,
				createdAt: "2026-11-23T10:00:00.000Z",
			},
		];

		const config = buildAuditLogExportConfig({
			rows,
			generatedBy: "Super Admin",
		});

		expect(config.title).toBe("Audit Logs");
		expect(config.subtitle).toBe("4 events");
		expect(config.fileName).toMatch(/^audit-logs-\d{4}-\d{2}-\d{2}$/);
		expect(config.locale).toBe("en");
		expect(config.columns).toHaveLength(7);
		expect(config.singleRecordSections[0]?.fields).toHaveLength(7);

		const byId = Object.fromEntries(config.columns.map((c) => [c.id, c]));
		expect(byId.actor?.getValue(rows[0])).toBe(
			"Nimal Perera (nimal@example.com)",
		);
		expect(byId.actor?.getValue(rows[1])).toBe("former@example.com (Deleted)");
		expect(byId.actor?.getValue(rows[2])).toBe("noname@example.com");
		expect(byId.actor?.getValue(rows[3])).toBe("System");

		expect(byId.actorRole?.getValue(rows[0])).toBe("SUPER_ADMIN");
		expect(byId.actorRole?.getValue(rows[2])).toBe("—");
		expect(byId.action?.getValue(rows[0])).toBe("beneficiary.created");
		expect(byId.resource?.getValue(rows[0])).toBe("beneficiary: BEN-00001");
		expect(byId.resource?.getValue(rows[1])).toBe("user");
		expect(byId.ipAddress?.getValue(rows[0])).toBe("203.0.113.10");
		expect(byId.ipAddress?.getValue(rows[1])).toBe("—");
		expect(byId.device?.getValue(rows[0])).toBe("Windows");
		expect(byId.device?.getValue(rows[1])).toBe("macOS");
		expect(byId.createdAt?.getValue(rows[0])).toBeTruthy();
	});
});
