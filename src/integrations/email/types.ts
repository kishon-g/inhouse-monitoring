export interface EmailRecipient {
	email: string;
	name?: string;
}

export interface SendEmailInput {
	to: EmailRecipient[];
	replyTo?: EmailRecipient;
	subject: string;
	html: string;
	text: string;
	tags?: string[];
}

export interface SendEmailResult {
	messageId: string;
	provider: string;
}

export interface EmailProvider {
	readonly name: string;
	send(input: SendEmailInput): Promise<SendEmailResult>;
}
