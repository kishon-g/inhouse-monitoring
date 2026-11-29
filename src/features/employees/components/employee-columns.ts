import type { EmployeeSortColumn } from "#/features/employees/schemas";

export type EmployeeColumnId = "select" | "actions" | EmployeeSortColumn;

export interface EmployeeColumnConfig {
	id: EmployeeColumnId;
	labelKey: string;
	sortable: boolean;
	locked?: boolean;
	superAdminOnly?: boolean;
}

export const EMPLOYEE_COLUMNS_STORAGE_KEY =
	"inhouse_monitoring_employees_columns_v1";

export const EMPLOYEE_COLUMN_CONFIGS: readonly EmployeeColumnConfig[] = [
	{ id: "actions", labelKey: "columns.actions", sortable: false, locked: true },
	{ id: "employeeCode", labelKey: "columns.employeeCode", sortable: true },
	{ id: "employee", labelKey: "columns.employee", sortable: true },
	{
		id: "organizationName",
		labelKey: "columns.organizationName",
		sortable: true,
		superAdminOnly: true,
	},
	{ id: "workEmail", labelKey: "columns.workEmail", sortable: true },
	{ id: "primaryPhone", labelKey: "columns.primaryPhone", sortable: true },
	{
		id: "employeeRoleName",
		labelKey: "columns.employeeRoleName",
		sortable: true,
	},
	{ id: "systemRole", labelKey: "columns.systemRole", sortable: true },
	{ id: "department", labelKey: "columns.department", sortable: true },
	{ id: "jobTitle", labelKey: "columns.jobTitle", sortable: true },
	{
		id: "managerFullName",
		labelKey: "columns.managerFullName",
		sortable: true,
	},
	{ id: "employmentType", labelKey: "columns.employmentType", sortable: true },
	{ id: "workMode", labelKey: "columns.workMode", sortable: true },
	{
		id: "employmentStatus",
		labelKey: "columns.employmentStatus",
		sortable: true,
	},
	{ id: "hireDate", labelKey: "columns.hireDate", sortable: true },
	{ id: "workLocation", labelKey: "columns.workLocation", sortable: true },
	{
		id: "weeklyHoursTarget",
		labelKey: "columns.weeklyHoursTarget",
		sortable: true,
	},
	{
		id: "attachmentCount",
		labelKey: "columns.attachmentCount",
		sortable: true,
	},
	{ id: "createdAt", labelKey: "columns.createdAt", sortable: true },
	{ id: "updatedAt", labelKey: "columns.updatedAt", sortable: true },
] as const;

export interface EmployeeColumnPreferences {
	order: EmployeeColumnId[];
	hidden: EmployeeColumnId[];
}

export function getDefaultColumnPreferences(
	isSuperAdmin: boolean,
): EmployeeColumnPreferences {
	const order = EMPLOYEE_COLUMN_CONFIGS.filter(
		(c) => isSuperAdmin || !c.superAdminOnly,
	).map((c) => c.id);
	return { order, hidden: [] };
}

export function loadColumnPreferences(
	isSuperAdmin: boolean,
): EmployeeColumnPreferences {
	const defaults = getDefaultColumnPreferences(isSuperAdmin);
	if (typeof window === "undefined") return defaults;
	try {
		const raw = window.localStorage.getItem(EMPLOYEE_COLUMNS_STORAGE_KEY);
		if (!raw) return defaults;
		const parsed = JSON.parse(raw) as Partial<EmployeeColumnPreferences>;
		const allowedSet = new Set(defaults.order);
		const savedOrder = Array.isArray(parsed.order)
			? parsed.order.filter(
					(id): id is EmployeeColumnId =>
						id !== "actions" && allowedSet.has(id),
				)
			: [];
		const missing = defaults.order.filter(
			(id) => id !== "actions" && !savedOrder.includes(id),
		);
		const order: EmployeeColumnId[] = ["actions", ...savedOrder, ...missing];
		const hidden = Array.isArray(parsed.hidden)
			? parsed.hidden.filter(
					(id): id is EmployeeColumnId =>
						id !== "actions" && allowedSet.has(id),
				)
			: [];
		return { order, hidden };
	} catch {
		return defaults;
	}
}

export function saveColumnPreferences(prefs: EmployeeColumnPreferences): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(
			EMPLOYEE_COLUMNS_STORAGE_KEY,
			JSON.stringify(prefs),
		);
	} catch {
		// Ignore storage errors
	}
}
