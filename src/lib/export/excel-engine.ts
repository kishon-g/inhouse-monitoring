import ExcelJS from "exceljs";
import { downloadBlob, sanitizeExportFileName } from "#/lib/export/download";
import type { ExportDocumentConfig, ExportSubRow } from "#/lib/export/types";

const XLSX_MIME_TYPE =
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const THIN_BORDER: Partial<ExcelJS.Borders> = {
	top: { style: "thin", color: { argb: "FFD1D5DB" } },
	left: { style: "thin", color: { argb: "FFD1D5DB" } },
	bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
	right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

function sanitizeWorksheetName(rawName: string): string {
	const cleaned = rawName.replace(/[\\/*?:[\]]+/g, " ").trim();
	return cleaned.length > 0 ? cleaned.slice(0, 31) : "Export";
}

function formatSubRowForExcel(subRow: ExportSubRow): string {
	if (subRow.spreadsheetText !== undefined) {
		return subRow.spreadsheetText;
	}
	return subRow.lines.filter((line) => line.trim().length > 0).join(" | ");
}

/**
 * Builds an ExcelJS Workbook with:
 * - Frozen, styled header row
 * - Exact text formatting ("@") so 12-digit NICs and leading-zero phones never become scientific notation
 * - Real vertically merged cells across non-sub-row columns whenever a record has > 1 sub-rows
 * - Single-row layout (no merging) whenever a record has 0 or 1 sub-row
 */
export function buildExcelWorkbook<T>(
	config: ExportDocumentConfig<T>,
): ExcelJS.Workbook {
	const emptyPlaceholder = config.metadata?.emptyValuePlaceholder ?? "—";
	const { columns, rows } = config;

	const workbook = new ExcelJS.Workbook();
	workbook.creator = config.metadata?.generatedBy ?? "Inhouse Monitoring";
	workbook.created = config.metadata?.generatedAt ?? new Date();

	const sheet = workbook.addWorksheet(sanitizeWorksheetName(config.title), {
		views: [{ state: "frozen", ySplit: 1 }],
	});

	// Track max character lengths per column for auto-sizing
	const maxLengths = columns.map((col) => Math.max(col.header.length + 4, 12));

	// Row 1: Header row
	const headerRow = sheet.addRow(columns.map((col) => col.header));
	headerRow.height = 24;
	headerRow.eachCell((cell, colNumber) => {
		const col = columns[colNumber - 1];
		cell.font = {
			name: "Calibri",
			size: 11,
			bold: true,
			color: { argb: "FF111827" },
		};
		cell.fill = {
			type: "pattern",
			pattern: "solid",
			fgColor: { argb: "FFF3F4F6" },
		};
		cell.alignment = {
			vertical: "middle",
			horizontal: col?.align ?? "center",
			wrapText: true,
		};
		cell.border = THIN_BORDER;
	});

	// Data rows
	let currentRowNum = 2;

	for (const row of rows) {
		const subRowColumns = columns.map((col) =>
			col.getSubRows ? col.getSubRows(row) : null,
		);

		const maxSubRowCount = subRowColumns.reduce((max, subRows) => {
			if (!subRows || subRows.length === 0) return max;
			return Math.max(max, subRows.length);
		}, 1);

		const startRowNum = currentRowNum;
		const endRowNum = currentRowNum + maxSubRowCount - 1;

		for (let subIndex = 0; subIndex < maxSubRowCount; subIndex++) {
			const rowValues = columns.map((col, colIndex) => {
				const subRows = subRowColumns[colIndex];
				let textValue: string;

				if (subRows !== null) {
					if (subRows.length === 0) {
						textValue = subIndex === 0 ? emptyPlaceholder : "";
					} else {
						const entry = subRows[subIndex];
						textValue = entry ? formatSubRowForExcel(entry) : "";
					}
				} else if (subIndex > 0) {
					textValue = "";
				} else {
					const raw = col.getValue(row);
					textValue = raw.trim().length > 0 ? raw : emptyPlaceholder;
				}

				if (textValue.length > maxLengths[colIndex]) {
					maxLengths[colIndex] = textValue.length;
				}
				return textValue;
			});

			const excelRow = sheet.addRow(rowValues);
			excelRow.height = 20;
			excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
				const col = columns[colNumber - 1];
				const isSubRowCol = subRowColumns[colNumber - 1] !== null;
				cell.numFmt = "@";
				cell.font = {
					name: "Calibri",
					size: 10.5,
					color: { argb: "FF111827" },
				};
				cell.alignment = {
					vertical: "middle",
					horizontal: isSubRowCol ? "left" : (col?.align ?? "left"),
					wrapText: true,
				};
				cell.border = THIN_BORDER;
			});

			currentRowNum++;
		}

		// Vertically merge non-sub-row columns when a record spans multiple sub-rows
		if (maxSubRowCount > 1) {
			columns.forEach((_, colIndex) => {
				if (subRowColumns[colIndex] === null) {
					const colNum = colIndex + 1;
					sheet.mergeCells(startRowNum, colNum, endRowNum, colNum);
				}
			});
		}
	}

	// Apply sensible bounded column widths
	columns.forEach((_, colIndex) => {
		const width = Math.min(Math.max(maxLengths[colIndex] + 3, 14), 56);
		sheet.getColumn(colIndex + 1).width = width;
	});

	return workbook;
}

export async function exportToExcel<T>(
	config: ExportDocumentConfig<T>,
): Promise<void> {
	const workbook = buildExcelWorkbook(config);
	const buffer = await workbook.xlsx.writeBuffer();
	const blob = new Blob([buffer], { type: XLSX_MIME_TYPE });
	const safeName = sanitizeExportFileName(config.fileName);
	downloadBlob(blob, `${safeName}.xlsx`);
}
