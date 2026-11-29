import { z } from "zod";

export const PROJECT_STATUSES = [
	"PLANNED",
	"ACTIVE",
	"ON_HOLD",
	"COMPLETED",
	"CANCELLED",
] as const;

export const PROJECT_MEMBER_ROLES = [
	"PM",
	"TECH_LEAD",
	"DEV",
	"DESIGNER",
	"QA",
] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const requiredEmployeeIds = (label: string) =>
	z
		.array(z.string().trim().min(1))
		.min(1, `At least one ${label} is required`)
		.transform((ids) => [...new Set(ids)]);

const projectBaseSchema = z.object({
	organizationId: z.string().trim().min(1).optional().nullable(),
	projectCode: z
		.string()
		.trim()
		.min(2)
		.max(32)
		.optional()
		.nullable()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	name: z.string().trim().min(2).max(150),
	description: z.string().trim().min(2).max(2000),
	startDate: z.string().trim().regex(ISO_DATE, "Invalid start date"),
	endDate: z.string().trim().regex(ISO_DATE, "Invalid end date"),
	status: z.enum(PROJECT_STATUSES).default("ACTIVE"),
	pmIds: requiredEmployeeIds("Project Manager (PM)"),
	techLeadIds: requiredEmployeeIds("Tech Lead"),
	devIds: requiredEmployeeIds("Developer"),
	designerIds: requiredEmployeeIds("Designer"),
	qaIds: requiredEmployeeIds("QA"),
});

export const createProjectSchema = projectBaseSchema.refine(
	(d) => d.endDate >= d.startDate,
	{
		message: "End date must be on or after start date",
		path: ["endDate"],
	},
);

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = projectBaseSchema
	.partial()
	.extend({
		id: z.string().trim().min(1),
	})
	.refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, {
		message: "End date must be on or after start date",
		path: ["endDate"],
	});

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const projectOrgScopeSchema = z.object({
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export const projectIdSchema = z.object({
	id: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
	permanent: z.boolean().optional().default(false),
});
