import { createServerFn } from "@tanstack/react-start";
import {
	deleteTimesheetEntrySchema,
	deleteTimesheetSchema,
	exportTimesheetsSchema,
	listTimesheetsSchema,
	reviewTimesheetSchema,
	saveTimesheetDraftSchema,
	submitTimesheetSchema,
} from "#/features/timesheets/schemas";
import {
	deleteTimesheet,
	deleteTimesheetEntry,
	getTimesheetsForExport,
	listMyAssignedProjects,
	listMyTimesheets,
	listReviewQueueTimesheets,
	reviewTimesheet,
	saveTimesheetDraft,
	submitTimesheet,
} from "#/server/services/timesheet.service";

export const listMyTimesheetsFn = createServerFn({ method: "POST" })
	.validator(listTimesheetsSchema)
	.handler(async ({ data }) => {
		return listMyTimesheets(data.organizationId);
	});

export const listMyAssignedProjectsFn = createServerFn({ method: "POST" })
	.validator(listTimesheetsSchema)
	.handler(async ({ data }) => {
		return listMyAssignedProjects(data.organizationId);
	});

export const listReviewQueueTimesheetsFn = createServerFn({ method: "POST" })
	.validator(listTimesheetsSchema)
	.handler(async ({ data }) => {
		return listReviewQueueTimesheets(data.organizationId);
	});

export const saveTimesheetDraftFn = createServerFn({ method: "POST" })
	.validator(saveTimesheetDraftSchema)
	.handler(async ({ data }) => {
		return saveTimesheetDraft(data);
	});

export const submitTimesheetFn = createServerFn({ method: "POST" })
	.validator(submitTimesheetSchema)
	.handler(async ({ data }) => {
		return submitTimesheet(data.timesheetId, data.organizationId);
	});

export const reviewTimesheetFn = createServerFn({ method: "POST" })
	.validator(reviewTimesheetSchema)
	.handler(async ({ data }) => {
		return reviewTimesheet(data);
	});

export const getTimesheetsForExportFn = createServerFn({ method: "POST" })
	.validator(exportTimesheetsSchema)
	.handler(async ({ data }) => {
		return getTimesheetsForExport(data);
	});

export const deleteTimesheetFn = createServerFn({ method: "POST" })
	.validator(deleteTimesheetSchema)
	.handler(async ({ data }) => {
		return deleteTimesheet(data.id, data.organizationId, {
			permanent: data.permanent,
		});
	});

export const deleteTimesheetEntryFn = createServerFn({ method: "POST" })
	.validator(deleteTimesheetEntrySchema)
	.handler(async ({ data }) => {
		return deleteTimesheetEntry(data.id, data.organizationId, {
			permanent: data.permanent,
		});
	});
