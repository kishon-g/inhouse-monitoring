# export-engine Specification

## Purpose
TBD - created by archiving change beneficiaries-pdf-csv-export. Update Purpose after archive.

## Requirements

### Requirement: Domain-Agnostic Plug-and-Play Export Interface
The system SHALL provide a reusable export capability that accepts arbitrary structured records, ordered column definitions, optional nested sub-row definitions, and single-record section definitions to generate downloadable **PDF** or **CSV** files without coupling to any specific business domain.

#### Scenario: Feature exports tabular records as CSV
- **WHEN** any feature invokes the export capability in **CSV** format with a non-empty list of records and ordered column definitions
- **THEN** the system generates a downloadable `.csv` file whose header row matches the provided column headers in exact order and whose data rows match the provided records

#### Scenario: Feature exports records as PDF
- **WHEN** any feature invokes the export capability in **PDF** format with a non-empty list of records
- **THEN** the system generates a downloadable `.pdf` file with selectable vector text and triggers a browser file download with a sanitized filename

### Requirement: Excel (.xlsx) Generation with Text Preservation and Merged Sub-Rows
Generated `.xlsx` workbooks SHALL include a frozen styled header row, format all data cells as text (`@`) so 12-digit NIC numbers and leading-zero phone/postal values are never converted to scientific notation or stripped of leading zeros, and vertically merge all non-sub-row columns across a record's sub-row span whenever the record has more than 1 sub-row entry (leaving 0- or 1-sub-row records as single unmerged rows).

#### Scenario: Record with multiple family members exported to Excel (.xlsx)
- **WHEN** a record with 4 family members is exported to `.xlsx`
- **THEN** the Family Members column spans 4 distinct rows (one member per row), and all other columns for that record are vertically merged across those 4 rows so no stray blank cells remain

#### Scenario: Record with 12-digit NIC and leading-zero mobile exported to Excel (.xlsx)
- **WHEN** a record containing a 12-digit numeric NIC (`200037123456`) and a leading-zero mobile (`0771234567`) is exported to `.xlsx`
- **THEN** both cells are stored as text (`@`) preserving exact digits without scientific notation or stripped leading zeros

### Requirement: Nested Sub-Row Representation in CSV and PDF Tables
When a column defines nested sub-row entries for a record, the export capability SHALL render those entries inline under that column:
- **In CSV:** the first row for the record populates all columns plus the first sub-row entry in the target column, and each additional sub-row entry creates a subsequent row where all other columns are blank and the target column holds that sub-row entry.
- **In Multi-Row PDF Tables:** each sub-row entry renders as a visually separated sub-row block within the target column's table cell so sibling columns remain aligned with the parent record.

#### Scenario: Record with multiple nested sub-rows exported to CSV
- **WHEN** a record with 3 nested sub-row entries in a column is exported to CSV
- **THEN** the output contains 3 consecutive rows for that record, with full parent columns on the first row, blank parent columns on rows 2 and 3, and one sub-row entry per row under the target column

#### Scenario: Record with zero nested sub-rows exported to CSV or PDF
- **WHEN** a record with 0 nested sub-row entries is exported to CSV or PDF
- **THEN** the output renders a single row for that record with the empty-value placeholder (`—`) in that column

### Requirement: Adaptive PDF Layout (Single-Row Structured Text vs. Multi-Row Table)
When generating a **PDF**:
- If **exactly 1 record** is being exported, the system SHALL render a **structured text dossier** organized into labeled sections and key-value fields (without a grid table layout).
- If **more than 1 record** is being exported, the system SHALL render a **tabular layout** with repeating column headers across page breaks and automatic page orientation/sizing suited to the active column count.

#### Scenario: Exporting 1 record to PDF
- **WHEN** a user exports a single record to PDF
- **THEN** the generated PDF uses a portrait structured text layout organized by sections and does not render a multi-column grid table

#### Scenario: Exporting multiple records to PDF
- **WHEN** a user exports 2 or more records to PDF
- **THEN** the generated PDF renders a table matching the provided column order with column headers repeated on every page

### Requirement: Shared Simple Fixed PDF Header and Footer with Page Numbers
Every generated PDF (both single-row structured dossiers and multi-row tables) SHALL include a clean, minimal **fixed header** and **fixed footer** repeated on every page:
- **Header:** application name and document title on the left; export timestamp and concise summary (record count or record identifier) on the right, separated by a subtle bottom divider.
- **Footer:** subtle source / generated-by metadata on the left and a localized dynamic **page number** (`Page X of Y`) on the right, separated by a subtle top divider.
- Body content and table rows SHALL never overlap the fixed header or footer on any page.

#### Scenario: Multi-page PDF export includes consistent header, footer, and page numbers
- **WHEN** an export spans 3 PDF pages
- **THEN** every page displays the fixed header and fixed footer, with page numbers reading `Page 1 of 3`, `Page 2 of 3`, and `Page 3 of 3` respectively and no text overlap

### Requirement: English-Only Exported Document Typography
For now, generated PDF and CSV documents SHALL always use **English** headers, section titles, labels, and embedded English typography (`NotoSans`) regardless of the active application UI language, ensuring clean and consistent print/spreadsheet output without Sinhala/Tamil PDF font-shaping artifacts.

#### Scenario: Exporting a PDF or CSV while the interface language is Sinhala or Tamil
- **WHEN** a user switches the application locale to Sinhala or Tamil and exports records to PDF or CSV
- **THEN** the in-app export controls and toast messages remain localized, while the exported PDF/CSV headers, section titles, labels, and page numbers are rendered cleanly in English

### Requirement: Report Header Metadata, Totals Row, and Summary Footer Sections
The export engine SHALL support optional `forceTableLayout`, `reportHeaderFields`, `totalsRow`, and `summaryFooterSections` on `ExportDocumentConfig<T>`:
- When `forceTableLayout` is `true`, PDF generation SHALL render `TablePdfDocument` even when `rows.length === 1`.
- When `reportHeaderFields` is provided, PDF table documents SHALL render a structured metadata block above the table, and Excel workbooks SHALL render those key/value rows above the frozen table header row.
- When `totalsRow` is provided, PDF and Excel outputs SHALL render a bold summary row at the bottom of the table.
- When `summaryFooterSections` is provided, PDF and Excel outputs SHALL render the summary breakdown sections below the table.

#### Scenario: Single-row report with forceTableLayout and totalsRow
- **WHEN** a feature exports 1 row with `forceTableLayout: true`, `reportHeaderFields`, and `totalsRow`
- **THEN** the PDF renders a tabular layout with the header metadata block, the table row, and the bold totals row rather than a single-record dossier
