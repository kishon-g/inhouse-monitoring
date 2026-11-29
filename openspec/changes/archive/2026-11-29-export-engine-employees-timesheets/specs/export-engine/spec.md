# export-engine Delta Specification

## ADDED Requirements

### Requirement: Report Header Metadata, Totals Row, and Summary Footer Sections
The export engine SHALL support optional `forceTableLayout`, `reportHeaderFields`, `totalsRow`, and `summaryFooterSections` on `ExportDocumentConfig<T>`:
- When `forceTableLayout` is `true`, PDF generation SHALL render `TablePdfDocument` even when `rows.length === 1`.
- When `reportHeaderFields` is provided, PDF table documents SHALL render a structured metadata block above the table, and Excel workbooks SHALL render those key/value rows above the frozen table header row.
- When `totalsRow` is provided, PDF and Excel outputs SHALL render a bold summary row at the bottom of the table.
- When `summaryFooterSections` is provided, PDF and Excel outputs SHALL render the summary breakdown sections below the table.

#### Scenario: Single-row report with forceTableLayout and totalsRow
- **WHEN** a feature exports 1 row with `forceTableLayout: true`, `reportHeaderFields`, and `totalsRow`
- **THEN** the PDF renders a tabular layout with the header metadata block, the table row, and the bold totals row rather than a single-record dossier
