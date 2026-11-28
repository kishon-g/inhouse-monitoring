import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ZodType } from "zod";
import { getServerEnv } from "#/lib/env";
import { recordAuditLog } from "#/server/audit/audit.service";
import { requireAuth } from "#/server/auth/guards";
import { sendSupportRequestEmail } from "#/server/email/email.service";
import { submitSupportRequest } from "#/server/services/support.service";

vi.mock("@tanstack/react-start", () => ({
	createServerFn: (opts?: { method?: string }) => {
		let validatorSchema: ZodType | undefined;
		const builder = {
			validator(schema: ZodType) {
				validatorSchema = schema;
				return builder;
			},
			handler(fn: (ctx: { data: unknown }) => Promise<unknown>) {
				return {
					__method: opts?.method ?? "GET",
					invoke: async (rawData?: unknown) => {
						const parsed = validatorSchema
							? validatorSchema.parse(rawData)
							: rawData;
						return fn({ data: parsed });
					},
				};
			},
		};
		return builder;
	},
}));

vi.mock("#/server/auth/guards", () => ({
	requireAuth: vi.fn(),
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: vi.fn(),
}));

vi.mock("#/server/email/email.service", () => ({
	sendSupportRequestEmail: vi.fn(),
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: vi.fn(),
}));

const mockSession = {
	user: {
		id: "user-1",
		name: "Kamal Perera",
		email: "kamal@example.com",
		role: "USER" as const,
	},
};

describe("submitSupportRequest", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("rejects unauthenticated callers before reading env or sending email", async () => {
		vi.mocked(requireAuth).mockRejectedValueOnce(new Error("Unauthorized"));

		await expect(
			submitSupportRequest({
				type: "report_bug",
				subject: "Button does not respond",
				message: "Clicking export on beneficiaries table does nothing.",
			}),
		).rejects.toThrow("Unauthorized");

		expect(sendSupportRequestEmail).not.toHaveBeenCalled();
		expect(recordAuditLog).not.toHaveBeenCalled();
	});

	it("fails cleanly when ADMINISTRATOR_EMAIL is not configured", async () => {
		vi.mocked(requireAuth).mockResolvedValueOnce(mockSession as never);
		vi.mocked(getServerEnv).mockReturnValueOnce({
			ADMINISTRATOR_EMAIL: undefined,
		} as never);
		const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

		await expect(
			submitSupportRequest({
				type: "feature_request",
				subject: "Add keyboard shortcuts",
				message: "Please add shortcuts for navigating the beneficiaries list.",
			}),
		).rejects.toThrow(
			"Support email is not configured. Please contact your administrator.",
		);

		expect(sendSupportRequestEmail).not.toHaveBeenCalled();
		expect(recordAuditLog).not.toHaveBeenCalled();
		warnSpy.mockRestore();
	});

	it("dispatches the support email to ADMINISTRATOR_EMAIL and records an audit log entry", async () => {
		vi.mocked(requireAuth).mockResolvedValueOnce(mockSession as never);
		vi.mocked(getServerEnv).mockReturnValueOnce({
			ADMINISTRATOR_EMAIL: "admin@inhousemonitoring.io",
		} as never);
		vi.mocked(sendSupportRequestEmail).mockResolvedValueOnce({
			messageId: "re_msg_99",
			provider: "resend",
		});
		vi.mocked(recordAuditLog).mockResolvedValueOnce();

		const result = await submitSupportRequest({
			type: "technical_support",
			subject: "Cannot upload proof letter",
			message: "Receiving an error when uploading a 4MB PDF proof letter.",
			currentPath: "/beneficiaries/new",
		});

		expect(result).toEqual({
			success: true,
			messageId: "re_msg_99",
		});

		expect(sendSupportRequestEmail).toHaveBeenCalledWith(
			expect.objectContaining({
				toEmail: "admin@inhousemonitoring.io",
				type: "technical_support",
				typeLabel: "Technical Support",
				subject: "Cannot upload proof letter",
				message: "Receiving an error when uploading a 4MB PDF proof letter.",
				requesterName: "Kamal Perera",
				requesterEmail: "kamal@example.com",
				requesterRole: "USER",
				currentPath: "/beneficiaries/new",
			}),
		);

		expect(recordAuditLog).toHaveBeenCalledWith({
			actorId: "user-1",
			action: "support.submitted",
			resource: "support",
			resourceId: "re_msg_99",
			metadata: {
				type: "technical_support",
				subject: "Cannot upload proof letter",
				messageLength: 57,
			},
		});
	});

	it("wires submitSupportRequestFn as POST with supportRequestSchema and falls back resourceId to 'email'", async () => {
		const { submitSupportRequestFn } = await import(
			"#/features/support/server"
		);
		const fn = submitSupportRequestFn as unknown as {
			__method: string;
			invoke: (rawData?: unknown) => Promise<unknown>;
		};

		expect(fn.__method).toBe("POST");
		vi.mocked(requireAuth).mockResolvedValueOnce(mockSession as never);
		vi.mocked(getServerEnv).mockReturnValueOnce({
			ADMINISTRATOR_EMAIL: "admin@inhousemonitoring.io",
		} as never);
		vi.mocked(sendSupportRequestEmail).mockResolvedValueOnce({
			messageId: "",
			provider: "resend",
		});
		vi.mocked(recordAuditLog).mockResolvedValueOnce();

		await expect(
			fn.invoke({
				type: "general_inquiry",
				subject: "Question about roles",
				message: "How do I request access to export beneficiaries?",
			}),
		).resolves.toEqual({ success: true, messageId: "" });

		expect(recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				resourceId: "email",
			}),
		);
	});
});
