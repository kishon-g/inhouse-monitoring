import {
	EmailButton,
	EmailDetailCard,
	EmailFallbackLink,
	EmailHeading,
	EmailLayout,
	EmailText,
} from "#/server/email/templates/components/email-layout";

export interface UserInviteEmailProps {
	recipientName?: string;
	email: string;
	temporaryPassword: string;
	loginUrl: string;
	expiresInHours?: number;
}

export function UserInviteEmail({
	recipientName,
	email,
	temporaryPassword,
	loginUrl,
	expiresInHours = 24,
}: UserInviteEmailProps) {
	const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";

	return (
		<EmailLayout
			previewText={`You're invited to Inhouse Monitoring (temporary credentials expire in ${expiresInHours} hours)`}
			footerNote="This is an automated invitation email from Inhouse Monitoring. If you were not expecting this invitation, you can safely ignore this email."
		>
			<EmailHeading>You're Invited to Inhouse Monitoring</EmailHeading>
			<EmailText>{greeting}</EmailText>
			<EmailText>
				An administrator has created an account for you on Inhouse Monitoring.
				Use the credentials below to sign in and complete your account setup.
			</EmailText>

			<EmailDetailCard
				items={[
					{ label: "Application URL", value: loginUrl, href: loginUrl },
					{ label: "Email", value: email },
					{
						label: "Temporary password",
						value: temporaryPassword,
						monospace: true,
					},
				]}
			/>

			<EmailButton href={loginUrl}>Sign in to Inhouse Monitoring</EmailButton>

			<EmailText>
				{`For your security, these temporary credentials will expire within ${expiresInHours} hours. You will be asked to create a new password and set up two-step verification on your first sign-in.`}
			</EmailText>

			<EmailFallbackLink url={loginUrl} />
		</EmailLayout>
	);
}

UserInviteEmail.PreviewProps = {
	recipientName: "Kavin Perera",
	email: "kavin@example.com",
	temporaryPassword: "TempPassword1!@#",
	loginUrl: "https://registry.example.com/login",
	expiresInHours: 24,
} satisfies UserInviteEmailProps;

export default UserInviteEmail;
