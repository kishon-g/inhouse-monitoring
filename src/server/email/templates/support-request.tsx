import {
	EmailDetailCard,
	type EmailDetailItem,
	EmailHeading,
	EmailLayout,
	EmailMessageBox,
	EmailText,
} from "#/server/email/templates/components/email-layout";

export interface SupportRequestEmailProps {
	typeLabel: string;
	subject: string;
	message: string;
	requesterName: string;
	requesterEmail: string;
	requesterRole: string;
	appVersion: string;
	currentPath?: string;
	submittedAtIso: string;
}

export function SupportRequestEmail({
	typeLabel,
	subject,
	message,
	requesterName,
	requesterEmail,
	requesterRole,
	appVersion,
	currentPath,
	submittedAtIso,
}: SupportRequestEmailProps) {
	const details: EmailDetailItem[] = [
		{ label: "Type", value: typeLabel },
		{
			label: "From",
			value: `${requesterName} <${requesterEmail}> (${requesterRole})`,
		},
		{ label: "App Version", value: appVersion },
		...(currentPath
			? [{ label: "Route", value: currentPath, monospace: true }]
			: []),
		{ label: "Submitted At", value: submittedAtIso },
	];

	return (
		<EmailLayout
			previewText={`[${typeLabel}] ${subject}`}
			signOff={null}
			footerNote={`Reply directly to this email to respond to ${requesterName}.`}
		>
			<EmailText muted>Support Request</EmailText>
			<EmailHeading>{subject}</EmailHeading>
			<EmailDetailCard items={details} />
			<EmailMessageBox message={message} />
		</EmailLayout>
	);
}

SupportRequestEmail.PreviewProps = {
	typeLabel: "Report a Bug",
	subject: "Export issue",
	message: "Line 1\nLine 2",
	requesterName: "Nimal Perera",
	requesterEmail: "nimal@example.com",
	requesterRole: "ADMIN",
	appVersion: "v0.1.0",
	currentPath: "/beneficiaries",
	submittedAtIso: "2026-11-24T06:00:00.000Z",
} satisfies SupportRequestEmailProps;

export default SupportRequestEmail;
