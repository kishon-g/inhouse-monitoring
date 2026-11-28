import {
	EmailHeading,
	EmailLayout,
	EmailText,
} from "#/server/email/templates/components/email-layout";

export interface EmailChangedNoticeEmailProps {
	recipientName?: string;
	newEmail: string;
}

export function EmailChangedNoticeEmail({
	recipientName,
	newEmail,
}: EmailChangedNoticeEmailProps) {
	const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";

	return (
		<EmailLayout
			previewText="Your Inhouse Monitoring email address was changed"
			footerNote="If you did not authorize this change, contact a Super Admin immediately."
		>
			<EmailHeading>Email Address Updated</EmailHeading>
			<EmailText>{greeting}</EmailText>
			<EmailText>
				Your Inhouse Monitoring account email has been changed to{" "}
				<strong>{newEmail}</strong>.
			</EmailText>
		</EmailLayout>
	);
}

EmailChangedNoticeEmail.PreviewProps = {
	recipientName: "Admin",
	newEmail: "new@example.com",
} satisfies EmailChangedNoticeEmailProps;

export default EmailChangedNoticeEmail;
