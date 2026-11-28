import { OtpEmailLayout } from "#/server/email/templates/otp-email-layout";

export interface EmailChangeOtpEmailProps {
	otp: string;
	expiresInMinutes: number;
}

export function EmailChangeOtpEmail({
	otp,
	expiresInMinutes,
}: EmailChangeOtpEmailProps) {
	return (
		<OtpEmailLayout
			previewText={`Your Inhouse Monitoring Email Verification Code is: ${otp}`}
			codeLabel="Your Inhouse Monitoring Email Verification Code:"
			otp={otp}
			securityNotice={`Enter this code to confirm your new email address. This code expires in ${expiresInMinutes} minutes. If you did not request an email change, you can safely ignore this message.`}
		/>
	);
}

EmailChangeOtpEmail.PreviewProps = {
	otp: "445566",
	expiresInMinutes: 10,
} satisfies EmailChangeOtpEmailProps;

export default EmailChangeOtpEmail;
