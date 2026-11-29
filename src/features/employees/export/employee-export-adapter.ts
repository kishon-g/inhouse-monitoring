import type { EmployeeColumnId } from "#/features/employees/components/employee-columns";
import type {
	ExportColumnDef,
	ExportDocumentConfig,
	ExportSectionDef,
} from "#/lib/export";
import type { EmployeeExportRecord } from "#/server/repositories/employee.repository";

export const EXCLUDED_EMPLOYEE_EXPORT_COLUMNS = new Set<EmployeeColumnId>([
	"select",
	"actions",
	"attachmentCount",
	"createdAt",
	"updatedAt",
]);

const EMPLOYMENT_TYPE_LABELS: Record<
	EmployeeExportRecord["employmentType"],
	string
> = {
	FULL_TIME: "Full Time",
	PART_TIME: "Part Time",
	CONTRACT: "Contract",
	INTERN: "Intern",
	FREELANCE: "Freelance",
};

const WORK_MODE_LABELS: Record<EmployeeExportRecord["workMode"], string> = {
	ONSITE: "Onsite",
	REMOTE: "Remote",
	HYBRID: "Hybrid",
};

const EMPLOYMENT_STATUS_LABELS: Record<
	EmployeeExportRecord["employmentStatus"],
	string
> = {
	ACTIVE: "Active",
	PROBATION: "Probation",
	ON_LEAVE: "On Leave",
	SUSPENDED: "Suspended",
	TERMINATED: "Terminated",
};

const GENDER_LABELS: Record<
	NonNullable<EmployeeExportRecord["gender"]>,
	string
> = {
	MALE: "Male",
	FEMALE: "Female",
	NON_BINARY: "Non-binary",
	PREFER_NOT_TO_SAY: "Prefer not to say",
};

function formatFullName(row: EmployeeExportRecord): string {
	return `${row.firstName} ${row.lastName}`.trim();
}

const EMPLOYEE_EXPORT_COLUMN_MAP: Partial<
	Record<EmployeeColumnId, ExportColumnDef<EmployeeExportRecord>>
> = {
	employeeCode: {
		id: "employeeCode",
		header: "Employee ID",
		widthWeight: 1.0,
		getValue: (row) => row.employeeCode,
	},
	employee: {
		id: "employee",
		header: "Employee",
		widthWeight: 1.5,
		getValue: formatFullName,
	},
	organizationName: {
		id: "organizationName",
		header: "Organization",
		widthWeight: 1.4,
		getValue: (row) => row.organizationName,
	},
	workEmail: {
		id: "workEmail",
		header: "Work Email",
		widthWeight: 1.6,
		getValue: (row) => row.workEmail,
	},
	primaryPhone: {
		id: "primaryPhone",
		header: "Primary Phone",
		widthWeight: 1.1,
		getValue: (row) => row.primaryPhone,
	},
	employeeRoleName: {
		id: "employeeRoleName",
		header: "Employee Role",
		widthWeight: 1.2,
		getValue: (row) => row.employeeRoleName,
	},
	systemRole: {
		id: "systemRole",
		header: "System Role",
		widthWeight: 0.9,
		getValue: (row) => row.systemRole ?? "—",
	},
	department: {
		id: "department",
		header: "Department",
		widthWeight: 1.1,
		getValue: (row) => row.department ?? "—",
	},
	jobTitle: {
		id: "jobTitle",
		header: "Job Title",
		widthWeight: 1.2,
		getValue: (row) => row.jobTitle,
	},
	managerFullName: {
		id: "managerFullName",
		header: "Reporting Manager",
		widthWeight: 1.3,
		getValue: (row) => row.managerFullName ?? "—",
	},
	employmentType: {
		id: "employmentType",
		header: "Employment Type",
		widthWeight: 1.0,
		getValue: (row) => EMPLOYMENT_TYPE_LABELS[row.employmentType],
	},
	workMode: {
		id: "workMode",
		header: "Work Mode",
		widthWeight: 0.9,
		getValue: (row) => WORK_MODE_LABELS[row.workMode],
	},
	employmentStatus: {
		id: "employmentStatus",
		header: "Status",
		widthWeight: 0.9,
		getValue: (row) => EMPLOYMENT_STATUS_LABELS[row.employmentStatus],
	},
	hireDate: {
		id: "hireDate",
		header: "Hire Date",
		widthWeight: 1.0,
		getValue: (row) => row.hireDate,
	},
	workLocation: {
		id: "workLocation",
		header: "Work Location",
		widthWeight: 1.1,
		getValue: (row) => row.workLocation ?? "—",
	},
	weeklyHoursTarget: {
		id: "weeklyHoursTarget",
		header: "Weekly Hours",
		widthWeight: 0.9,
		align: "right",
		getValue: (row) => `${row.weeklyHoursTarget}h`,
	},
};

export function getExportableEmployeeColumnIds(
	visibleColumnIds: readonly EmployeeColumnId[],
	isSuperAdmin: boolean,
): EmployeeColumnId[] {
	return visibleColumnIds.filter((id) => {
		if (EXCLUDED_EMPLOYEE_EXPORT_COLUMNS.has(id)) return false;
		if (id === "organizationName" && !isSuperAdmin) return false;
		return Boolean(EMPLOYEE_EXPORT_COLUMN_MAP[id]);
	});
}

