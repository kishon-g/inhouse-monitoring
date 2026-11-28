import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSmtpProvider } from "#/integrations/email/providers/smtp";

const mocks = vi.hoisted(() => ({
	getServerEnv: vi.fn(),
	reportServerError: vi.fn(),
	sendMail: vi.fn(),
	close: vi.fn(),
	createTransport: vi.fn(),
}));

vi.mock("#/lib/env", () => ({
	getServerEnv: mocks.getServerEnv,
}));

vi.mock("#/integrations/rollbar/server", () => ({
	reportServerError: mocks.reportServerError,
}));

vi.mock("nodemailer", () => ({
	default: {
		createTransport: mocks.createTransport,
	},
}));

describe("createSmtpProvider", () => {
	beforeEach(() => {
		mocks.getServerEnv.mockReturnValue({
			EMAIL_FROM: "inhousemonitoring@gmail.com",
			EMAIL_FROM_NAME: "Inhouse Monitoring",
			SMTP_HOST: "smtp.gmail.com",
			SMTP_PORT: 465,
			SMTP_USER: "inhousemonitoring@gmail.com",
			SMTP_PASS: "abcd efgh ijkl mnop",
		});
		mocks.sendMail.mockResolvedValue({ messageId: "<smtp-msg-123@gmail.com>" });
		mocks.createTransport.mockReturnValue({
			sendMail: mocks.sendMail,
			close: mocks.close,
		});
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("creates an SMTP transport and sends formatted addresses and replyTo", async () => {
		const provider = createSmtpProvider();

		const result = await provider.send({
			to: [{ email: "admin@example.com", name: "Admin User" }],
			replyTo: { email: "staff@example.com", name: "Kamal Staff" },
			subject: "Support test",
			html: "<p>Hello</p>",
			text: "Hello",
			tags: ["support", "report_bug"],
		});

		expect(result).toEqual({
			messageId: "<smtp-msg-123@gmail.com>",
			provider: "smtp",
		});
		expect(mocks.createTransport).toHaveBeenCalledWith({
			host: "smtp.gmail.com",
			port: 465,
			secure: true,
			auth: {
				user: "inhousemonitoring@gmail.com",
				pass: "abcd efgh ijkl mnop",
			},
		});
		expect(mocks.sendMail).toHaveBeenCalledWith({
			from: {
				name: "Inhouse Monitoring",
				address: "inhousemonitoring@gmail.com",
			},
			to: [{ name: "Admin User", address: "admin@example.com" }],
			replyTo: { name: "Kamal Staff", address: "staff@example.com" },
			subject: "Support test",
			html: "<p>Hello</p>",
			text: "Hello",
		});
		expect(mocks.close).toHaveBeenCalledTimes(1);
	});

	it("falls back to SMTP_USER when EMAIL_FROM is omitted and sets secure=false for port 587", async () => {
		mocks.getServerEnv.mockReturnValueOnce({
			EMAIL_FROM: undefined,
			EMAIL_FROM_NAME: "Inhouse Monitoring",
			SMTP_HOST: "smtp.gmail.com",
			SMTP_PORT: 587,
			SMTP_USER: "fallback@gmail.com",
			SMTP_PASS: "app-password",
		});

		const provider = createSmtpProvider();
		await provider.send({
			to: [{ email: "user@example.com" }],
			subject: "OTP code",
			html: "<p>123456</p>",
			text: "123456",
		});

		expect(mocks.createTransport).toHaveBeenCalledWith(
			expect.objectContaining({ port: 587, secure: false }),
		);
		expect(mocks.sendMail).toHaveBeenCalledWith(
			expect.objectContaining({
				from: { name: "Inhouse Monitoring", address: "fallback@gmail.com" },
				to: ["user@example.com"],
			}),
		);
	});

	it("throws clear configuration errors when SMTP_USER or SMTP_PASS is missing", async () => {
		const provider = createSmtpProvider();

		mocks.getServerEnv.mockReturnValueOnce({
			EMAIL_FROM: "a@gmail.com",
			EMAIL_FROM_NAME: "Inhouse Monitoring",
			SMTP_HOST: "smtp.gmail.com",
			SMTP_PORT: 465,
			SMTP_USER: undefined,
			SMTP_PASS: "app-password",
		});
		await expect(
			provider.send({
				to: [{ email: "a@b.com" }],
				subject: "Test",
				html: "<p>Hi</p>",
				text: "Hi",
			}),
		).rejects.toThrow(/SMTP_USER is not configured/);

		mocks.getServerEnv.mockReturnValueOnce({
			EMAIL_FROM: "a@gmail.com",
			EMAIL_FROM_NAME: "Inhouse Monitoring",
			SMTP_HOST: "smtp.gmail.com",
			SMTP_PORT: 465,
			SMTP_USER: "a@gmail.com",
			SMTP_PASS: undefined,
		});
		await expect(
			provider.send({
				to: [{ email: "a@b.com" }],
				subject: "Test",
				html: "<p>Hi</p>",
				text: "Hi",
			}),
		).rejects.toThrow(/SMTP_PASS is not configured/);
	});

	it("reports SMTP send errors to Rollbar and closes the transport", async () => {
		mocks.sendMail.mockRejectedValueOnce(new Error("Invalid login"));

		const provider = createSmtpProvider();
		await expect(
			provider.send({
				to: [{ email: "a@b.com" }],
				subject: "Test",
				html: "<p>Hi</p>",
				text: "Hi",
				tags: ["auth"],
			}),
		).rejects.toThrow(/SMTP email delivery failed: Invalid login/);
		expect(mocks.reportServerError).toHaveBeenCalledTimes(1);
		expect(mocks.close).toHaveBeenCalledTimes(1);
	});
});
