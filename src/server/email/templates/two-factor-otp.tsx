import { OtpEmailLayout } from "#/server/email/templates/otp-email-layout";

export interface TwoFactorOtpEmailProps {
	otp: string;
	expiresInMinutes: number;
}

export function TwoFactorOtpEmail({
	otp,
	expiresInMinutes,
}: TwoFactorOtpEmailProps) {
	return (
		<OtpEmailLayout
			previewText={`Your Inhouse Monitoring Security Code is: ${otp}`}
			codeLabel="Your Inhouse Monitoring Security Code:"
			otp={otp}
			securityNotice={`This code expires in ${expiresInMinutes} minutes. If this email was unexpected, you can safely ignore it. To help keep your account secure, we recommend changing your password in your account settings.`}
		/>
	);
}

TwoFactorOtpEmail.PreviewProps = {
	otp: "512609",
	expiresInMinutes: 5,
} satisfies TwoFactorOtpEmailProps;

export default TwoFactorOtpEmail;
