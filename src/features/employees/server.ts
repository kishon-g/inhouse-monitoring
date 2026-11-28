import { createServerFn } from "@tanstack/react-start";
import {
	createEmployeeRoleSchema,
	createEmployeeSchema,
	employeeIdSchema,
	orgScopedListSchema,
	updateEmployeeRoleSchema,
	updateEmployeeSchema,
} from "#/features/employees/schemas";
import {
	createEmployee,
	createEmployeeRole,
	deleteEmployee,
	deleteEmployeeRole,
	getEmployeeById,
	listEmployeeRoles,
	listEmployees,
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
		return deleteEmployeeRole(data.id, data.organizationId);
	});

export const listEmployeesFn = createServerFn({ method: "POST" })
	.validator(orgScopedListSchema)
	.handler(async ({ data }) => {
		return listEmployees(data.organizationId);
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
		return deleteEmployee(data.id, data.organizationId);
	});
