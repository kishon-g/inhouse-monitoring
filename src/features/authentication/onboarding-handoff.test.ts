import { afterEach, describe, expect, it, vi } from "vitest";
import {
	clearLoginOnboardingPassword,
	consumeLoginOnboardingPassword,
	setLoginOnboardingPassword,
} from "#/features/authentication/onboarding-handoff";

describe("login 2FA onboarding password handoff", () => {
	afterEach(() => {
		clearLoginOnboardingPassword();
		vi.useRealTimers();
	});

	it("returns the stored password once and clears it immediately after consumption", () => {
		setLoginOnboardingPassword("CorrectHorseBatteryStaple!1");

		expect(consumeLoginOnboardingPassword()).toBe(
			"CorrectHorseBatteryStaple!1",
		);
		expect(consumeLoginOnboardingPassword()).toBeNull();
	});

	it("returns null for empty password or after explicit clear", () => {
		setLoginOnboardingPassword("");
		expect(consumeLoginOnboardingPassword()).toBeNull();

		setLoginOnboardingPassword("Secret#123456");
		clearLoginOnboardingPassword();
		expect(consumeLoginOnboardingPassword()).toBeNull();
	});

	it("auto-expires the in-memory password after 5 minutes", () => {
		vi.useFakeTimers();
		setLoginOnboardingPassword("ExpiringSecret!99");

		vi.advanceTimersByTime(5 * 60_000);
		expect(consumeLoginOnboardingPassword()).toBeNull();
	});
});
