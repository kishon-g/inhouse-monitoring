import { z } from "zod";
import type { Translator } from "#/i18n";

export function createProfileSchema(t: Translator<"settings">) {
	return z.object({
		firstName: z.string().trim().min(1, t("validation.firstNameRequired")),
		lastName: z.string().trim().min(1, t("validation.lastNameRequired")),
	});
}

export type ProfileInput = {
	firstName: string;
	lastName: string;
};

export function createEmailSchema(t: Translator<"settings">) {
	return z.object({
		newEmail: z.email(t("validation.invalidEmail")),
		currentPassword: z.string().min(1, t("validation.currentPasswordRequired")),
	});
}

export type EmailInput = {
	newEmail: string;
	currentPassword: string;
};

export function createChangePasswordSchema(t: Translator<"settings">) {
	return z
		.object({
			currentPassword: z
				.string()
				.min(1, t("validation.currentPasswordRequired")),
			newPassword: z
				.string()
				.min(12, t("security.criteria.minLength"))
				.regex(/[A-Z]/, t("security.criteria.uppercase"))
				.regex(/[a-z]/, t("security.criteria.lowercase"))
				.regex(/\d/, t("security.criteria.number"))
				.regex(/[^A-Za-z0-9]/, t("security.criteria.special")),
			confirmPassword: z
				.string()
				.min(1, t("validation.confirmPasswordRequired")),
		})
		.refine((data) => data.newPassword === data.confirmPassword, {
			message: t("validation.passwordMismatch"),
			path: ["confirmPassword"],
		});
}

export type ChangePasswordInput = {
	currentPassword: string;
	newPassword: string;
	confirmPassword: string;
};

const NAME_PATTERN = /^[\p{L}\p{M}\s'-]+$/u;
const STRICT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function createAddUserSchema(t: Translator<"settings">) {
	return z
		.object({
			firstName: z
				.string()
				.trim()
				.min(1, t("validation.firstNameRequired"))
				.min(2, t("validation.firstNameMin"))
				.max(50, t("validation.firstNameMax"))
				.regex(NAME_PATTERN, t("validation.nameInvalidChars")),
			lastName: z
				.string()
				.trim()
				.min(1, t("validation.lastNameRequired"))
				.min(2, t("validation.lastNameMin"))
				.max(50, t("validation.lastNameMax"))
				.regex(NAME_PATTERN, t("validation.nameInvalidChars")),
			email: z
				.string()
				.trim()
				.max(254, t("validation.emailMax"))
				.email(t("validation.invalidEmail"))
				.regex(STRICT_EMAIL_PATTERN, t("validation.invalidEmail")),
			confirmEmail: z
				.string()
				.trim()
				.min(1, t("validation.confirmEmailRequired"))
				.max(254, t("validation.emailMax"))
				.email(t("validation.invalidEmail"))
				.regex(STRICT_EMAIL_PATTERN, t("validation.invalidEmail")),
			role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
		})
		.refine(
			(data) =>
				data.email.trim().toLowerCase() ===
				data.confirmEmail.trim().toLowerCase(),
			{
				message: t("validation.emailMismatch"),
				path: ["confirmEmail"],
			},
		);
}

export type AddUserInput = {
	firstName: string;
	lastName: string;
	email: string;
	confirmEmail: string;
	role: "SUPER_ADMIN" | "ADMIN" | "USER";
};

export function createEditUserSchema(t: Translator<"settings">) {
	return z.object({
		firstName: z
			.string()
			.trim()
			.min(1, t("validation.firstNameRequired"))
			.min(2, t("validation.firstNameMin"))
			.max(50, t("validation.firstNameMax"))
			.regex(NAME_PATTERN, t("validation.nameInvalidChars")),
		lastName: z
			.string()
			.trim()
			.min(1, t("validation.lastNameRequired"))
			.min(2, t("validation.lastNameMin"))
			.max(50, t("validation.lastNameMax"))
			.regex(NAME_PATTERN, t("validation.nameInvalidChars")),
		email: z
			.string()
			.trim()
			.max(254, t("validation.emailMax"))
			.email(t("validation.invalidEmail"))
			.regex(STRICT_EMAIL_PATTERN, t("validation.invalidEmail")),
		role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
	});
}

export type EditUserInput = {
	firstName: string;
	lastName: string;
	email: string;
	role: "SUPER_ADMIN" | "ADMIN" | "USER";
};

export function createDeleteAccountSchema(t: Translator<"settings">) {
	return z.object({
		confirmEmail: z.email(t("validation.invalidEmail")),
		currentPassword: z.string().min(1, t("validation.currentPasswordRequired")),
	});
}

export type DeleteAccountInput = {
	confirmEmail: string;
	currentPassword: string;
};
