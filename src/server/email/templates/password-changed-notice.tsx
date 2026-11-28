import {
	EmailHeading,
	EmailLayout,
	EmailText,
} from "#/server/email/templates/components/email-layout";

export interface PasswordChangedNoticeEmailProps {
	recipientName?: string;
}

export function PasswordChangedNoticeEmail({
	recipientName,
}: PasswordChangedNoticeEmailProps) {
	const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";

	return (
		<EmailLayout
			previewText="Your Inhouse Monitoring password was changed"
			footerNote="If you did not authorize this change, contact a Super Admin immediately."
		>
			<EmailHeading>Password Changed</EmailHeading>
			<EmailText>{greeting}</EmailText>
			<EmailText>
				Your Inhouse Monitoring account password has been reset. For your
				security, all active sessions on other devices have been signed out.
			</EmailText>
		</EmailLayout>
	);
}

PasswordChangedNoticeEmail.PreviewProps = {
	recipientName: "Kavindi",
} satisfies PasswordChangedNoticeEmailProps;

export default PasswordChangedNoticeEmail;