function buildSingleEmployeeSections(): ExportSectionDef<EmployeeExportRecord>[] {
	return [
		{
			id: "identity",
			title: "Identity & Account",
			fields: [
				{
					label: "Employee Code",
					getValue: (r) => r.employeeCode,
				},
				{
					label: "Full Name",
					getValue: formatFullName,
				},
				{
					label: "Organization",
					getValue: (r) => r.organizationName,
				},
				{
					label: "Work Email",
					getValue: (r) => r.workEmail,
				},
				{
					label: "Personal Email",
					getValue: (r) => r.personalEmail ?? "—",
				},
				{
					label: "Date of Birth",
					getValue: (r) => r.dateOfBirth ?? "—",
				},
				{
					label: "Gender",
					getValue: (r) => (r.gender ? GENDER_LABELS[r.gender] : "—"),
				},
				{
					label: "National ID",
					getValue: (r) => r.nationalId ?? "—",
				},
			],
		},
		{
			id: "contact",
			title: "Contact & Emergency",
			fields: [
				{
					label: "Primary Phone",
					getValue: (r) => r.primaryPhone,
				},
				{
					label: "Secondary Phone",
					getValue: (r) => r.secondaryPhone ?? "—",
				},
				{
					label: "Address",
					getValue: (r) =>
						[
							r.addressStreet1,
							r.addressStreet2,
							r.addressCity,
							r.addressState,
							r.addressPostalCode,
							r.addressCountry,
						]
							.filter((part) => part && part.trim().length > 0)
							.join(", ") || "—",
				},
				{
					label: "Emergency Contact",
					getValue: (r) =>
						[
							r.emergencyContactName,
							r.emergencyContactRelationship
								? `(${r.emergencyContactRelationship})`
								: null,
							r.emergencyContactPhone,
						]
							.filter((part) => part && part.trim().length > 0)
							.join(" ") || "—",
				},
			],
		},
		{
			id: "employment",
			title: "Employment & Role",
			fields: [
				{
					label: "Employee Role",
					getValue: (r) => r.employeeRoleName,
				},
				{
					label: "System Role",
					getValue: (r) => r.systemRole ?? "—",
				},
				{
					label: "Reporting Manager",
					getValue: (r) => r.managerFullName ?? "—",
				},
				{
					label: "Department",
					getValue: (r) => r.department ?? "—",
				},
				{
					label: "Job Title",
					getValue: (r) => r.jobTitle,
				},
				{
					label: "Employment Type",
					getValue: (r) => EMPLOYMENT_TYPE_LABELS[r.employmentType],
				},
				{
					label: "Work Mode",
					getValue: (r) => WORK_MODE_LABELS[r.workMode],
				},
				{
					label: "Status",
					getValue: (r) => EMPLOYMENT_STATUS_LABELS[r.employmentStatus],
				},
				{
					label: "Hire Date",
					getValue: (r) => r.hireDate,
				},
				{
					label: "End Date",
					getValue: (r) => r.endDate ?? "—",
				},
				{
					label: "Work Location",
					getValue: (r) => r.workLocation ?? "—",
				},
				{
					label: "Weekly Hours Target",
					getValue: (r) => `${r.weeklyHoursTarget}h`,
				},
			],
		},
	];
}

export function buildEmployeeExportConfig(params: {
	rows: EmployeeExportRecord[];
	visibleColumnIds: readonly EmployeeColumnId[];
	isSuperAdmin: boolean;
	generatedBy: string;
	generatedAt?: Date;
}): ExportDocumentConfig<EmployeeExportRecord> {
	const generatedAt = params.generatedAt ?? new Date();
	const dateStr = generatedAt.toISOString().slice(0, 10);
	const exportableIds = getExportableEmployeeColumnIds(
		params.visibleColumnIds,
		params.isSuperAdmin,
	);
	const columns = exportableIds
		.map((id) => EMPLOYEE_EXPORT_COLUMN_MAP[id])
		.filter((col): col is ExportColumnDef<EmployeeExportRecord> =>
			Boolean(col),
		);

	const isSingle = params.rows.length === 1;
	const singleRow = isSingle ? params.rows[0] : undefined;

	return {
		title: isSingle ? "Employee Dossier" : "Employees Directory",
		subtitle: singleRow
			? `${singleRow.employeeCode} — ${formatFullName(singleRow)}`
			: `${params.rows.length} employees`,
		fileName: singleRow
			? `employee-${singleRow.employeeCode}-${dateStr}`
			: `employees-export-${dateStr}`,
		locale: "en",
		columns,
		singleRecordBanner: singleRow
			? {
					heading: formatFullName(singleRow),
					code: singleRow.employeeCode,
				}
			: undefined,
		singleRecordSections: buildSingleEmployeeSections(),
		rows: params.rows,
		metadata: {
			generatedAt,
			generatedBy: params.generatedBy,
			emptyValuePlaceholder: "—",
		},
	};
}
