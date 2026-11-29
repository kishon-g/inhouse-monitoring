import { z } from "zod";

export const ORGANIZATION_STATUSES = [
	"ACTIVE",
	"SUSPENDED",
	"ARCHIVED",
] as const;

export const ALLOWED_LOGO_MIME_TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

export const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const optionalTrimmed = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.optional()
		.transform((v) => (v && v.length > 0 ? v : null));

export const createOrganizationSchema = z.object({
	name: z.string().trim().min(2).max(150),
	slug: z
		.string()
		.trim()
		.toLowerCase()
		.min(2)
		.max(60)
		.regex(
			/^[a-z0-9-]+$/,
			"Slug must contain only lowercase letters, numbers, and hyphens",
		),
	industry: optionalTrimmed(100),
	contactEmail: z
		.string()
		.trim()
		.email()
		.optional()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	contactPhone: z
		.string()
		.trim()
		.min(7)
		.max(20)
		.optional()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	website: z
		.string()
		.trim()
		.url()
		.optional()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	address: optionalTrimmed(300),
	timezone: z.string().trim().min(1).max(64).default("UTC"),
	status: z.enum(ORGANIZATION_STATUSES).default("ACTIVE"),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const updateOrganizationSchema = createOrganizationSchema
	.partial()
	.extend({
		id: z.string().trim().min(1),
	});

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const deleteOrganizationSchema = z.object({
	id: z.string().trim().min(1),
	permanent: z.boolean().optional().default(false),
});
