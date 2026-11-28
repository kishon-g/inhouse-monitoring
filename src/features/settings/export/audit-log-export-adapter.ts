import { parseOsFromUserAgent } from "#/features/settings/utils";
import type { ExportColumnDef, ExportDocumentConfig } from "#/lib/export";
import type { AuditLogListItem } from "#/server/repositories/audit.repository";

export function buildAuditLogExportConfig(params: {
	rows: AuditLogListItem[];
	generatedBy: string;
	locale?: string;
}): ExportDocumentConfig<AuditLogListItem> {
	const timestampStr = new Date().toISOString().slice(0, 10);

	const columns: ExportColumnDef<AuditLogListItem>[] = [
		{
			id: "createdAt",
			header: "Timestamp",
			widthWeight: 1.4,
			getValue: (row) => new Date(row.createdAt).toLocaleString("en-GB"),
		},
		{
			id: "actor",
			header: "Actor",
			widthWeight: 1.5,
			getValue: (row) => {
				if (row.actorName && row.actorEmail) {
					return `${row.actorName} (${row.actorEmail})`;
				}
				if (row.actorEmail) {
					return row.isDeletedActor
						? `${row.actorEmail} (Deleted)`
						: row.actorEmail;
				}
				return "System";
			},
		},
		{
			id: "actorRole",
			header: "Role",
			widthWeight: 0.9,
			getValue: (row) => row.actorRole ?? "—",
		},
		{
			id: "action",
			header: "Action",
			widthWeight: 1.4,
			getValue: (row) => row.action,
		},
		{
			id: "resource",
			header: "Target / Path",
			widthWeight: 1.4,
			getValue: (row) =>
				row.resourceId ? `${row.resource}: ${row.resourceId}` : row.resource,
		},
		{
			id: "ipAddress",
			header: "IP Address",
			widthWeight: 1.0,
			getValue: (row) => row.ipAddress ?? "—",
		},
		{
			id: "device",
			header: "Device",
			widthWeight: 1.0,
			getValue: (row) => parseOsFromUserAgent(row.userAgent, "—"),
		},
	];

	return {
		title: "Audit Logs",
		subtitle: `${params.rows.length} events`,
		fileName: `audit-logs-${timestampStr}`,
		locale: params.locale ?? "en",
		columns,
		singleRecordSections: [
			{
				id: "summary",
				title: "Audit Event Details",
				fields: columns.map((col) => ({
					columnId: col.id,
					label: col.header,
					getValue: col.getValue,
				})),
			},
		],
		rows: params.rows,
		metadata: {
			generatedAt: new Date(),
			generatedBy: params.generatedBy,
			emptyValuePlaceholder: "—",
		},
	};
}
