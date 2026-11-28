import { describe, expect, it } from "vitest";
import {
	createAddUserSchema,
	createChangePasswordSchema,
	createDeleteAccountSchema,
	createEditUserSchema,
	createEmailSchema,
	createProfileSchema,
} from "#/features/settings/schemas";

const t = ((key: string) => key) as never;

describe("settings Zod schemas (ADR-006)", () => {
	it("validates profile firstName and lastName with trimming", () => {
		const schema = createProfileSchema(t);
		expect(
			schema.parse({ firstName: "  Nimal ", lastName: " Perera " }),
		).toEqual({ firstName: "Nimal", lastName: "Perera" });
		expect(schema.safeParse({ firstName: "   ", lastName: "" }).success).toBe(
			false,
		);
	});

	it("validates email change input", () => {
		const schema = createEmailSchema(t);
		expect(
			schema.parse({
				newEmail: "new@example.com",
				currentPassword: "secret",
			}),
		).toEqual({
			newEmail: "new@example.com",
			currentPassword: "secret",
		});
		expect(
			schema.safeParse({ newEmail: "bad", currentPassword: "" }).success,
		).toBe(false);
	});

	it("enforces 5-point password policy and confirmation match", () => {
		const schema = createChangePasswordSchema(t);
		expect(
			schema.parse({
				currentPassword: "old",
				newPassword: "StrongPassword1!",
				confirmPassword: "StrongPassword1!",
			}),
		).toBeDefined();

		const mismatch = schema.safeParse({
			currentPassword: "old",
			newPassword: "StrongPassword1!",
			confirmPassword: "OtherPassword1!",
		});
		expect(mismatch.success).toBe(false);
		if (!mismatch.success) {
			expect(mismatch.error.issues[0]).toMatchObject({
				path: ["confirmPassword"],
				message: "validation.passwordMismatch",
			});
		}

		for (const weak of [
			"Short1!",
			"alllowercase1!",
			"ALLUPPERCASE1!",
			"NoDigitsHere!!",
			"NoSpecialChar12",
		]) {
			expect(
				schema.safeParse({
					currentPassword: "old",
					newPassword: weak,
					confirmPassword: weak,
				}).success,
			).toBe(false);
		}
	});

	it("validates AddUserSchema including Unicode names, strict email, and confirm email match", () => {
		const schema = createAddUserSchema(t);
		expect(
			schema.parse({
				firstName: "  கமல் ",
				lastName: " O'Connor-Silva ",
				email: "kamal@registry.lk",
				confirmEmail: "KAMAL@registry.lk",
				role: "USER",
			}),
		).toMatchObject({
			firstName: "கமல்",
			lastName: "O'Connor-Silva",
			email: "kamal@registry.lk",
			confirmEmail: "KAMAL@registry.lk",
			role: "USER",
		});

		const mismatch = schema.safeParse({
			firstName: "Kavin",
			lastName: "Perera",
			email: "kavin@registry.lk",
			confirmEmail: "other@registry.lk",
			role: "USER",
		});
		expect(mismatch.success).toBe(false);
		if (!mismatch.success) {
			expect(mismatch.error.issues[0]).toMatchObject({
				path: ["confirmEmail"],
				message: "validation.emailMismatch",
			});
		}

		expect(
			schema.safeParse({
				firstName: "A",
				lastName: "User123",
				email: "bad@localhost",
				confirmEmail: "bad@localhost",
				role: "OWNER",
			}).success,
		).toBe(false);
	});

	it("validates EditUserSchema and DeleteAccountSchema", () => {
		const editSchema = createEditUserSchema(t);
		expect(
			editSchema.parse({
				firstName: "Saman",
				lastName: "Kumara",
				email: "saman@registry.lk",
				role: "ADMIN",
			}),
		).toEqual({
			firstName: "Saman",
			lastName: "Kumara",
			email: "saman@registry.lk",
			role: "ADMIN",
		});

		const deleteSchema = createDeleteAccountSchema(t);
		expect(
			deleteSchema.parse({
				confirmEmail: "user@example.com",
				currentPassword: "my-password",
			}),
		).toEqual({
			confirmEmail: "user@example.com",
			currentPassword: "my-password",
		});
		expect(
			deleteSchema.safeParse({ confirmEmail: "bad", currentPassword: "" })
				.success,
		).toBe(false);
	});
});
