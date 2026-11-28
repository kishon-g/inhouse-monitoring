import {
	Body,
	Button,
	Container,
	Head,
	Heading,
	Hr,
	Html,
	Link,
	Preview,
	Section,
	Text,
} from "@react-email/components";
import type { ReactNode } from "react";

export const EMAIL_FONT_FAMILY =
	"-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
export const EMAIL_MONO_FONT_FAMILY =
	"ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const DARK_MODE_CSS = `
:root {
	color-scheme: light dark;
	supported-color-schemes: light dark;
}
@media (prefers-color-scheme: dark) {
	body, .email-body {
		background-color: #18181b !important;
		color: #e4e4e7 !important;
	}
	.email-card {
		background-color: #27272a !important;
		border-color: #3f3f46 !important;
	}
	.email-brand {
		color: #fafafa !important;
	}
	.email-heading {
		color: #fafafa !important;
	}
	.email-text {
		color: #e4e4e7 !important;
	}
	.email-muted {
		color: #a1a1aa !important;
	}
	.email-copyright {
		color: #71717a !important;
	}
	.email-code {
		color: #ffffff !important;
	}
	.email-surface {
		background-color: #18181b !important;
		border-color: #3f3f46 !important;
	}
	.email-detail-label {
		color: #a1a1aa !important;
	}
	.email-detail-value {
		color: #fafafa !important;
	}
	.email-button {
		background-color: #fafafa !important;
		color: #18181b !important;
	}
	.email-link {
		color: #fafafa !important;
	}
	.email-hr {
		border-color: #3f3f46 !important;
	}
}
[data-ogsc] .email-body, [data-ogsb] .email-body {
	background-color: #18181b !important;
	color: #e4e4e7 !important;
}
[data-ogsc] .email-card, [data-ogsb] .email-card {
	background-color: #27272a !important;
	border-color: #3f3f46 !important;
}
[data-ogsc] .email-brand, [data-ogsc] .email-heading, [data-ogsc] .email-code, [data-ogsc] .email-detail-value, [data-ogsc] .email-link {
	color: #fafafa !important;
}
[data-ogsc] .email-text {
	color: #e4e4e7 !important;
}
[data-ogsc] .email-muted, [data-ogsc] .email-detail-label {
	color: #a1a1aa !important;
}
[data-ogsc] .email-surface, [data-ogsb] .email-surface {
	background-color: #18181b !important;
	border-color: #3f3f46 !important;
}
[data-ogsc] .email-button, [data-ogsb] .email-button {
	background-color: #fafafa !important;
	color: #18181b !important;
}
`;

export interface EmailLayoutProps {
	previewText: string;
	children: ReactNode;
	signOff?: string | null;
	footerNote?: string;
}

export function EmailLayout({
	previewText,
	children,
	signOff = "Inhouse Monitoring Team",
	footerNote = "This is an automated email from Inhouse Monitoring.",
}: EmailLayoutProps) {
	const currentYear = new Date().getFullYear();

	return (
		<Html lang="en">
			<Head>
				<meta name="color-scheme" content="light dark" />
				<meta name="supported-color-schemes" content="light dark" />
				<style>{DARK_MODE_CSS}</style>
			</Head>
			<Body className="email-body" style={bodyStyle}>
				<Preview>{previewText}</Preview>
				<Container className="email-card" style={containerStyle}>
					<Section style={brandSectionStyle}>
						<Text className="email-brand" style={brandTextStyle}>
							INHOUSE MONITORING
						</Text>
					</Section>

					{children}

					{signOff ? (
						<Text className="email-text" style={signOffStyle}>
							{signOff}
						</Text>
					) : null}

					<Hr className="email-hr" style={hrStyle} />

					<Text className="email-muted" style={footerStyle}>
						{footerNote}
					</Text>
					<Text className="email-copyright" style={copyrightStyle}>
						{`© ${currentYear} Inhouse Monitoring`}
					</Text>
				</Container>
			</Body>
		</Html>
	);
}

export function EmailHeading({ children }: { children: ReactNode }) {
	return (
		<Heading as="h1" className="email-heading" style={headingStyle}>
			{children}
		</Heading>
	);
}

export function EmailText({
	children,
	muted = false,
	noMargin = false,
}: {
	children: ReactNode;
	muted?: boolean;
	noMargin?: boolean;
}) {
	return (
		<Text
			className={muted ? "email-muted" : "email-text"}
			style={{
				...(muted ? mutedParagraphStyle : paragraphStyle),
				...(noMargin ? { margin: "0" } : {}),
			}}
		>
			{children}
		</Text>
	);
}

export function EmailCode({ code }: { code: string }) {
	return (
		<Text className="email-code" style={codeStyle}>
			{code}
		</Text>
	);
}

export function EmailButton({
	href,
	children,
}: {
	href: string;
	children: ReactNode;
}) {
	return (
		<Section style={buttonContainerStyle}>
			<Button href={href} className="email-button" style={buttonStyle}>
				{children}
			</Button>
		</Section>
	);
}

export function EmailFallbackLink({
	url,
	label = "If the button does not work, copy and paste this link into your browser:",
}: {
	url: string;
	label?: string;
}) {
	return (
		<>
			<Text className="email-muted" style={fallbackLabelStyle}>
				{label}
			</Text>
			<Text style={fallbackLinkStyle}>
				<Link href={url} className="email-link" style={linkStyle}>
					{url}
				</Link>
			</Text>
		</>
	);
}

export interface EmailDetailItem {
	label: string;
	value: string;
	monospace?: boolean;
	href?: string;
}

export function EmailDetailCard({ items }: { items: EmailDetailItem[] }) {
	return (
		<Section className="email-surface" style={surfaceCardStyle}>
			<table
				role="presentation"
				cellPadding={0}
				cellSpacing={0}
				style={detailTableStyle}
			>
				<tbody>
					{items.map((item, index) => (
						<tr key={item.label}>
							<td
								className="email-detail-label"
								style={{
									...detailLabelCellStyle,
									...(index === 0 ? { paddingTop: "0" } : {}),
									...(index === items.length - 1 ? { paddingBottom: "0" } : {}),
								}}
							>
								{item.label}
							</td>
							<td
								className="email-detail-value"
								style={{
									...detailValueCellStyle,
									...(item.monospace
										? {
												fontFamily: EMAIL_MONO_FONT_FAMILY,
												fontSize: "13px",
											}
										: {}),
									...(index === 0 ? { paddingTop: "0" } : {}),
									...(index === items.length - 1 ? { paddingBottom: "0" } : {}),
								}}
							>
								{item.href ? (
									<Link
										href={item.href}
										className="email-link"
										style={linkStyle}
									>
										{item.value}
									</Link>
								) : (
									item.value
								)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</Section>
	);
}

export function EmailMessageBox({ message }: { message: string }) {
	const rawLines = message.split(/\r?\n/);
	const lineCounts = new Map<string, number>();
	const lines = rawLines.map((text, pos) => {
		const seen = (lineCounts.get(text) ?? 0) + 1;
		lineCounts.set(text, seen);
		return {
			id: `${text}:${seen}`,
			text,
			hasBreak: pos < rawLines.length - 1,
		};
	});

	return (
		<Section className="email-surface" style={surfaceCardStyle}>
			<Text className="email-text" style={messageBoxTextStyle}>
				{lines.map((line) => (
					<span key={line.id}>
						{line.text}
						{line.hasBreak ? <br /> : null}
					</span>
				))}
			</Text>
		</Section>
	);
}

const bodyStyle = {
	backgroundColor: "#f4f4f5",
	color: "#27272a",
	fontFamily: EMAIL_FONT_FAMILY,
	margin: "0",
	padding: "32px 12px",
};

const containerStyle = {
	backgroundColor: "#ffffff",
	border: "1px solid #e4e4e7",
	borderRadius: "8px",
	margin: "0 auto",
	maxWidth: "520px",
	padding: "40px 36px",
};

const brandSectionStyle = {
	margin: "0 0 28px",
	textAlign: "center" as const,
};

const brandTextStyle = {
	color: "#18181b",
	fontSize: "13px",
	fontWeight: "700",
	letterSpacing: "0.14em",
	margin: "0",
};

const headingStyle = {
	color: "#18181b",
	fontSize: "20px",
	fontWeight: "600",
	lineHeight: "1.3",
	margin: "0 0 16px",
};

const paragraphStyle = {
	color: "#27272a",
	fontSize: "14px",
	lineHeight: "1.6",
	margin: "0 0 16px",
};

const mutedParagraphStyle = {
	color: "#52525b",
	fontSize: "13px",
	lineHeight: "1.6",
	margin: "0 0 16px",
};

const codeStyle = {
	color: "#18181b",
	fontFamily: EMAIL_FONT_FAMILY,
	fontSize: "38px",
	fontWeight: "700",
	letterSpacing: "2px",
	lineHeight: "1.2",
	margin: "0 0 24px",
};

const buttonContainerStyle = {
	margin: "24px 0",
	textAlign: "center" as const,
};

const buttonStyle = {
	backgroundColor: "#18181b",
	borderRadius: "6px",
	boxSizing: "border-box" as const,
	color: "#ffffff",
	display: "inline-block",
	fontSize: "14px",
	fontWeight: "600",
	padding: "12px 24px",
	textDecoration: "none",
};

const fallbackLabelStyle = {
	color: "#52525b",
	fontSize: "12px",
	lineHeight: "1.5",
	margin: "0 0 6px",
};

const fallbackLinkStyle = {
	fontSize: "12px",
	lineHeight: "1.5",
	margin: "0 0 20px",
	wordBreak: "break-all" as const,
};

const linkStyle = {
	color: "#18181b",
	textDecoration: "underline",
};

const surfaceCardStyle = {
	backgroundColor: "#f4f4f5",
	border: "1px solid #e4e4e7",
	borderRadius: "6px",
	margin: "0 0 20px",
	padding: "16px 18px",
};

const detailTableStyle = {
	borderCollapse: "collapse" as const,
	width: "100%",
};

const detailLabelCellStyle = {
	color: "#52525b",
	fontSize: "13px",
	lineHeight: "1.5",
	padding: "6px 12px 6px 0",
	verticalAlign: "top" as const,
	width: "136px",
};

const detailValueCellStyle = {
	color: "#18181b",
	fontSize: "13px",
	fontWeight: "500",
	lineHeight: "1.5",
	padding: "6px 0",
	verticalAlign: "top" as const,
	wordBreak: "break-word" as const,
};

const messageBoxTextStyle = {
	color: "#27272a",
	fontSize: "14px",
	lineHeight: "1.6",
	margin: "0",
	wordBreak: "break-word" as const,
};

const signOffStyle = {
	color: "#27272a",
	fontSize: "14px",
	lineHeight: "1.6",
	margin: "20px 0 0",
};

const hrStyle = {
	borderColor: "#e4e4e7",
	borderStyle: "solid" as const,
	margin: "28px 0 20px",
};

const footerStyle = {
	color: "#71717a",
	fontSize: "12px",
	lineHeight: "1.5",
	margin: "0 0 8px",
};

const copyrightStyle = {
	color: "#71717a",
	fontSize: "12px",
	lineHeight: "1.5",
	margin: "0",
};
