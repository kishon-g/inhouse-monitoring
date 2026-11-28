import { describe, expect, it } from "vitest";
import {
	extractTotpSecret,
	formatRoleLabel,
} from "#/features/authentication/utils";

describe("authentication utilities (ADR-002)", () => {
	describe("extractTotpSecret", () => {
		it("extracts the secret query parameter from a valid otpauth URI", () => {
			const uri =
				"otpauth://totp/The%20House%20Registry:admin@example.com?secret=JBSWY3DPEHPK3PXP&issuer=The%20House%20Registry";
			expect(extractTotpSecret(uri)).toBe("JBSWY3DPEHPK3PXP");
		});

		it("falls back to the original URI when no secret parameter is present", () => {
			const uri = "otpauth://totp/The%20House%20Registry:admin@example.com";
			expect(extractTotpSecret(uri)).toBe(uri);
		});

		it("falls back to the raw input when the URI cannot be parsed", () => {
			expect(extractTotpSecret("RAW_TOTP_SECRET_123")).toBe(
				"RAW_TOTP_SECRET_123",
			);
		});
	});

	describe("formatRoleLabel", () => {
		it("formats SUPER_ADMIN and ADMIN roles into readable labels", () => {
			expect(formatRoleLabel("SUPER_ADMIN")).toBe("Super Admin");
			expect(formatRoleLabel("ADMIN")).toBe("Admin");
		});

		it("returns unknown or custom roles unchanged", () => {
			expect(formatRoleLabel("USER")).toBe("USER");
			expect(formatRoleLabel("CUSTOM_ROLE")).toBe("CUSTOM_ROLE");
		});
	});
});
