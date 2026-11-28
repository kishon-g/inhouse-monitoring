import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import {
	BackupCodesStep,
	type TotpEnrollmentPayload,
	TotpVerificationStep,
} from "#/features/authentication/components/totp-enrollment-steps";
import { consumeLoginOnboardingPassword } from "#/features/authentication/onboarding-handoff";
import {
	type ConfirmPasswordInput,
	createConfirmPasswordSchema,
} from "#/features/authentication/schemas";
import {
	getSessionFn,
	hasVerifiedAuthenticatorFn,
	skipAuthenticatorSetupFn,
} from "#/features/authentication/server";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_auth/setup-2fa")({
	beforeLoad: async () => {
		const session = await getSessionFn();

		if (!session) {
			throw redirect({ to: "/login" });
		}

		if (session.user.mustChangePassword) {
			throw redirect({ to: "/change-password" });
		}

		if (session.user.twoFactorEnabled) {
			const { hasAuthenticator } = await hasVerifiedAuthenticatorFn();
			if (hasAuthenticator) {
				throw redirect({ to: "/dashboard" });
			}
		}

		return { user: session.user };
	},
	component: SetupTwoFactorPage,
});

function SetupTwoFactorPage() {
	const navigate = useNavigate();
	const t = useTranslations("auth");
	const tCommon = useTranslations("common");

	const [step, setStep] = useState<
		"initializing" | "password" | "verify" | "backup"
	>("initializing");
	const [enrollment, setEnrollment] = useState<TotpEnrollmentPayload | null>(
		null,
	);
	const [showPassword, setShowPassword] = useState(false);
	const [skipping, setSkipping] = useState(false);
	const hasStartedAutoEnable = useRef(false);

	const confirmPasswordSchema = useMemo(
		() => createConfirmPasswordSchema(t),
		[t],
	);

	const passwordForm = useForm<ConfirmPasswordInput>({
		resolver: zodResolver(confirmPasswordSchema),
		defaultValues: { password: "" },
	});

	async function startEnrollmentWithPassword(
		password: string,
		isAutoHandoff: boolean,
	) {
		const { data, error } = await authClient.twoFactor.enable({
			password,
			issuer: "Inhouse Monitoring",
		});

		if (error || !data) {
			if (!isAutoHandoff) {
				toast.error(t("setup2fa.errors.invalidPassword"));
			}
			setStep("password");
			return;
		}

		if ("totpURI" in data) {
			setEnrollment({
				totpURI: data.totpURI,
				backupCodes: data.backupCodes,
			});
		} else {
			setEnrollment({
				totpURI: "",
				backupCodes: [],
			});
		}
		setStep("verify");
	}

	// Automatically initiate 2FA enrollment when arriving directly from `/login`
	// so users are not asked for their password twice.
	// biome-ignore lint/correctness/useExhaustiveDependencies: single-run mount handoff guarded by ref
	useEffect(() => {
		if (hasStartedAutoEnable.current) {
			return;
		}
		hasStartedAutoEnable.current = true;

		const handoffPassword = consumeLoginOnboardingPassword();
		if (!handoffPassword) {
			setStep("password");
			return;
		}

		void startEnrollmentWithPassword(handoffPassword, true);
	}, []);

	async function handleConfirmPassword(values: ConfirmPasswordInput) {
		await startEnrollmentWithPassword(values.password, false);
	}

	async function handleVerifyTotp(code: string) {
		const { error } = await authClient.twoFactor.verifyTotp({ code });

		if (error) {
			toast.error(t("setup2fa.errors.invalidCode"));
			return;
		}

		toast.success(t("setup2fa.enabledToast"));
		setStep("backup");
	}

	async function handleSkipForNow() {
		setSkipping(true);
		try {
			await skipAuthenticatorSetupFn();
			await navigate({
				to: "/dashboard",
				replace: true,
			});
		} catch {
			toast.error(t("setup2fa.errors.skipFailed"));
			setSkipping(false);
		}
	}

	const skipSection = (
		<div className="space-y-1.5 pt-2 text-center">
			<Button
				type="button"
				variant="ghost"
				className="w-full text-muted-foreground hover:text-foreground"
				disabled={skipping}
				onClick={handleSkipForNow}
			>
				{skipping ? (
					<Loader2 className="size-4 animate-spin" aria-hidden="true" />
				) : null}
				{t("setup2fa.skipForNow")}
			</Button>
			<p className="text-xs text-muted-foreground">
				{t("setup2fa.skipNotRecommended")}
			</p>
		</div>
	);

	return (
		<div className="space-y-6">
			<h1 className="text-2xl font-semibold leading-snug text-foreground">
				{step === "backup" ? t("setup2fa.backupTitle") : t("setup2fa.title")}
			</h1>

			{step === "initializing" ? (
				<div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
					<Loader2 className="size-4 animate-spin" aria-hidden="true" />
					<span>{t("setup2fa.preparing")}</span>
				</div>
			) : null}

			{step === "password" ? (
				<Form {...passwordForm}>
					<form
						onSubmit={passwordForm.handleSubmit(handleConfirmPassword)}
						className="space-y-4"
						noValidate
					>
						<FormField
							control={passwordForm.control}
							name="password"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("setup2fa.currentPassword")}</FormLabel>
									<FormControl>
										<div className="relative">
											<Input
												type={showPassword ? "text" : "password"}
												autoComplete="current-password"
												className="pr-10"
												disabled={passwordForm.formState.isSubmitting}
												{...field}
											/>
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
												onClick={() => setShowPassword((prev) => !prev)}
												aria-label={
													showPassword
														? t("login.hidePassword")
														: t("login.showPassword")
												}
												disabled={passwordForm.formState.isSubmitting}
											>
												{showPassword ? (
													<EyeOff className="size-4" aria-hidden="true" />
												) : (
													<Eye className="size-4" aria-hidden="true" />
												)}
											</Button>
										</div>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>

						<Button
							type="submit"
							className="w-full"
							disabled={passwordForm.formState.isSubmitting || skipping}
						>
							{passwordForm.formState.isSubmitting ? (
								<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							) : null}
							{tCommon("actions.continue")}
						</Button>
					</form>
					{skipSection}
				</Form>
			) : null}

			{step === "verify" && enrollment ? (
				<div className="space-y-4">
					<TotpVerificationStep
						totpURI={enrollment.totpURI}
						onVerify={handleVerifyTotp}
					/>
					{skipSection}
				</div>
			) : null}

			{step === "backup" && enrollment ? (
				<BackupCodesStep
					backupCodes={enrollment.backupCodes}
					continueLabel={tCommon("actions.continue")}
					onContinue={() => navigate({ to: "/dashboard" })}
				/>
			) : null}
		</div>
	);
}
