import {
	EmailCode,
	EmailLayout,
	EmailText,
} from "#/server/email/templates/components/email-layout";

export interface OtpEmailLayoutProps {
	previewText: string;
	codeLabel: string;
	otp: string;
	securityNotice: string;
	footerNote?: string;
}

export function OtpEmailLayout({
	previewText,
	codeLabel,
	otp,
	securityNotice,
	footerNote = "This is an automated security email from Inhouse Monitoring.",
}: OtpEmailLayoutProps) {
	return (
		<EmailLayout previewText={previewText} footerNote={footerNote}>
			<EmailText>{codeLabel}</EmailText>
			<EmailCode code={otp} />
			<EmailText>{securityNotice}</EmailText>
		</EmailLayout>
	);
}
