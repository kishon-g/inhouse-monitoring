import { z } from "zod";
import type { Translator } from "#/i18n";

export function createLoginSchema(t: Translator<"auth">) {
	return z.object({
		email: z.email(t("validation.invalidEmail")),
		password: z.string().min(1, t("validation.passwordRequired")),
	});
}

export type LoginInput = {
	email: string;
	password: string;
};

export function createOtpCodeSchema(t: Translator<"auth">) {
	return z.object({
		code: z
			.string()
			.trim()
			.regex(/^\d{6}$/, t("validation.otpRequired")),
	});
}

export type OtpCodeInput = {
	code: string;
};

export function createBackupCodeSchema(t: Translator<"auth">) {
	return z.object({
		code: z.string().trim().min(1, t("validation.backupCodeRequired")),
	});
}

export type BackupCodeInput = {
	code: string;
};

export function createConfirmPasswordSchema(t: Translator<"auth">) {
	return z.object({
		password: z.string().min(1, t("validation.currentPasswordRequired")),
	});
}

export type ConfirmPasswordInput = {
	password: string;
};

export function createForgotPasswordEmailSchema(t: Translator<"auth">) {
	return z.object({
		email: z.email(t("validation.invalidEmail")),
	});
}

export type ForgotPasswordEmailInput = {
	email: string;
};

export function createResetPasswordSchema(t: Translator<"auth">) {
	return z
		.object({
			newPassword: z
				.string()
				.min(12, t("validation.passwordMinLength"))
				.max(128, t("validation.passwordMax"))
				.regex(/[A-Z]/, t("validation.passwordPolicy"))
				.regex(/[a-z]/, t("validation.passwordPolicy"))
				.regex(/\d/, t("validation.passwordPolicy"))
				.regex(/[^A-Za-z0-9]/, t("validation.passwordPolicy")),
			confirmPassword: z
				.string()
				.min(1, t("validation.confirmPasswordRequired")),
		})
		.refine((data) => data.newPassword === data.confirmPassword, {
			path: ["confirmPassword"],
			message: t("validation.passwordMismatch"),
		});
}

export type ResetPasswordInput = {
	newPassword: string;
	confirmPassword: string;
};
