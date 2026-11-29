import { z } from "zod";

export const TIMESHEET_STATUSES = [
	"DRAFT",
	"SUBMITTED",
	"APPROVED",
	"REJECTED",
] as const;

export const TIMESHEET_WORK_TYPES = [
	"DEVELOPMENT",
	"QA",
	"DESIGN",
	"MEETING",
	"SUPPORT",
	"DOCUMENTATION",
	"GENERIC",
	"OTHER",
] as const;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseClockTimeToMinutes(time: string): number {
	const match = CLOCK_TIME_REGEX.exec(time.trim());
	if (!match) {
		throw new Error(`Invalid clock time '${time}'`);
	}
	return Number(match[1]) * 60 + Number(match[2]);
}

export function computeDurationMinutes(
	fromTime: string,
	toTime: string,
): number {
	return parseClockTimeToMinutes(toTime) - parseClockTimeToMinutes(fromTime);
}

export function hasOverlappingEntriesForDate(
	entries: ReadonlyArray<{
		workDate: string;
		fromTime: string;
		toTime: string;
	}>,
): boolean {
	const byDate = new Map<string, Array<{ start: number; end: number }>>();
	for (const entry of entries) {
		const start = parseClockTimeToMinutes(entry.fromTime);
		const end = parseClockTimeToMinutes(entry.toTime);
		const list = byDate.get(entry.workDate) ?? [];
		list.push({ start, end });
		byDate.set(entry.workDate, list);
	}

	for (const intervals of byDate.values()) {
		intervals.sort((a, b) => a.start - b.start);
		let totalForDay = 0;
		for (let i = 0; i < intervals.length; i++) {
			const current = intervals[i];
			totalForDay += current.end - current.start;
			if (totalForDay > 1440) {
				return true;
			}
			if (i > 0 && current.start < intervals[i - 1].end) {
				return true;
			}
		}
	}
	return false;
}

export const timesheetEntryInputSchema = z
	.object({
		workDate: z.string().trim().regex(ISO_DATE_REGEX, "Invalid date"),
		fromTime: z.string().trim().regex(CLOCK_TIME_REGEX, "Invalid from time"),
		toTime: z.string().trim().regex(CLOCK_TIME_REGEX, "Invalid to time"),
		projectId: z.string().trim().min(1, "Project is required"),
		workType: z.enum(TIMESHEET_WORK_TYPES),
		description: z.string().trim().min(2).max(1000),
	})
	.refine((e) => computeDurationMinutes(e.fromTime, e.toTime) > 0, {
		message: "To time must be strictly after from time",
		path: ["toTime"],
	});

export type TimesheetEntryInput = z.infer<typeof timesheetEntryInputSchema>;

export const saveTimesheetDraftSchema = z
	.object({
		timesheetId: z.string().trim().min(1).optional().nullable(),
		organizationId: z.string().trim().min(1).optional().nullable(),
		periodStart: z.string().trim().regex(ISO_DATE_REGEX),
		periodEnd: z.string().trim().regex(ISO_DATE_REGEX),
		notes: z
			.string()
			.trim()
			.max(500)
			.optional()
			.nullable()
			.transform((v) => (v && v.length > 0 ? v : null)),
		entries: z.array(timesheetEntryInputSchema).max(200),
	})
	.refine((d) => d.periodEnd >= d.periodStart, {
		message: "Period end must be on or after period start",
		path: ["periodEnd"],
	})
	.refine(
		(d) =>
			d.entries.every(
				(e) => e.workDate >= d.periodStart && e.workDate <= d.periodEnd,
			),
		{
			message: "Every entry date must fall within the timesheet period",
			path: ["entries"],
		},
	)
	.refine((d) => !hasOverlappingEntriesForDate(d.entries), {
		message: "Entries on the same date cannot overlap or exceed 24 hours",
		path: ["entries"],
	});

export type SaveTimesheetDraftInput = z.infer<typeof saveTimesheetDraftSchema>;

export const submitTimesheetSchema = z.object({
	timesheetId: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export const reviewTimesheetSchema = z
	.object({
		timesheetId: z.string().trim().min(1),
		organizationId: z.string().trim().min(1).optional().nullable(),
		decision: z.enum(["APPROVED", "REJECTED"]),
		rejectionReason: z
			.string()
			.trim()
			.max(500)
			.optional()
			.nullable()
			.transform((v) => (v && v.length > 0 ? v : null)),
	})
	.refine(
		(d) =>
			d.decision !== "REJECTED" ||
			(typeof d.rejectionReason === "string" && d.rejectionReason.length >= 2),
		{
			message: "Rejection reason is required when rejecting a timesheet",
			path: ["rejectionReason"],
		},
	);

export type ReviewTimesheetInput = z.infer<typeof reviewTimesheetSchema>;

export const listTimesheetsSchema = z.object({
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export const exportTimesheetsSchema = z.object({
	timesheetIds: z.array(z.string().trim().min(1)).min(1).max(100),
	format: z.enum(["pdf", "xlsx"]),
	source: z.enum(["my_table", "review_queue", "detail"]).default("my_table"),
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export type ExportTimesheetsInput = z.infer<typeof exportTimesheetsSchema>;

export const deleteTimesheetSchema = z.object({
	id: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
	permanent: z.boolean().optional().default(false),
});

export const deleteTimesheetEntrySchema = z.object({
	id: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
	permanent: z.boolean().optional().default(false),
});
