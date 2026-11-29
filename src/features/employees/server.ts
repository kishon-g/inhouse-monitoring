import { createServerFn } from "@tanstack/react-start";
import {
	bulkDeleteEmployeesSchema,
	createEmployeeRoleSchema,
	createEmployeeSchema,
	employeeIdSchema,
	exportEmployeesSchema,
	getEmployeeDetailsSchema,
	listEmployeesQuerySchema,
	orgScopedListSchema,
	updateEmployeeRoleSchema,
	updateEmployeeSchema,
} from "#/features/employees/schemas";
import {
	createEmployee,
	createEmployeeRole,
	deleteEmployee,
	deleteEmployeeRole,
	deleteEmployeesBulk,
	getEmployeeById,
	getEmployeeDetails,
	getEmployeeFilterOptions,
	getEmployeesForExport,
	listEmployeeRoles,
	listEmployeesPaginated,
	updateEmployee,
	updateEmployeeRole,
} from "#/server/services/employee.service";

export const listEmployeeRolesFn = createServerFn({ method: "POST" })
	.validator(orgScopedListSchema)
	.handler(async ({ data }) => {
		return listEmployeeRoles(data.organizationId);
	});

export const createEmployeeRoleFn = createServerFn({ method: "POST" })
	.validator(createEmployeeRoleSchema)
	.handler(async ({ data }) => {
		return createEmployeeRole(data);
	});

export const updateEmployeeRoleFn = createServerFn({ method: "POST" })
	.validator(updateEmployeeRoleSchema)
	.handler(async ({ data }) => {
		return updateEmployeeRole(data);
	});

export const deleteEmployeeRoleFn = createServerFn({ method: "POST" })
	.validator(employeeIdSchema)
	.handler(async ({ data }) => {
		return deleteEmployeeRole(data.id, data.organizationId, {
			permanent: data.permanent,
		});
	});

export const listEmployeesFn = createServerFn({ method: "POST" })
	.validator(listEmployeesQuerySchema)
	.handler(async ({ data }) => {
		return listEmployeesPaginated(data);
	});

export const getEmployeeFilterOptionsFn = createServerFn({
	method: "GET",
}).handler(async () => {
	return getEmployeeFilterOptions();
});

export const getEmployeeDetailsFn = createServerFn({ method: "POST" })
	.validator(getEmployeeDetailsSchema)
	.handler(async ({ data }) => {
		return getEmployeeDetails(data.id, data.organizationId);
	});

export const deleteEmployeesBulkFn = createServerFn({ method: "POST" })
	.validator(bulkDeleteEmployeesSchema)
	.handler(async ({ data }) => {
		return deleteEmployeesBulk(data.ids, data.organizationId, {
			permanent: data.permanent,
		});
	});

export const getEmployeeByIdFn = createServerFn({ method: "POST" })
	.validator(employeeIdSchema)
	.handler(async ({ data }) => {
		return getEmployeeById(data.id, data.organizationId);
	});

export const createEmployeeFn = createServerFn({ method: "POST" })
	.validator(createEmployeeSchema)
	.handler(async ({ data }) => {
		return createEmployee(data);
	});

export const updateEmployeeFn = createServerFn({ method: "POST" })
	.validator(updateEmployeeSchema)
	.handler(async ({ data }) => {
		return updateEmployee(data);
	});

export const deleteEmployeeFn = createServerFn({ method: "POST" })
	.validator(employeeIdSchema)
	.handler(async ({ data }) => {
		return deleteEmployee(data.id, data.organizationId, {
			permanent: data.permanent,
		});
	});

export const getEmployeesForExportFn = createServerFn({ method: "POST" })
	.validator(exportEmployeesSchema)
	.handler(async ({ data }) => {
		return getEmployeesForExport(data);
	});
