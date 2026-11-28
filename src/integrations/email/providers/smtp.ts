import nodemailer from "nodemailer";
import type {
	EmailProvider,
	EmailRecipient,
	SendEmailInput,
	SendEmailResult,
} from "#/integrations/email/types";
import { reportServerError } from "#/integrations/rollbar/server";
import { getServerEnv } from "#/lib/env";

function toNodemailerAddress(recipient: EmailRecipient) {
	const cleanName = recipient.name?.replaceAll(/[\r\n]+/g, " ").trim();
	if (!cleanName) {
		return recipient.email;
	}
	return {
		name: cleanName,
		address: recipient.email,
	};
}

export function createSmtpProvider(): EmailProvider {
	return {
		name: "smtp",

		async send(input: SendEmailInput): Promise<SendEmailResult> {
			const env = getServerEnv();
			const user = env.SMTP_USER;
			const pass = env.SMTP_PASS;
			const senderEmail = env.EMAIL_FROM ?? user;
			const senderName = env.EMAIL_FROM_NAME;

			if (!user) {
				throw new Error(
					"SMTP_USER is not configured. Add SMTP_USER to your server environment to send transactional emails.",
				);
			}

			if (!pass) {
				throw new Error(
					"SMTP_PASS is not configured. Add SMTP_PASS (e.g. Gmail App Password) to your server environment to send transactional emails.",
				);
			}

			if (!senderEmail) {
				throw new Error(
					"EMAIL_FROM is not configured. Add EMAIL_FROM or SMTP_USER to your server environment.",
				);
			}

			const host = env.SMTP_HOST;
			const port = env.SMTP_PORT;
			const secure = port === 465;

			const transporter = nodemailer.createTransport({
				host,
				port,
				secure,
				auth: {
					user,
					pass,
				},
			});

			try {
				const info = await transporter.sendMail({
					from: toNodemailerAddress({
						email: senderEmail,
						name: senderName,
					}),
					to: input.to.map(toNodemailerAddress),
					...(input.replyTo
						? { replyTo: toNodemailerAddress(input.replyTo) }
						: {}),
					subject: input.subject,
					html: input.html,
					text: input.text,
				});

				return {
					messageId: info.messageId ?? "",
					provider: "smtp",
				};
			} catch (cause) {
				const message =
					cause instanceof Error ? cause.message : "Unknown SMTP error";
				const error = new Error(`SMTP email delivery failed: ${message}`);
				reportServerError(error, {
					provider: "smtp",
					host,
					port,
					tags: input.tags,
				});
				throw error;
			} finally {
				transporter.close();
			}
		},
	};
}
