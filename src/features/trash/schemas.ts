import { z } from "zod";

export const TRASH_ENTITY_TYPES = [
	"organization",
	"employee",
	"project",
	"timesheet",
	"timesheet_entry",
	"employee_role",
] as const;

export type TrashEntityType = (typeof TRASH_ENTITY_TYPES)[number];

export const TRASH_FILTER_TYPES = ["all", ...TRASH_ENTITY_TYPES] as const;
export type TrashFilterType = (typeof TRASH_FILTER_TYPES)[number];

export const listTrashQuerySchema = z.object({
	entityType: z.enum(TRASH_FILTER_TYPES).default("all"),
	organizationId: z.string().trim().min(1).optional().nullable(),
	search: z.string().trim().max(120).optional().nullable(),
	page: z.coerce.number().int().min(1).default(1),
	pageSize: z.coerce
		.number()
		.int()
		.refine((n) => n === 10 || n === 20 || n === 50, {
			message: "Page size must be 10, 20, or 50",
		})
		.default(20),
});

export type ListTrashQueryInput = z.infer<typeof listTrashQuerySchema>;

export const trashTargetItemSchema = z.object({
	entityType: z.enum(TRASH_ENTITY_TYPES),
	id: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export type TrashTargetItem = z.infer<typeof trashTargetItemSchema>;

export const trashBulkActionSchema = z.object({
	items: z.array(trashTargetItemSchema).min(1).max(100),
});

export type TrashBulkActionInput = z.infer<typeof trashBulkActionSchema>;
