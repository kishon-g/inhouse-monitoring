import {
	SUPPORT_REQUEST_TYPE_LABELS,
	type SupportRequestInput,
	supportRequestSchema,
} from "#/features/support/schemas";
import { reportServerError } from "#/integrations/rollbar/server";
import { APP_VERSION } from "#/lib/app-info";
import { getServerEnv } from "#/lib/env";
import { recordAuditLog } from "#/server/audit/audit.service";
import { requireAuth } from "#/server/auth/guards";
import { sendSupportRequestEmail } from "#/server/email/email.service";

export interface SubmitSupportRequestResult {
	success: true;
	messageId: string;
}

export async function submitSupportRequest(
	input: SupportRequestInput,
): Promise<SubmitSupportRequestResult> {
	const session = await requireAuth();
	const parsed = supportRequestSchema.parse(input);
	const env = getServerEnv();

	if (!env.ADMINISTRATOR_EMAIL) {
		console.warn(
			"[support] ADMINISTRATOR_EMAIL is not configured; cannot deliver support request.",
		);
		const configError = new Error(
			"Support email is not configured. Please contact your administrator.",
		);
		reportServerError(configError, {
			service: "support",
			reason: "missing_administrator_email",
		});
		throw configError;
	}

	const result = await sendSupportRequestEmail({
		toEmail: env.ADMINISTRATOR_EMAIL,
		type: parsed.type,
		typeLabel: SUPPORT_REQUEST_TYPE_LABELS[parsed.type],
		subject: parsed.subject,
		message: parsed.message,
		requesterName: session.user.name,
		requesterEmail: session.user.email,
		requesterRole: session.user.role,
		appVersion: APP_VERSION,
		currentPath: parsed.currentPath,
	});

	await recordAuditLog({
		actorId: session.user.id,
		action: "support.submitted",
		resource: "support",
		resourceId: result.messageId || "email",
		metadata: {
			type: parsed.type,
			subject: parsed.subject,
			messageLength: parsed.message.length,
		},
	});

	return {
		success: true,
		messageId: result.messageId,
	};
}
