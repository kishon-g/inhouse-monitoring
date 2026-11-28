import { describe, expect, it } from "vitest";
import {
	createBackupCodeSchema,
	createConfirmPasswordSchema,
	createForgotPasswordEmailSchema,
	createLoginSchema,
	createOtpCodeSchema,
	createResetPasswordSchema,
} from "#/features/authentication/schemas";

const t = ((key: string) => key) as never;

describe("authentication Zod schemas (ADR-002)", () => {
	describe("createLoginSchema", () => {
		const schema = createLoginSchema(t);

		it("accepts a valid email and non-empty password", () => {
			const parsed = schema.parse({
				email: "admin@inhousemonitoring.io",
				password: "my-password",
			});

			expect(parsed).toEqual({
				email: "admin@inhousemonitoring.io",
				password: "my-password",
			});
		});

		it("rejects invalid email and empty password with translated messages", () => {
			const result = schema.safeParse({
				email: "not-an-email",
				password: "",
			});

			expect(result.success).toBe(false);
			if (!result.success) {
				const messages = result.error.issues.map((issue) => issue.message);
				expect(messages).toContain("validation.invalidEmail");
				expect(messages).toContain("validation.passwordRequired");
			}
		});
	});

	describe("createOtpCodeSchema", () => {
		const schema = createOtpCodeSchema(t);

		it("accepts a 6-digit OTP code (trimmed)", () => {
			expect(schema.parse({ code: " 123456 " })).toEqual({
				code: "123456",
			});
		});

		it("rejects non-6-digit or non-numeric codes", () => {
			for (const code of ["", "12345", "1234567", "12a456", "abcdef"]) {
				const result = schema.safeParse({ code });
				expect(result.success).toBe(false);
				if (!result.success) {
					expect(result.error.issues[0]?.message).toBe(
						"validation.otpRequired",
					);
				}
			}
		});
	});

	describe("createBackupCodeSchema", () => {
		const schema = createBackupCodeSchema(t);

		it("accepts non-empty trimmed backup codes", () => {
			expect(schema.parse({ code: "  ABCD-1234  " })).toEqual({
				code: "ABCD-1234",
			});
		});

		it("rejects blank backup codes", () => {
			const result = schema.safeParse({ code: "   " });
			expect(result.success).toBe(false);
			if (!result.success) {
				expect(result.error.issues[0]?.message).toBe(
					"validation.backupCodeRequired",
				);
			}
		});
	});

	describe("createConfirmPasswordSchema", () => {
		const schema = createConfirmPasswordSchema(t);

		it("requires a non-empty current password", () => {
			expect(schema.parse({ password: "current-password" })).toEqual({
				password: "current-password",
			});

			const result = schema.safeParse({ password: "" });
			expect(result.success).toBe(false);
			if (!result.success) {
				expect(result.error.issues[0]?.message).toBe(
					"validation.currentPasswordRequired",
				);
			}
		});
	});

	describe("createForgotPasswordEmailSchema", () => {
		const schema = createForgotPasswordEmailSchema(t);

		it("accepts a valid email and rejects malformed emails", () => {
			expect(schema.parse({ email: "superadmin@example.com" })).toEqual({
				email: "superadmin@example.com",
			});

			const result = schema.safeParse({ email: "invalid-email" });
			expect(result.success).toBe(false);
			if (!result.success) {
				expect(result.error.issues[0]?.message).toBe("validation.invalidEmail");
			}
		});
	});

	describe("createResetPasswordSchema", () => {
		const schema = createResetPasswordSchema(t);

		it("accepts a strong matching password", () => {
			const parsed = schema.parse({
				newPassword: "StrongPassword1!",
				confirmPassword: "StrongPassword1!",
			});

			expect(parsed).toEqual({
				newPassword: "StrongPassword1!",
				confirmPassword: "StrongPassword1!",
			});
		});

		it("enforces min length, max length, and character complexity rules", () => {
			const weakPasswords = [
				"Short1!", // < 12 chars
				`${"Aa1!".repeat(33)}`, // > 128 chars
				"alllowercase1!", // missing uppercase
				"ALLUPPERCASE1!", // missing lowercase
				"NoDigitsHere!!", // missing digit
				"NoSpecialChar12", // missing special char
			];

			for (const password of weakPasswords) {
				const result = schema.safeParse({
					newPassword: password,
					confirmPassword: password,
				});
				expect(result.success).toBe(false);
			}
		});

		it("rejects mismatched confirmPassword on the confirmPassword path", () => {
			const result = schema.safeParse({
				newPassword: "StrongPassword1!",
				confirmPassword: "DifferentPassword1!",
			});

			expect(result.success).toBe(false);
			if (!result.success) {
				expect(result.error.issues[0]).toMatchObject({
					path: ["confirmPassword"],
					message: "validation.passwordMismatch",
				});
			}
		});
	});
});
