import { createSmtpProvider } from "#/integrations/email/providers/smtp";
import type { EmailProvider } from "#/integrations/email/types";
import { getServerEnv } from "#/lib/env";

export type {
	EmailProvider,
	EmailRecipient,
	SendEmailInput,
	SendEmailResult,
} from "#/integrations/email/types";

/**
 * Single place in code to register and switch the active email provider.
 *
 * To switch or add a provider:
 * 1. Implement `EmailProvider` in `src/integrations/email/providers/<name>.ts`.
 * 2. Register its factory in `EMAIL_PROVIDER_FACTORIES` below.
 * 3. Update `ACTIVE_EMAIL_PROVIDER` (or override via `EMAIL_PROVIDER` in `.env`).
 */
export const EMAIL_PROVIDER_FACTORIES = {
	smtp: createSmtpProvider,
} as const satisfies Record<string, () => EmailProvider>;

export type EmailProviderName = keyof typeof EMAIL_PROVIDER_FACTORIES;

export const ACTIVE_EMAIL_PROVIDER: EmailProviderName = "smtp";

let cachedProvider: EmailProvider | null = null;

export function resetEmailProviderCache(): void {
	cachedProvider = null;
}

export function getEmailProvider(): EmailProvider {
	if (cachedProvider) {
		return cachedProvider;
	}

	const configuredProvider =
		getServerEnv().EMAIL_PROVIDER ?? ACTIVE_EMAIL_PROVIDER;
	const factory =
		EMAIL_PROVIDER_FACTORIES[configuredProvider as EmailProviderName];

	if (!factory) {
		const supported = Object.keys(EMAIL_PROVIDER_FACTORIES).join(", ");
		throw new Error(
			`Unsupported EMAIL_PROVIDER "${configuredProvider}". Registered providers: ${supported}.`,
		);
	}

	cachedProvider = factory();
	return cachedProvider;
}
