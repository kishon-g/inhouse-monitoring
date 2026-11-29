import type {
	ExportColumnDef,
	ExportDocumentConfig,
	ExportReportHeaderField,
	ExportSummaryFooterSection,
} from "#/lib/export";
import type { TimesheetExportRecord } from "#/server/repositories/timesheet.repository";

export interface TimesheetExportRow {
	employeeLabel: string;
	periodLabel: string;
	statusLabel: string;
	workDate: string;
	fromTime: string;
	toTime: string;
	durationMinutes: number;
	durationLabel: string;
	projectLabel: string;
	workTypeLabel: string;
	description: string;
}

const STATUS_LABELS: Record<TimesheetExportRecord["status"], string> = {
	DRAFT: "Draft",
	SUBMITTED: "Submitted",
	APPROVED: "Approved",
	REJECTED: "Rejected",
};

const WORK_TYPE_LABELS: Record<
	TimesheetExportRecord["entries"][number]["workType"],
	string
> = {
	DEVELOPMENT: "Development",
	QA: "QA",
	DESIGN: "Design",
	MEETING: "Meeting",
	SUPPORT: "Support",
	DOCUMENTATION: "Documentation",
	GENERIC: "Generic",
	OTHER: "Other",
};

export function formatDurationMinutes(minutes: number): string {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	const decimal = (minutes / 60).toFixed(2);
	return `${h}h ${String(m).padStart(2, "0")}m (${decimal}h)`;
}

