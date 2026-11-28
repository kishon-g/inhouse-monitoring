import { OtpEmailLayout } from "#/server/email/templates/otp-email-layout";

export interface PasswordResetOtpEmailProps {
	recipientName?: string;
	otp: string;
	expiresInMinutes: number;
}

export function PasswordResetOtpEmail({
	otp,
	expiresInMinutes,
}: PasswordResetOtpEmailProps) {
	return (
		<OtpEmailLayout
			previewText={`Your Inhouse Monitoring Password Recovery Code is: ${otp}`}
			codeLabel="Your Inhouse Monitoring Password Recovery Code:"
			otp={otp}
			securityNotice={`Use this code to continue resetting your password. This code expires in ${expiresInMinutes} minutes. If you did not request a password reset, you can safely ignore this email.`}
		/>
	);
}

PasswordResetOtpEmail.PreviewProps = {
	otp: "482910",
	expiresInMinutes: 10,
} satisfies PasswordResetOtpEmailProps;

export default PasswordResetOtpEmail;
