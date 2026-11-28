import { ErrorBoundary, Provider, useRollbarPerson } from "@rollbar/react";
import { type ReactNode, useMemo } from "react";
import { getClientRollbarConfig } from "#/integrations/rollbar/config";
import { ErrorFallback } from "#/integrations/rollbar/error-fallback";

export interface RollbarAppProviderProps {
	children: ReactNode;
}

export function RollbarAppProvider({ children }: RollbarAppProviderProps) {
	const config = useMemo(() => getClientRollbarConfig(), []);

	return (
		<Provider config={config}>
			<ErrorBoundary fallbackUI={ErrorFallback}>{children}</ErrorBoundary>
		</Provider>
	);
}

export interface RollbarUserSyncProps {
	user: {
		id: string;
		email?: string | null;
	};
}

/**
 * Attaches the authenticated staff user's internal ID and email to Rollbar person context.
 * Never pass beneficiary PII to this component (ADR-010, ADR-014).
 */
export function RollbarUserSync({ user }: RollbarUserSyncProps) {
	const person = useMemo(
		() => ({
			id: user.id,
			...(user.email ? { email: user.email } : {}),
		}),
		[user.id, user.email],
	);

	useRollbarPerson(person);
	return null;
}
