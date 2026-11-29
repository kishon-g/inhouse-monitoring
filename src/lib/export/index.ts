import type { ExportDocumentConfig, ExportFormat } from "#/lib/export/types";

export { downloadBlob, sanitizeExportFileName } from "#/lib/export/download";
export type {
	ExportColumnDef,
	ExportDocumentConfig,
	ExportFieldDef,
	ExportFormat,
	ExportPdfLabels,
	ExportReportHeaderField,
	ExportSectionDef,
	ExportSectionListItem,
	ExportSubRow,
	ExportSummaryFooterSection,
} from "#/lib/export/types";

/**
 * Unified plug-and-play export facade.
 * - Excel (.xlsx): dynamically imports exceljs engine with vertically merged cells for multi-sub-row records.
 * - PDF (.pdf): dynamically imports @react-pdf/renderer + @ag-media/react-pdf-table on the client.
 */
export async function exportData<T>(
	format: ExportFormat,
	config: ExportDocumentConfig<T>,
): Promise<void> {
	if (import.meta.env.SSR && import.meta.env.MODE !== "test") {
		throw new Error("exportData() is only available in the browser");
	}

	if (format === "xlsx") {
		const { exportToExcel } = await import("#/lib/export/excel-engine");
		await exportToExcel(config);
		return;
	}

	const { exportToPdf } = await import("#/lib/export/pdf-engine");
	await exportToPdf(config);
}
