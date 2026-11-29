import { describe, expect, it } from "vitest";
import { buildTimesheetExportConfig } from "#/features/timesheets/export/timesheet-export-adapter";
import type { TimesheetExportRecord } from "#/server/repositories/timesheet.repository";

function makeTimesheet(
	overrides: Partial<TimesheetExportRecord> = {},
): TimesheetExportRecord {
	return {
		id: "ts-1",
		organizationId: "org-1",
		organizationName: "Acme Corp",
		employeeId: "emp-1",
		employeeCode: "EMP-0001",
		employeeName: "Amina Perera",
		periodStart: "2026-11-23",
		periodEnd: "2026-11-29",
		status: "APPROVED",
		totalMinutes: 270,
		notes: null,
		submittedAt: new Date("2026-11-29T07:00:00Z"),
		reviewedByUserId: "admin-1",
		reviewedByName: "Kasun Silva",
		reviewedAt: new Date("2026-11-29T08:00:00Z"),
		rejectionReason: null,
		entries: [
			{
				id: "e-1",
				organizationId: "org-1",
				timesheetId: "ts-1",
				workDate: "2026-11-24",
				fromTime: "09:00",
				toTime: "12:00",
				durationMinutes: 180,
				projectId: "proj-1",
				projectCode: "PRJ-01",
				projectName: "Core Platform",
				workType: "DEVELOPMENT",
				description: "Implemented export engine",
			},
			{
				id: "e-2",
				organizationId: "org-1",
				timesheetId: "ts-1",
				workDate: "2026-11-24",
				fromTime: "13:00",
				toTime: "14:30",
				durationMinutes: 90,
				projectId: "proj-1",
				projectCode: "PRJ-01",
				projectName: "Core Platform",
				workType: "QA",
				description: "Wrote unit tests",
			},
		],
		...overrides,
	};
}

describe("timesheet-export-adapter", () => {
	it("builds single-timesheet report with header metadata, 6 entry fields + duration, totalsRow, and breakdowns", () => {
		const config = buildTimesheetExportConfig({
			timesheets: [makeTimesheet()],
			generatedBy: "Amina Perera",
			generatedAt: new Date("2026-11-29T08:00:00Z"),
		});

		expect(config.forceTableLayout).toBe(true);
		expect(config.fileName).toBe("timesheet-EMP-0001-2026-11-23-to-2026-11-29");
		expect(config.columns.map((c) => c.id)).toEqual([
			"workDate",
			"fromTime",
			"toTime",
			"duration",
			"project",
			"workType",
			"description",
		]);
		expect(config.totalsRow).toEqual({
			workDate: "Total Hours",
			duration: "4h 30m (4.50h)",
		});
		expect(
			config.reportHeaderFields?.some((f) => f.label === "Reviewed By"),
		).toBe(true);
		expect(config.summaryFooterSections?.length).toBe(2);
	});

	it("builds multi-timesheet report with employee, period, and status columns", () => {
		const config = buildTimesheetExportConfig({
			timesheets: [
				makeTimesheet(),
				makeTimesheet({ id: "ts-2", employeeCode: "EMP-0002" }),
			],
			generatedBy: "Admin User",
			generatedAt: new Date("2026-11-29T08:00:00Z"),
		});

		expect(config.fileName).toBe("timesheets-export-2026-11-29");
		expect(config.columns.slice(0, 3).map((c) => c.id)).toEqual([
			"employee",
			"period",
			"status",
		]);
		expect(config.rows.length).toBe(4);
	});
});