export function buildTimesheetExportConfig(params: {
	timesheets: TimesheetExportRecord[];
	generatedBy: string;
	generatedAt?: Date;
}): ExportDocumentConfig<TimesheetExportRow> {
	const generatedAt = params.generatedAt ?? new Date();
	const dateStr = generatedAt.toISOString().slice(0, 10);
	const isSingle = params.timesheets.length === 1;
	const single = isSingle ? params.timesheets[0] : undefined;

	const rows: TimesheetExportRow[] = [];
	const projectTotals = new Map<string, number>();
	const workTypeTotals = new Map<string, number>();
	let grandTotalMinutes = 0;

	for (const ts of params.timesheets) {
		const employeeLabel = `${ts.employeeCode} · ${ts.employeeName}`;
		const periodLabel = `${ts.periodStart} to ${ts.periodEnd}`;
		const statusLabel = STATUS_LABELS[ts.status];

		if (ts.entries.length === 0) {
			rows.push({
				employeeLabel,
				periodLabel,
				statusLabel,
				workDate: "—",
				fromTime: "—",
				toTime: "—",
				durationMinutes: 0,
				durationLabel: "0h 00m (0.00h)",
				projectLabel: "—",
				workTypeLabel: "—",
				description: "No entries logged",
			});
			continue;
		}

		for (const entry of ts.entries) {
			const projectLabel = `${entry.projectCode} · ${entry.projectName}`;
			const workTypeLabel = WORK_TYPE_LABELS[entry.workType];
			grandTotalMinutes += entry.durationMinutes;
			projectTotals.set(
				projectLabel,
				(projectTotals.get(projectLabel) ?? 0) + entry.durationMinutes,
			);
			workTypeTotals.set(
				workTypeLabel,
				(workTypeTotals.get(workTypeLabel) ?? 0) + entry.durationMinutes,
			);

			rows.push({
				employeeLabel,
				periodLabel,
				statusLabel,
				workDate: entry.workDate,
				fromTime: entry.fromTime,
				toTime: entry.toTime,
				durationMinutes: entry.durationMinutes,
				durationLabel: formatDurationMinutes(entry.durationMinutes),
				projectLabel,
				workTypeLabel,
				description: entry.description,
			});
		}
	}

	const reportHeaderFields: ExportReportHeaderField[] = single
		? [
				{ label: "Employee", value: single.employeeName },
				{ label: "Employee Code", value: single.employeeCode },
				{ label: "Organization", value: single.organizationName },
				{
					label: "Period",
					value: `${single.periodStart} to ${single.periodEnd}`,
				},
				{ label: "Status", value: STATUS_LABELS[single.status] },
				{
					label: "Total Hours",
					value: formatDurationMinutes(single.totalMinutes),
				},
				...(single.reviewedByName
					? [{ label: "Reviewed By", value: single.reviewedByName }]
					: []),
				...(single.reviewedAt
					? [
							{
								label: "Reviewed At",
								value: new Date(single.reviewedAt).toISOString().slice(0, 10),
							},
						]
					: []),
			]
		: [
				{
					label: "Organizations",
					value:
						Array.from(
							new Set(params.timesheets.map((t) => t.organizationName)),
						).join(", ") || "—",
				},
				{
					label: "Timesheet Periods",
					value: String(params.timesheets.length),
				},
				{
					label: "Employees",
					value: String(
						new Set(params.timesheets.map((t) => t.employeeId)).size,
					),
				},
				{
					label: "Total Hours",
					value: formatDurationMinutes(grandTotalMinutes),
				},
			];

	const baseEntryColumns: ExportColumnDef<TimesheetExportRow>[] = [
		{
			id: "workDate",
			header: "Date",
			widthWeight: 1.0,
			getValue: (r) => r.workDate,
		},
		{
			id: "fromTime",
			header: "From",
			widthWeight: 0.7,
			align: "center",
			getValue: (r) => r.fromTime,
		},
		{
			id: "toTime",
			header: "To",
			widthWeight: 0.7,
			align: "center",
			getValue: (r) => r.toTime,
		},
		{
			id: "duration",
			header: "Duration",
			widthWeight: 1.1,
			align: "right",
			getValue: (r) => r.durationLabel,
		},
		{
			id: "project",
			header: "Project",
			widthWeight: 1.4,
			getValue: (r) => r.projectLabel,
		},
		{
			id: "workType",
			header: "Type of Work",
			widthWeight: 1.0,
			getValue: (r) => r.workTypeLabel,
		},
		{
			id: "description",
			header: "Description",
			widthWeight: 2.0,
			getValue: (r) => r.description,
		},
	];

	const columns: ExportColumnDef<TimesheetExportRow>[] = isSingle
		? baseEntryColumns
		: [
				{
					id: "employee",
					header: "Employee",
					widthWeight: 1.3,
					getValue: (r) => r.employeeLabel,
				},
				{
					id: "period",
					header: "Period",
					widthWeight: 1.2,
					getValue: (r) => r.periodLabel,
				},
				{
					id: "status",
					header: "Status",
					widthWeight: 0.8,
					getValue: (r) => r.statusLabel,
				},
				...baseEntryColumns,
			];

	const summaryFooterSections: ExportSummaryFooterSection[] = [];
	if (projectTotals.size > 0) {
		summaryFooterSections.push({
			title: "Hours by Project",
			items: Array.from(projectTotals.entries()).map(([label, mins]) => ({
				label,
				value: formatDurationMinutes(mins),
			})),
		});
	}
	if (workTypeTotals.size > 0) {
		summaryFooterSections.push({
			title: "Hours by Type of Work",
			items: Array.from(workTypeTotals.entries()).map(([label, mins]) => ({
				label,
				value: formatDurationMinutes(mins),
			})),
		});
	}

	return {
		title: isSingle ? "Timesheet Report" : "Timesheets Report",
		subtitle: single
			? `${single.employeeCode} · ${single.periodStart} to ${single.periodEnd}`
			: `${params.timesheets.length} periods`,
		fileName: single
			? `timesheet-${single.employeeCode}-${single.periodStart}-to-${single.periodEnd}`
			: `timesheets-export-${dateStr}`,
		locale: "en",
		forceTableLayout: true,
		reportHeaderFields,
		columns,
		totalsRow: {
			workDate: "Total Hours",
			duration: formatDurationMinutes(grandTotalMinutes),
		},
		summaryFooterSections,
		singleRecordSections: [],
		rows,
		metadata: {
			generatedAt,
			generatedBy: params.generatedBy,
			emptyValuePlaceholder: "—",
		},
	};
}
