import {
	EmailButton,
	EmailFallbackLink,
	EmailHeading,
	EmailLayout,
	EmailText,
} from "#/server/email/templates/components/email-layout";

export interface AdminPasswordResetLinkEmailProps {
	recipientName?: string;
	resetUrl: string;
	expiresInHours: number;
}

export function AdminPasswordResetLinkEmail({
	recipientName,
	resetUrl,
	expiresInHours,
}: AdminPasswordResetLinkEmailProps) {
	const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";

	return (
		<EmailLayout
			previewText={`Reset your Inhouse Monitoring password (link expires in ${expiresInHours} hours)`}
			footerNote="If you did not expect this email, contact your administrator immediately. Once you set a new password, all active sessions will be signed out and you will be asked to sign in again."
		>
			<EmailHeading>Reset Your Password</EmailHeading>
			<EmailText>{greeting}</EmailText>
			<EmailText>
				{`An administrator has initiated a password reset for your Inhouse Monitoring account. Click the button below to choose a new password. This single-use link expires in ${expiresInHours} hours.`}
			</EmailText>
			<EmailButton href={resetUrl}>Reset Password</EmailButton>
			<EmailFallbackLink url={resetUrl} />
		</EmailLayout>
	);
}

AdminPasswordResetLinkEmail.PreviewProps = {
	recipientName: "Kavindi",
	resetUrl: "https://registry.example.com/reset-password?token=abc123xyz",
	expiresInHours: 24,
} satisfies AdminPasswordResetLinkEmailProps;

export default AdminPasswordResetLinkEmail;
