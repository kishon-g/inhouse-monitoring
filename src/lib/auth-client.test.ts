import { describe, expect, it } from "vitest";
import { authClient } from "#/lib/auth-client";

describe("Better Auth client configuration (ADR-002)", () => {
	it("exposes email sign-in, sign-out, session, and twoFactor client actions", () => {
		expect(authClient).toBeDefined();
		expect(typeof authClient.signIn.email).toBe("function");
		expect(typeof authClient.signOut).toBe("function");
		expect(typeof authClient.useSession).toBe("function");
		expect(authClient.twoFactor).toBeDefined();
		expect(typeof authClient.twoFactor.sendOtp).toBe("function");
		expect(typeof authClient.twoFactor.verifyOtp).toBe("function");
		expect(typeof authClient.twoFactor.verifyTotp).toBe("function");
		expect(typeof authClient.twoFactor.enable).toBe("function");
		expect(typeof authClient.twoFactor.disable).toBe("function");
	});
});
