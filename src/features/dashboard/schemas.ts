import { z } from "zod";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const optionalIsoDate = z
	.string()
	.trim()
	.regex(ISO_DATE, "Date must use YYYY-MM-DD format")
	.optional()
	.nullable()
	.or(z.literal(""))
	.transform((v) => (v && v.length > 0 ? v : undefined));

export const dashboardFilterSchema = z
	.object({
		organizationId: z
			.string()
			.trim()
			.min(1)
			.optional()
			.nullable()
			.transform((v) => (v && v.length > 0 ? v : undefined)),
		dateFrom: optionalIsoDate,
		dateTo: optionalIsoDate,
	})
	.refine((d) => !d.dateFrom || !d.dateTo || d.dateFrom <= d.dateTo, {
		message: "dateFrom must be on or before dateTo",
		path: ["dateTo"],
	});

export type DashboardFilterInput = z.infer<typeof dashboardFilterSchema>;

export const dashboardSearchSchema = z.object({
	view: z.enum(["org", "personal"]).optional(),
	organizationId: z.string().optional(),
	dateFrom: z.string().optional(),
	dateTo: z.string().optional(),
});

export type DashboardSearchParams = z.infer<typeof dashboardSearchSchema>;
