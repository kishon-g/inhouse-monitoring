import type Rollbar from "rollbar";
import { APP_VERSION } from "#/lib/app-info";

/**
 * Payload keys scrubbed before transmission to Rollbar (ADR-010 & ADR-014).
 * Prevents auth credentials and encrypted beneficiary PII from leaking into error reports.
 */
export const ROLLBAR_SCRUB_FIELDS = [
	// Authentication & secrets
	"password",
	"newPassword",
	"currentPassword",
	"tempPassword",
	"token",
	"accessToken",
	"refreshToken",
	"secret",
	"twoFactorSecret",
	"otp",
	"code",
	"authorization",
	"cookie",
	"set-cookie",
	"apiKey",
	"api_key",
	"encryptionKey",
	// Beneficiary PII (ADR-010)
	"nic",
	"nicNumber",
	"nationalId",
	"phone",
	"phoneNumber",
	"mobile",
	"address",
	"streetAddress",
	"homeAddress",
	"fullName",
	"beneficiaryName",
	"guardianName",
	"dateOfBirth",
	"dob",
	"bankAccount",
	"accountNumber",
] as const;

export interface ClientRollbarConfigInput {
	accessToken?: string;
	environment?: string;
	isBrowser?: boolean;
}

export interface ServerRollbarConfigInput {
	accessToken?: string;
	environment?: string;
}

function normalizeToken(token: string | undefined): string | undefined {
	const trimmed = token?.trim();
	return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Builds a browser Rollbar configuration that is safe during TanStack Start SSR.
 * When `isBrowser` is false, Rollbar is disabled and uncaught handlers are turned off
 * so SSR renders never attach per-request Node process listeners.
 */
export function buildClientRollbarConfig(
	input: ClientRollbarConfigInput,
): Rollbar.Configuration {
	const isBrowser = input.isBrowser ?? typeof window !== "undefined";
	const environment = input.environment?.trim() || "development";

	if (!isBrowser) {
		return {
			enabled: false,
			environment,
			captureUncaught: false,
			captureUnhandledRejections: false,
		};
	}

	const accessToken = normalizeToken(input.accessToken);
	const enabled = Boolean(accessToken);

	return {
		accessToken,
		enabled,
		environment,
		captureUncaught: enabled,
		captureUnhandledRejections: enabled,
		ignoreBrowserExtensions: true,
		scrubFields: [...ROLLBAR_SCRUB_FIELDS],
		autoInstrument: {
			network: true,
			log: true,
			dom: true,
			navigation: true,
			connectivity: true,
		},
		scrubTelemetryInputs: true,
		payload: {
			environment,
			client: {
				javascript: {
					code_version: APP_VERSION,
					source_map_enabled: true,
				},
			},
		},
	};
}

export function getClientRollbarConfig(): Rollbar.Configuration {
	return buildClientRollbarConfig({
		accessToken: import.meta.env.VITE_PUBLIC_ROLLBAR_TOKEN,
		environment:
			import.meta.env.VITE_ROLLBAR_ENVIRONMENT ||
			import.meta.env.MODE ||
			"development",
		isBrowser: typeof window !== "undefined",
	});
}

export function buildServerRollbarConfig(
	input: ServerRollbarConfigInput,
): Rollbar.Configuration {
	const accessToken = normalizeToken(input.accessToken);
	const environment = input.environment?.trim() || "development";
	const enabled = Boolean(accessToken);

	return {
		accessToken,
		enabled,
		environment,
		captureUncaught: false,
		captureUnhandledRejections: false,
		codeVersion: APP_VERSION,
		scrubFields: [...ROLLBAR_SCRUB_FIELDS],
		payload: {
			environment,
			server: {
				code_version: APP_VERSION,
			},
		},
	};
}
