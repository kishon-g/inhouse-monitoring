/**
 * Short-lived, memory-only password handoff between `/login` and `/setup-2fa`.
 *
 * Better Auth's `twoFactor.enable({ password })` requires the user's current
 * password. Keeping it in module memory (never localStorage/sessionStorage/URL)
 * for a single immediate consumption lets first-login onboarding skip a
 * redundant password prompt right after `/login` while falling back cleanly to
 * a password prompt on page reload or direct navigation.
 */
const HANDOFF_TTL_MS = 5 * 60_000;

let pendingPassword: string | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;

export function setLoginOnboardingPassword(password: string): void {
	clearLoginOnboardingPassword();
	if (!password) {
		return;
	}
	pendingPassword = password;
	expiryTimer = setTimeout(() => {
		pendingPassword = null;
		expiryTimer = null;
	}, HANDOFF_TTL_MS);
}

export function consumeLoginOnboardingPassword(): string | null {
	const value = pendingPassword;
	clearLoginOnboardingPassword();
	return value;
}

export function clearLoginOnboardingPassword(): void {
	pendingPassword = null;
	if (expiryTimer !== null) {
		clearTimeout(expiryTimer);
		expiryTimer = null;
	}
}
