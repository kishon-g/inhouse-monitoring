import { createServerFn } from "@tanstack/react-start";
import { dashboardFilterSchema } from "#/features/dashboard/schemas";
import {
	getDashboardContext,
	getEmployeeCharts,
	getEmployeeSummary,
	getOrgAdminCharts,
	getOrgAdminSummary,
	getSuperAdminCharts,
	getSuperAdminSummary,
} from "#/server/services/dashboard.service";

export const getDashboardContextFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getDashboardContext();
	},
);

export const getSuperAdminSummaryFn = createServerFn({ method: "POST" })
	.validator(dashboardFilterSchema)
	.handler(async ({ data }) => {
		return getSuperAdminSummary(data);
	});

export const getSuperAdminChartsFn = createServerFn({ method: "POST" })
	.validator(dashboardFilterSchema)
	.handler(async ({ data }) => {
		return getSuperAdminCharts(data);
	});

export const getOrgAdminSummaryFn = createServerFn({ method: "POST" })
	.validator(dashboardFilterSchema)
	.handler(async ({ data }) => {
		return getOrgAdminSummary(data);
	});

export const getOrgAdminChartsFn = createServerFn({ method: "POST" })
	.validator(dashboardFilterSchema)
	.handler(async ({ data }) => {
		return getOrgAdminCharts(data);
	});

export const getEmployeeSummaryFn = createServerFn({ method: "POST" })
	.validator(dashboardFilterSchema)
	.handler(async ({ data }) => {
		return getEmployeeSummary(data);
	});

export const getEmployeeChartsFn = createServerFn({ method: "POST" })
	.validator(dashboardFilterSchema)
	.handler(async ({ data }) => {
		return getEmployeeCharts(data);
	});
