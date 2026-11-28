import { describe, expect, it, vi } from "vitest";
import type { EmailProvider, SendEmailInput } from "#/integrations/email";
import {
	sendAdminPasswordResetLinkEmail,
	sendEmailChangedNoticeEmail,
	sendEmailChangeOtpEmail,
	sendPasswordChangedNoticeEmail,
	sendPasswordResetOtpEmail,
	sendSupportRequestEmail,
	sendTwoFactorOtpEmail,
	sendUserInviteEmail,
} from "#/server/email/email.service";

describe("sendSupportRequestEmail", () => {
	it("escapes HTML, preserves line breaks, strips subject newlines, and sets replyTo and tags", async () => {
		const captured: SendEmailInput[] = [];
		const mockProvider: EmailProvider = {
			name: "mock-resend",
			send: vi.fn(async (input: SendEmailInput) => {
				captured.push(input);
				return { messageId: "msg-support-1", provider: "mock-resend" };
			}),
		};

		const result = await sendSupportRequestEmail(
			{
				toEmail: "admin@example.com",
				type: "report_bug",
				typeLabel: "Report a Bug",
				subject: "Export <script>alert(1)</script>\r\nInjected",
				message: "Line 1 with <b>bold</b> & \"quotes\"\nLine 2 'single'",
				requesterName: "Nimal <Admin>",
				requesterEmail: "nimal@example.com",
				requesterRole: "ADMIN",
				appVersion: "v0.1.0",
				currentPath: "/beneficiaries?search=a&b=1",
				submittedAt: new Date("2026-11-24T06:00:00.000Z"),
			},
			mockProvider,
		);

		expect(result).toEqual({
			messageId: "msg-support-1",
			provider: "mock-resend",
		});
		expect(captured).toHaveLength(1);

		const sent = captured[0];
		expect(sent.to).toEqual([{ email: "admin@example.com" }]);
		expect(sent.replyTo).toEqual({
			email: "nimal@example.com",
			name: "Nimal <Admin>",
		});
		expect(sent.subject).toBe(
			"[Inhouse Monitoring Support] [Report a Bug] Export <script>alert(1)</script> Injected",
		);
		expect(sent.subject).not.toMatch(/[\r\n]/);
		expect(sent.tags).toEqual(["support", "report_bug"]);

		// HTML escapes user-controlled values and preserves line breaks
		expect(sent.html).not.toContain("<script>");
		expect(sent.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
		expect(sent.html).toContain(
			"Line 1 with &lt;b&gt;bold&lt;/b&gt; &amp; &quot;quotes&quot;",
		);
		expect(sent.html).toContain("<br/>");
		expect(sent.html).toContain("Line 2 &#x27;single&#x27;");
		expect(sent.html).toContain("Nimal &lt;Admin&gt;");
		expect(sent.html).toContain("/beneficiaries?search=a&amp;b=1");
		expect(sent.html).toContain("2026-11-24T06:00:00.000Z");
		expect(sent.html).toContain('name="color-scheme" content="light dark"');
		expect(sent.html).toContain("prefers-color-scheme: dark");

		// Plain text includes metadata and raw message
		expect(sent.text).toContain("Type: Report a Bug");
		expect(sent.text).toContain(
			"From: Nimal <Admin> <nimal@example.com> (ADMIN)",
		);
		expect(sent.text).toContain("App Version: v0.1.0");
		expect(sent.text).toContain("Route: /beneficiaries?search=a&b=1");
		expect(sent.text).toContain("Line 1 with <b>bold</b>");
	});
});

describe("React Email password recovery templates", () => {
	function createMockProvider() {
		const captured: SendEmailInput[] = [];
		const provider: EmailProvider = {
			name: "mock-resend",
			send: vi.fn(async (input: SendEmailInput) => {
				captured.push(input);
				return { messageId: "msg-react-1", provider: "mock-resend" };
			}),
		};
		return { captured, provider };
	}

	it("renders HTML and plain text for password recovery OTP", async () => {
		const { captured, provider } = createMockProvider();
		await sendPasswordResetOtpEmail(
			{
				toEmail: "super@example.com",
				toName: "Nimal",
				otp: "482910",
				expiresInMinutes: 10,
			},
			provider,
		);

		expect(captured).toHaveLength(1);
		expect(captured[0]?.subject).toBe(
			"Your Inhouse Monitoring Password Recovery Code is: 482910",
		);
		expect(captured[0]?.tags).toEqual(["auth", "password-reset-otp"]);
		expect(captured[0]?.html).toContain("482910");
		expect(captured[0]?.html).toContain("10 minutes");
		expect(captured[0]?.text).toContain("482910");
	});

	it("renders HTML and plain text for 24-hour admin password reset link", async () => {
		const { captured, provider } = createMockProvider();
		const resetUrl =
			"https://registry.example.com/reset-password?token=abc123xyz";
		await sendAdminPasswordResetLinkEmail(
			{
				toEmail: "user@example.com",
				toName: "Kavindi",
				resetUrl,
				expiresInHours: 24,
			},
			provider,
		);

		expect(captured).toHaveLength(1);
		expect(captured[0]?.tags).toEqual(["auth", "password-reset-link"]);
		expect(captured[0]?.html).toContain(resetUrl);
		expect(captured[0]?.html).toContain("24 hours");
		expect(captured[0]?.text).toContain(resetUrl);
	});

	it("renders HTML and plain text for password changed notice", async () => {
		const { captured, provider } = createMockProvider();
		await sendPasswordChangedNoticeEmail(
			{
				toEmail: "user@example.com",
				toName: "Kavindi",
			},
			provider,
		);

		expect(captured).toHaveLength(1);
		expect(captured[0]?.tags).toEqual(["auth", "password-changed-notice"]);
		expect(captured[0]?.html).toContain("Password Changed");
		expect(captured[0]?.text).toContain("signed out");
	});

	it("renders 2FA OTP, email-change OTP, email-changed notice, and support email without optional route", async () => {
		const { captured, provider } = createMockProvider();

		await sendTwoFactorOtpEmail(
			{
				toEmail: "a@example.com",
				toName: "Admin",
				otp: "112233",
				expiresInMinutes: 5,
			},
			provider,
		);
		await sendEmailChangeOtpEmail(
			{
				toEmail: "new@example.com",
				toName: "Admin",
				otp: "445566",
				expiresInMinutes: 10,
			},
			provider,
		);
		await sendEmailChangedNoticeEmail(
			{
				toEmail: "old@example.com",
				toName: "Admin",
				newEmail: "new@example.com",
			},
			provider,
		);
		await sendSupportRequestEmail(
			{
				toEmail: "admin@example.com",
				type: "other",
				typeLabel: "Other",
				subject: "General note",
				message: "Plain support message without route.",
				requesterName: "User",
				requesterEmail: "u@example.com",
				requesterRole: "USER",
				appVersion: "v0.1.0",
			},
			provider,
		);

		expect(captured).toHaveLength(4);
		expect(captured[0]?.subject).toBe(
			"Your Inhouse Monitoring Security Code is: 112233",
		);
		expect(captured[0]?.html).toContain("112233");
		expect(captured[0]?.text).toContain("112233");
		expect(captured[1]?.subject).toBe(
			"Your Inhouse Monitoring Email Verification Code is: 445566",
		);
		expect(captured[1]?.html).toContain("445566");
		expect(captured[1]?.text).toContain("445566");
		expect(captured[2]?.html).toContain("new@example.com");
		expect(captured[2]?.html).toContain("prefers-color-scheme: dark");
		expect(captured[3]?.text).not.toContain("Route:");
	});

	it("renders HTML and plain text for user invite email with light/dark theme support", async () => {
		const { captured, provider } = createMockProvider();
		const loginUrl = "https://registry.example.com/login";
		await sendUserInviteEmail(
			{
				toEmail: "kavin@example.com",
				toName: "Kavin Perera",
				temporaryPassword: "TempPassword1!@#",
				loginUrl,
				expiresInHours: 24,
			},
			provider,
		);

		expect(captured).toHaveLength(1);
		expect(captured[0]?.subject).toBe("You're invited to Inhouse Monitoring");
		expect(captured[0]?.tags).toEqual(["auth", "user-invite"]);
		expect(captured[0]?.html).toContain("Kavin Perera");
		expect(captured[0]?.html).toContain("kavin@example.com");
		expect(captured[0]?.html).toContain("TempPassword1!@#");
		expect(captured[0]?.html).toContain(loginUrl);
		expect(captured[0]?.html).toContain("24 hours");
		expect(captured[0]?.html).toContain(
			'name="color-scheme" content="light dark"',
		);
		expect(captured[0]?.html).toContain("prefers-color-scheme: dark");
		expect(captured[0]?.text).toContain("kavin@example.com");
		expect(captured[0]?.text).toContain("TempPassword1!@#");
		expect(captured[0]?.text).toContain(loginUrl);
		expect(captured[0]?.text).toContain("24 hours");
	});
});
