export type ExportFormat = "pdf" | "xlsx";

export interface ExportSubRow {
	/** Formatted lines rendered as a sub-row in PDF and joined cleanly in Excel */
	lines: string[];
	/** Optional single-line spreadsheet representation (defaults to lines.join(" | ")) */
	spreadsheetText?: string;
}

export interface ExportColumnDef<T> {
	/** Stable column identifier matching table column IDs */
	id: string;
	/** Localized column header text */
	header: string;
	/** Relative width weight used in PDF table layout (default: 1) */
	widthWeight?: number;
	/** Cell text alignment in PDF (default: "left") */
	align?: "left" | "center" | "right";
	/** Plain text accessor for standard scalar cells */
	getValue: (row: T) => string;
	/**
	 * Optional sub-row accessor for nested collections (e.g. Family Members).
	 * - In PDF table mode: rendered as stacked bordered sub-rows inside the <TD>.
	 * - In CSV mode: expanded into vertical sub-rows aligned under this column.
	 */
	getSubRows?: (row: T) => ExportSubRow[];
}

export interface ExportFieldDef<T> {
	/** Optional column ID to allow filtering fields by visible columns */
	columnId?: string;
	label: string;
	getValue: (row: T) => string;
}

export interface ExportSectionListItem {
	heading: string;
	details: Array<{ label: string; value: string }>;
}

export interface ExportSectionDef<T> {
	id: string;
	title: string;
	/** Standard label/value pairs rendered in a structured 2-column text grid */
	fields?: ExportFieldDef<T>[];
	/** Optional repeating sub-entries (e.g. Family Members list in single-row PDF) */
	getListItems?: (row: T) => ExportSectionListItem[];
	/** Optional empty state text when getListItems returns [] */
	emptyListText?: string;
}

export interface ExportPdfLabels {
	appName: string;
	generatedByPrefix: string;
	pageOf: (pageNumber: number, totalPages: number) => string;
}

export interface ExportReportHeaderField {
	label: string;
	value: string;
}

export interface ExportSummaryFooterSection {
	title: string;
	items: Array<{ label: string; value: string }>;
}

export interface ExportDocumentConfig<T> {
	/** Document title shown in PDF header */
	title: string;
	/** Optional subtitle (e.g. "BEN-00001 — Full Name" or "12 records") */
	subtitle?: string;
	/** Base filename without extension (sanitized automatically) */
	fileName: string;
	/** Active locale ("en" | "ta" | "si") for font selection and date formatting */
	locale: string;
	/** Ordered, visible, exportable columns (used for Excel and default multi-row PDF table) */
	columns: ExportColumnDef<T>[];
	/** Optional compact column set for multi-row PDF tables (falls back to `columns`) */
	pdfColumns?: ExportColumnDef<T>[];
	/** Structured sections used when rows.length === 1 in PDF mode */
	singleRecordSections: ExportSectionDef<T>[];
	/** Optional record banner shown at top of single-record PDF */
	singleRecordBanner?: {
		code?: string;
		heading: string;
	};
	/** Force tabular PDF layout even when rows.length === 1 (e.g. Timesheet reports) */
	forceTableLayout?: boolean;
	/** Optional structured metadata block rendered above the table in PDF and Excel */
	reportHeaderFields?: ExportReportHeaderField[];
	/** Optional bold bottom summary row keyed by column id */
	totalsRow?: Record<string, string>;
	/** Optional summary breakdown sections rendered below the table */
	summaryFooterSections?: ExportSummaryFooterSection[];
	/** Records to export */
	rows: T[];
	/** Optional metadata printed in PDF header/footer */
	metadata?: {
		generatedAt?: Date;
		generatedBy?: string;
		emptyValuePlaceholder?: string;
		pdfLabels?: Partial<ExportPdfLabels>;
	};
}
