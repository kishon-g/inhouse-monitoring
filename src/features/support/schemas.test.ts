import { describe, expect, it } from "vitest";
import {
	SUPPORT_MESSAGE_MAX_LENGTH,
	SUPPORT_REQUEST_TYPES,
	SUPPORT_SUBJECT_MAX_LENGTH,
	supportRequestSchema,
} from "#/features/support/schemas";

describe("supportRequestSchema", () => {
	it("accepts every defined support request type and trims fields", () => {
		for (const type of SUPPORT_REQUEST_TYPES) {
			const parsed = supportRequestSchema.parse({
				type,
				subject: "  Need help with export  ",
				message: "  Steps to reproduce the issue in detail.  ",
				currentPath: "  /beneficiaries  ",
			});

			expect(parsed).toEqual({
				type,
				subject: "Need help with export",
				message: "Steps to reproduce the issue in detail.",
				currentPath: "/beneficiaries",
			});
		}
	});

	it("accepts exact boundary lengths (150-char subject and 1000-char message)", () => {
		const parsed = supportRequestSchema.parse({
			type: "feature_request",
			subject: "a".repeat(SUPPORT_SUBJECT_MAX_LENGTH),
			message: "b".repeat(SUPPORT_MESSAGE_MAX_LENGTH),
		});

		expect(parsed.subject).toHaveLength(150);
		expect(parsed.message).toHaveLength(1000);
	});

	it("rejects invalid types, short/blank inputs, and oversized subject or message", () => {
		expect(
			supportRequestSchema.safeParse({
				type: "invalid_type",
				subject: "Valid subject",
				message: "Valid message body text.",
			}).success,
		).toBe(false);

		expect(
			supportRequestSchema.safeParse({
				type: "report_bug",
				subject: "  ab  ",
				message: "Valid message body text.",
			}).success,
		).toBe(false);

		expect(
			supportRequestSchema.safeParse({
				type: "report_bug",
				subject: "a".repeat(SUPPORT_SUBJECT_MAX_LENGTH + 1),
				message: "Valid message body text.",
			}).success,
		).toBe(false);

		expect(
			supportRequestSchema.safeParse({
				type: "report_bug",
				subject: "Valid subject",
				message: "   short  ",
			}).success,
		).toBe(false);

		expect(
			supportRequestSchema.safeParse({
				type: "report_bug",
				subject: "Valid subject",
				message: "b".repeat(SUPPORT_MESSAGE_MAX_LENGTH + 1),
			}).success,
		).toBe(false);
	});
});
