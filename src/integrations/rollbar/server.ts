import Rollbar from "rollbar";
import { buildServerRollbarConfig } from "#/integrations/rollbar/config";
import { getServerEnv } from "#/lib/env";

let serverRollbar: Rollbar | null | undefined;

export function resetServerRollbar(): void {
	serverRollbar = undefined;
}

/**
 * Returns the lazy-initialized server-side Rollbar singleton, or `null` when
 * `ROLLBAR_SERVER_TOKEN` is not configured.
 */
export function getServerRollbar(): Rollbar | null {
	if (typeof window !== "undefined") {
		throw new Error(
			"getServerRollbar() must only be called on the server — never import server Rollbar into browser code.",
		);
	}

	if (serverRollbar !== undefined) {
		return serverRollbar;
	}

	const env = getServerEnv();
	if (!env.ROLLBAR_SERVER_TOKEN) {
		serverRollbar = null;
		return null;
	}

	serverRollbar = new Rollbar(
		buildServerRollbarConfig({
			accessToken: env.ROLLBAR_SERVER_TOKEN,
			environment: env.ROLLBAR_ENVIRONMENT ?? env.NODE_ENV,
		}),
	);

	return serverRollbar;
}

/**
 * Safely reports a server-side error to Rollbar when configured.
 * Acts as a no-op when `ROLLBAR_SERVER_TOKEN` is unset and never throws.
 */
export function reportServerError(
	error: unknown,
	custom?: Record<string, unknown>,
): void {
	try {
		const rollbar = getServerRollbar();
		if (!rollbar) {
			return;
		}

		const normalizedError =
			error instanceof Error ? error : new Error(String(error));

		if (custom) {
			rollbar.error(normalizedError, custom);
		} else {
			rollbar.error(normalizedError);
		}
	} catch {
		// Never let observability reporting crash application error handling
	}
}
