import { z } from "zod";

export const SUPPORT_REQUEST_TYPES = [
	"feature_request",
	"report_bug",
	"technical_support",
	"account_access",
	"general_inquiry",
	"other",
] as const;

export type SupportRequestType = (typeof SUPPORT_REQUEST_TYPES)[number];

export const SUPPORT_REQUEST_TYPE_LABELS: Record<SupportRequestType, string> = {
	feature_request: "Feature Request",
	report_bug: "Report a Bug",
	technical_support: "Technical Support",
	account_access: "Account & Access",
	general_inquiry: "General Inquiry",
	other: "Other",
};

export const SUPPORT_SUBJECT_MIN_LENGTH = 3;
export const SUPPORT_SUBJECT_MAX_LENGTH = 150;
export const SUPPORT_MESSAGE_MIN_LENGTH = 10;
export const SUPPORT_MESSAGE_MAX_LENGTH = 1000;

export const supportRequestSchema = z.object({
	type: z.enum(SUPPORT_REQUEST_TYPES),
	subject: z
		.string()
		.trim()
		.min(SUPPORT_SUBJECT_MIN_LENGTH)
		.max(SUPPORT_SUBJECT_MAX_LENGTH),
	message: z
		.string()
		.trim()
		.min(SUPPORT_MESSAGE_MIN_LENGTH)
		.max(SUPPORT_MESSAGE_MAX_LENGTH),
	currentPath: z.string().trim().max(255).optional(),
});

export type SupportRequestInput = z.infer<typeof supportRequestSchema>;
