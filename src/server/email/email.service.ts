import { render } from "@react-email/render";
import {
	type EmailProvider,
	getEmailProvider,
	type SendEmailInput,
	type SendEmailResult,
} from "#/integrations/email";
import { AdminPasswordResetLinkEmail } from "#/server/email/templates/admin-password-reset-link";
import { EmailChangeOtpEmail } from "#/server/email/templates/email-change-otp";
import { EmailChangedNoticeEmail } from "#/server/email/templates/email-changed-notice";
import { PasswordChangedNoticeEmail } from "#/server/email/templates/password-changed-notice";
import { PasswordResetOtpEmail } from "#/server/email/templates/password-reset-otp";
import { SupportRequestEmail } from "#/server/email/templates/support-request";
import { TwoFactorOtpEmail } from "#/server/email/templates/two-factor-otp";
import { UserInviteEmail } from "#/server/email/templates/user-invite";

export interface SendTwoFactorOtpEmailInput {
	toEmail: string;
	toName?: string;
	otp: string;
	expiresInMinutes?: number;
}

function sanitizeHeaderValue(value: string): string {
	return value.replaceAll(/[\r\n]+/g, " ").trim();
}

export async function sendEmail(
	input: SendEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	return provider.send(input);
}

export async function sendTwoFactorOtpEmail(
	input: SendTwoFactorOtpEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const expiresInMinutes = input.expiresInMinutes ?? 5;
	const template = TwoFactorOtpEmail({
		otp: input.otp,
		expiresInMinutes,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: `Your Inhouse Monitoring Security Code is: ${input.otp}`,
			html,
			text,
			tags: ["auth", "2fa-otp"],
		},
		provider,
	);
}

export interface SendEmailChangeOtpInput {
	toEmail: string;
	toName?: string;
	otp: string;
	expiresInMinutes?: number;
}

export async function sendEmailChangeOtpEmail(
	input: SendEmailChangeOtpInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const expiresInMinutes = input.expiresInMinutes ?? 10;
	const template = EmailChangeOtpEmail({
		otp: input.otp,
		expiresInMinutes,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: `Your Inhouse Monitoring Email Verification Code is: ${input.otp}`,
			html,
			text,
			tags: ["auth", "email-change-otp"],
		},
		provider,
	);
}

export async function sendEmailChangedNoticeEmail(
	input: { toEmail: string; toName?: string; newEmail: string },
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const template = EmailChangedNoticeEmail({
		recipientName: input.toName,
		newEmail: input.newEmail,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: "Your Inhouse Monitoring email address was changed",
			html,
			text,
			tags: ["auth", "email-changed-notice"],
		},
		provider,
	);
}

export interface SendSupportRequestEmailInput {
	toEmail: string;
	type: string;
	typeLabel: string;
	subject: string;
	message: string;
	requesterName: string;
	requesterEmail: string;
	requesterRole: string;
	appVersion: string;
	currentPath?: string;
	submittedAt?: Date;
}

export async function sendSupportRequestEmail(
	input: SendSupportRequestEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const submittedAtIso = (input.submittedAt ?? new Date()).toISOString();
	const sanitizedTypeLabel = sanitizeHeaderValue(input.typeLabel);
	const sanitizedSubject = sanitizeHeaderValue(input.subject);

	const template = SupportRequestEmail({
		typeLabel: sanitizedTypeLabel,
		subject: sanitizedSubject,
		message: input.message,
		requesterName: input.requesterName,
		requesterEmail: input.requesterEmail,
		requesterRole: input.requesterRole,
		appVersion: input.appVersion,
		currentPath: input.currentPath,
		submittedAtIso,
	});
	const html = await render(template);

	const textLines = [
		"Inhouse Monitoring Support Request",
		"----------------------------------",
		`Type: ${sanitizedTypeLabel}`,
		`Subject: ${sanitizedSubject}`,
		`From: ${input.requesterName} <${input.requesterEmail}> (${input.requesterRole})`,
		`App Version: ${input.appVersion}`,
		...(input.currentPath ? [`Route: ${input.currentPath}`] : []),
		`Submitted At: ${submittedAtIso}`,
		"",
		"Message:",
		input.message,
	];

	return sendEmail(
		{
			to: [{ email: input.toEmail }],
			replyTo: {
				email: input.requesterEmail,
				name: input.requesterName,
			},
			subject: `[Inhouse Monitoring Support] [${sanitizedTypeLabel}] ${sanitizedSubject}`,
			html,
			text: textLines.join("\n"),
			tags: ["support", input.type],
		},
		provider,
	);
}

export interface SendPasswordResetOtpEmailInput {
	toEmail: string;
	toName?: string;
	otp: string;
	expiresInMinutes?: number;
}

export async function sendPasswordResetOtpEmail(
	input: SendPasswordResetOtpEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const expiresInMinutes = input.expiresInMinutes ?? 10;
	const template = PasswordResetOtpEmail({
		recipientName: input.toName,
		otp: input.otp,
		expiresInMinutes,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: `Your Inhouse Monitoring Password Recovery Code is: ${input.otp}`,
			html,
			text,
			tags: ["auth", "password-reset-otp"],
		},
		provider,
	);
}

export interface SendAdminPasswordResetLinkEmailInput {
	toEmail: string;
	toName?: string;
	resetUrl: string;
	expiresInHours?: number;
}

export async function sendAdminPasswordResetLinkEmail(
	input: SendAdminPasswordResetLinkEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const expiresInHours = input.expiresInHours ?? 24;
	const template = AdminPasswordResetLinkEmail({
		recipientName: input.toName,
		resetUrl: input.resetUrl,
		expiresInHours,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: "Reset your Inhouse Monitoring password",
			html,
			text,
			tags: ["auth", "password-reset-link"],
		},
		provider,
	);
}

export interface SendPasswordChangedNoticeEmailInput {
	toEmail: string;
	toName?: string;
}

export async function sendPasswordChangedNoticeEmail(
	input: SendPasswordChangedNoticeEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const template = PasswordChangedNoticeEmail({
		recipientName: input.toName,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: "Your Inhouse Monitoring password was changed",
			html,
			text,
			tags: ["auth", "password-changed-notice"],
		},
		provider,
	);
}

export interface SendUserInviteEmailInput {
	toEmail: string;
	toName?: string;
	temporaryPassword: string;
	loginUrl: string;
	expiresInHours?: number;
}

export async function sendUserInviteEmail(
	input: SendUserInviteEmailInput,
	provider: EmailProvider = getEmailProvider(),
): Promise<SendEmailResult> {
	const expiresInHours = input.expiresInHours ?? 24;
	const template = UserInviteEmail({
		recipientName: input.toName,
		email: input.toEmail,
		temporaryPassword: input.temporaryPassword,
		loginUrl: input.loginUrl,
		expiresInHours,
	});
	const [html, text] = await Promise.all([
		render(template),
		render(template, { plainText: true }),
	]);

	return sendEmail(
		{
			to: [
				{
					email: input.toEmail,
					...(input.toName ? { name: input.toName } : {}),
				},
			],
			subject: "You're invited to Inhouse Monitoring",
			html,
			text,
			tags: ["auth", "user-invite"],
		},
		provider,
	);
}
