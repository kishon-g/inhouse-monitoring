import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import {
	ArrowLeft,
	ChevronRight,
	Circle,
	CircleCheck,
	CircleX,
	Eye,
	EyeOff,
	KeyRound,
	Loader2,
	ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
} from "#/components/ui/input-otp";
import { Separator } from "#/components/ui/separator";
import { useSetWideAuthLayout } from "#/features/authentication/auth-layout-context";
import {
	type BackupCodeInput,
	createBackupCodeSchema,
	createForgotPasswordEmailSchema,
	createOtpCodeSchema,
	createResetPasswordSchema,
	type ForgotPasswordEmailInput,
	type OtpCodeInput,
	type ResetPasswordInput,
} from "#/features/authentication/schemas";
import {
	completePasswordResetFn,
	requestPasswordResetOtpFn,
	verifyPasswordResetOtpFn,
	verifyPasswordResetTwoFactorFn,
} from "#/features/authentication/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_auth/forgot-password")({
	component: ForgotPasswordPage,
});

type Step =
	| "email"
	| "otp"
	| "two_factor"
	| "two_factor_totp"
	| "two_factor_backup"
	| "reset";

function ForgotPasswordPage() {
	const navigate = useNavigate();
	const t = useTranslations("auth");

	const [step, setStep] = useState<Step>("email");
	useSetWideAuthLayout(step === "two_factor");
	const [email, setEmail] = useState("");
	const [challengeToken, setChallengeToken] = useState("");
	const [resetToken, setResetToken] = useState("");
	const [resendCooldown, setResendCooldown] = useState(0);
	const [resending, setResending] = useState(false);
	const [dailyLimitReached, setDailyLimitReached] = useState(false);
	const [showNew, setShowNew] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);

	useEffect(() => {
		if (resendCooldown <= 0) return;
		const timer = window.setInterval(() => {
			setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
		}, 1000);
		return () => window.clearInterval(timer);
	}, [resendCooldown]);

	const emailSchema = useMemo(() => createForgotPasswordEmailSchema(t), [t]);
	const otpSchema = useMemo(() => createOtpCodeSchema(t), [t]);
	const backupSchema = useMemo(() => createBackupCodeSchema(t), [t]);
	const resetSchema = useMemo(() => createResetPasswordSchema(t), [t]);

	const emailForm = useForm<ForgotPasswordEmailInput>({
		resolver: zodResolver(emailSchema),
		defaultValues: { email: "" },
	});

	const otpForm = useForm<OtpCodeInput>({
		resolver: zodResolver(otpSchema),
		defaultValues: { code: "" },
	});

	const totpForm = useForm<OtpCodeInput>({
		resolver: zodResolver(otpSchema),
		defaultValues: { code: "" },
	});

	const backupForm = useForm<BackupCodeInput>({
		resolver: zodResolver(backupSchema),
		defaultValues: { code: "" },
	});

	const resetForm = useForm<ResetPasswordInput>({
		resolver: zodResolver(resetSchema),
		mode: "onChange",
		defaultValues: { newPassword: "", confirmPassword: "" },
	});

	const newPasswordValue = resetForm.watch("newPassword");
	const confirmPasswordValue = resetForm.watch("confirmPassword");
	const hasStartedNewPassword = newPasswordValue.length > 0;

	const passwordCriteria = [
		{
			id: "minLength",
			label: t("resetPassword.criteria.minLength"),
			met: newPasswordValue.length >= 12,
			touched: hasStartedNewPassword,
		},
		{
			id: "uppercase",
			label: t("resetPassword.criteria.uppercase"),
			met: /[A-Z]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "lowercase",
			label: t("resetPassword.criteria.lowercase"),
			met: /[a-z]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "number",
			label: t("resetPassword.criteria.number"),
			met: /\d/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "special",
			label: t("resetPassword.criteria.special"),
			met: /[^A-Za-z0-9]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
	];

	const passwordsMatch =
		confirmPasswordValue.length > 0 &&
		newPasswordValue === confirmPasswordValue;

	const canSubmitReset =
		passwordCriteria.every((item) => item.met) &&
		passwordsMatch &&
		!resetForm.formState.isSubmitting;

	async function handleRequestOtp(values: ForgotPasswordEmailInput) {
		setDailyLimitReached(false);
		const normalized = values.email.trim().toLowerCase();

		try {
			await requestPasswordResetOtpFn({
				data: { email: normalized, isResend: false },
			});
			setEmail(normalized);
			setResendCooldown(60);
			otpForm.reset({ code: "" });
			setStep("otp");
		} catch {
			toast.error(t("forgotPassword.errors.sendFailed"));
		}
	}

	async function handleResendOtp() {
		if (resendCooldown > 0 || resending || dailyLimitReached) return;
		setResending(true);

		try {
			await requestPasswordResetOtpFn({
				data: { email, isResend: true },
			});
			setResendCooldown(60);
			toast.success(t("forgotPassword.codeResentToast"));
		} catch (error) {
			const msg = error instanceof Error ? error.message : "";
			if (msg.includes("DAILY_LIMIT_REACHED")) {
				setDailyLimitReached(true);
				toast.error(t("forgotPassword.dailyLimitReached"));
			} else if (msg.includes("COOLDOWN_ACTIVE")) {
				toast.error(t("forgotPassword.errors.cooldownActive"));
			} else {
				toast.error(t("forgotPassword.errors.sendFailed"));
			}
		} finally {
			setResending(false);
		}
	}

	async function handleVerifyOtp(values: OtpCodeInput) {
		try {
			const result = await verifyPasswordResetOtpFn({
				data: { email, otp: values.code.trim() },
			});
			if (result.nextStep === "two_factor") {
				setChallengeToken(result.challengeToken);
				totpForm.reset({ code: "" });
				backupForm.reset({ code: "" });
				setStep("two_factor");
			} else {
				setResetToken(result.resetToken);
				resetForm.reset({ newPassword: "", confirmPassword: "" });
				setStep("reset");
			}
		} catch (error) {
			const msg = error instanceof Error ? error.message : "";
			if (msg.includes("OTP_EXPIRED")) {
				toast.error(t("forgotPassword.errors.otpExpired"));
			} else if (msg.includes("TOO_MANY_ATTEMPTS")) {
				toast.error(t("forgotPassword.errors.tooManyAttempts"));
			} else {
				toast.error(t("forgotPassword.errors.invalidOtp"));
			}
		}
	}

	async function handleVerifyTwoFactor(
		method: "totp" | "backup_code",
		code: string,
	) {
		try {
			const result = await verifyPasswordResetTwoFactorFn({
				data: { challengeToken, method, code: code.trim() },
			});
			setResetToken(result.resetToken);
			resetForm.reset({ newPassword: "", confirmPassword: "" });
			setStep("reset");
		} catch (error) {
			const msg = error instanceof Error ? error.message : "";
			if (msg.includes("TWO_FACTOR_LOCKED")) {
				toast.error(t("forgotPassword.errors.twoFactorLocked"));
			} else if (msg.includes("CHALLENGE_EXPIRED")) {
				toast.error(t("forgotPassword.errors.challengeExpired"));
				setStep("email");
			} else if (msg.includes("TOO_MANY_ATTEMPTS")) {
				toast.error(t("forgotPassword.errors.tooManyAttempts"));
				setStep("email");
			} else {
				toast.error(t("forgotPassword.errors.invalidTwoFactor"));
			}
		}
	}

	async function handleResetPassword(values: ResetPasswordInput) {
		try {
			await completePasswordResetFn({
				data: { token: resetToken, newPassword: values.newPassword },
			});
			toast.success(t("forgotPassword.successToast"));
			await navigate({ to: "/login" });
		} catch (error) {
			const msg = error instanceof Error ? error.message : "";
			if (msg.includes("TOKEN_INVALID_OR_EXPIRED")) {
				toast.error(t("forgotPassword.errors.tokenExpired"));
				setStep("email");
			} else {
				toast.error(t("forgotPassword.errors.generic"));
			}
		}
	}

	const heading =
		step === "email"
			? t("forgotPassword.title")
			: step === "otp"
				? t("forgotPassword.otpTitle")
				: step === "two_factor"
					? t("forgotPassword.twoFactorTitle")
					: step === "two_factor_totp"
						? t("verify2fa.options.authenticator")
						: step === "two_factor_backup"
							? t("verify2fa.backupTitle")
							: t("forgotPassword.resetTitle");

	const subheading =
		step === "two_factor_totp"
			? t("verify2fa.authenticatorDescription")
			: step === "two_factor_backup"
				? t("verify2fa.backupCodeDescription")
				: null;

	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<Link
					to="/login"
					className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
				>
					<ArrowLeft className="size-3.5" aria-hidden="true" />
					{t("forgotPassword.backToSignIn")}
				</Link>
				<div className="space-y-1.5">
					<h1 className="text-2xl font-semibold text-foreground">{heading}</h1>
					{subheading ? (
						<p className="text-sm text-muted-foreground">{subheading}</p>
					) : null}
				</div>
			</div>

			{step === "email" ? (
				<Form {...emailForm}>
					<form
						onSubmit={emailForm.handleSubmit(handleRequestOtp)}
						className="space-y-4"
						noValidate
					>
						<FormField
							control={emailForm.control}
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("forgotPassword.email")}</FormLabel>
									<FormControl>
										<Input
											type="email"
											autoComplete="email"
											autoCapitalize="none"
											spellCheck={false}
											disabled={emailForm.formState.isSubmitting}
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>

						<Button
							type="submit"
							className="w-full"
							disabled={emailForm.formState.isSubmitting}
						>
							{emailForm.formState.isSubmitting ? (
								<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							) : null}
							{t("forgotPassword.sendCode")}
						</Button>
					</form>
				</Form>
			) : null}

			{step === "otp" ? (
				<div className="space-y-5">
					<p className="text-sm text-muted-foreground">
						{t("forgotPassword.otpNeutralNotice", { email })}
					</p>

					<Form {...otpForm}>
						<form
							onSubmit={otpForm.handleSubmit(handleVerifyOtp)}
							className="space-y-4"
							noValidate
						>
							<FormField
								control={otpForm.control}
								name="code"
								render={({ field }) => (
									<FormItem className="flex flex-col items-center">
										<FormLabel className="text-center">
											{t("forgotPassword.code")}
										</FormLabel>
										<FormControl>
											<InputOTP
												maxLength={6}
												pattern={REGEXP_ONLY_DIGITS}
												autoComplete="one-time-code"
												containerClassName="justify-center"
												disabled={otpForm.formState.isSubmitting}
												value={field.value}
												onChange={field.onChange}
											>
												<InputOTPGroup>
													<InputOTPSlot index={0} />
													<InputOTPSlot index={1} />
													<InputOTPSlot index={2} />
													<InputOTPSlot index={3} />
													<InputOTPSlot index={4} />
													<InputOTPSlot index={5} />
												</InputOTPGroup>
											</InputOTP>
										</FormControl>
										<FormMessage className="text-center" />
									</FormItem>
								)}
							/>

							<Button
								type="submit"
								className="w-full"
								disabled={otpForm.formState.isSubmitting}
							>
								{otpForm.formState.isSubmitting ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("forgotPassword.verify")}
							</Button>
						</form>
					</Form>

					<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
						<Button
							type="button"
							variant="link"
							size="sm"
							className="h-auto p-0"
							disabled={resendCooldown > 0 || resending || dailyLimitReached}
							onClick={handleResendOtp}
						>
							{resendCooldown > 0
								? t("forgotPassword.resendIn", { seconds: resendCooldown })
								: t("forgotPassword.resendCode")}
						</Button>

						<Button
							type="button"
							variant="link"
							size="sm"
							className="h-auto p-0 text-muted-foreground"
							onClick={() => {
								setDailyLimitReached(false);
								setStep("email");
							}}
						>
							{t("forgotPassword.changeEmail")}
						</Button>
					</div>
				</div>
			) : null}

			{step === "two_factor" ? (
				<div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.25fr)] md:gap-10">
					<div className="min-w-0">
						<p className="text-sm text-muted-foreground break-all">{email}</p>
					</div>

					<Separator
						orientation="vertical"
						className="hidden h-auto self-stretch md:block"
					/>
					<Separator orientation="horizontal" className="md:hidden" />

					<nav aria-label={t("verify2fa.methodsNavLabel")}>
						<ul className="space-y-3">
							<li>
								<button
									type="button"
									onClick={() => {
										totpForm.reset({ code: "" });
										setStep("two_factor_totp");
									}}
									className="group flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								>
									<span className="flex items-center gap-3">
										<ShieldCheck
											className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
											aria-hidden="true"
										/>
										<span className="text-sm font-medium text-foreground">
											{t("verify2fa.options.authenticator")}
										</span>
									</span>
									<ChevronRight
										className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
										aria-hidden="true"
									/>
								</button>
							</li>

							<li>
								<button
									type="button"
									onClick={() => {
										backupForm.reset({ code: "" });
										setStep("two_factor_backup");
									}}
									className="group flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								>
									<span className="flex items-center gap-3">
										<KeyRound
											className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
											aria-hidden="true"
										/>
										<span className="text-sm font-medium text-foreground">
											{t("verify2fa.options.backupCodes")}
										</span>
									</span>
									<ChevronRight
										className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
										aria-hidden="true"
									/>
								</button>
							</li>
						</ul>
					</nav>
				</div>
			) : null}

			{step === "two_factor_totp" ? (
				<div className="space-y-4">
					<Form {...totpForm}>
						<form
							onSubmit={totpForm.handleSubmit((values) =>
								handleVerifyTwoFactor("totp", values.code),
							)}
							className="space-y-4"
							noValidate
						>
							<FormField
								control={totpForm.control}
								name="code"
								render={({ field }) => (
									<FormItem className="flex flex-col items-center">
										<FormLabel className="text-center">
											{t("forgotPassword.code")}
										</FormLabel>
										<FormControl>
											<InputOTP
												maxLength={6}
												pattern={REGEXP_ONLY_DIGITS}
												autoComplete="one-time-code"
												containerClassName="justify-center"
												disabled={totpForm.formState.isSubmitting}
												value={field.value}
												onChange={field.onChange}
											>
												<InputOTPGroup>
													<InputOTPSlot index={0} />
													<InputOTPSlot index={1} />
													<InputOTPSlot index={2} />
													<InputOTPSlot index={3} />
													<InputOTPSlot index={4} />
													<InputOTPSlot index={5} />
												</InputOTPGroup>
											</InputOTP>
										</FormControl>
										<FormMessage className="text-center" />
									</FormItem>
								)}
							/>

							<Button
								type="submit"
								className="w-full"
								disabled={totpForm.formState.isSubmitting}
							>
								{totpForm.formState.isSubmitting ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("forgotPassword.verify")}
							</Button>
						</form>
					</Form>

					<div className="pt-2 text-sm">
						<button
							type="button"
							onClick={() => setStep("two_factor")}
							className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground"
						>
							<ArrowLeft className="size-3.5" aria-hidden="true" />
							{t("verify2fa.chooseAnotherMethod")}
						</button>
					</div>
				</div>
			) : null}

			{step === "two_factor_backup" ? (
				<div className="space-y-4">
					<Form {...backupForm}>
						<form
							onSubmit={backupForm.handleSubmit((values) =>
								handleVerifyTwoFactor("backup_code", values.code),
							)}
							className="space-y-4"
							noValidate
						>
							<FormField
								control={backupForm.control}
								name="code"
								render={({ field }) => (
									<FormItem>
										<FormLabel>{t("forgotPassword.backupCode")}</FormLabel>
										<FormControl>
											<Input
												type="text"
												autoComplete="off"
												spellCheck={false}
												disabled={backupForm.formState.isSubmitting}
												{...field}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<Button
								type="submit"
								className="w-full"
								disabled={backupForm.formState.isSubmitting}
							>
								{backupForm.formState.isSubmitting ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("forgotPassword.verify")}
							</Button>
						</form>
					</Form>

					<div className="pt-2 text-sm">
						<button
							type="button"
							onClick={() => setStep("two_factor")}
							className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground"
						>
							<ArrowLeft className="size-3.5" aria-hidden="true" />
							{t("verify2fa.chooseAnotherMethod")}
						</button>
					</div>
				</div>
			) : null}

			{step === "reset" ? (
				<Form {...resetForm}>
					<form
						onSubmit={resetForm.handleSubmit(handleResetPassword)}
						className="space-y-4"
						noValidate
					>
						<FormField
							control={resetForm.control}
							name="newPassword"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("forgotPassword.newPassword")}</FormLabel>
									<FormControl>
										<div className="relative">
											<Input
												type={showNew ? "text" : "password"}
												autoComplete="new-password"
												className="pr-10"
												disabled={resetForm.formState.isSubmitting}
												{...field}
											/>
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
												onClick={() => setShowNew((prev) => !prev)}
												aria-label={
													showNew
														? t("login.hidePassword")
														: t("login.showPassword")
												}
											>
												{showNew ? (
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

						<FormField
							control={resetForm.control}
							name="confirmPassword"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("forgotPassword.confirmPassword")}</FormLabel>
									<FormControl>
										<div className="relative">
											<Input
												type={showConfirm ? "text" : "password"}
												autoComplete="new-password"
												className="pr-10"
												disabled={resetForm.formState.isSubmitting}
												{...field}
											/>
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
												onClick={() => setShowConfirm((prev) => !prev)}
												aria-label={
													showConfirm
														? t("login.hidePassword")
														: t("login.showPassword")
												}
											>
												{showConfirm ? (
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

						<div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
							<p className="text-xs font-medium text-muted-foreground">
								{t("resetPassword.criteriaHeading")}
							</p>
							<ul className="space-y-1.5 text-xs">
								{passwordCriteria.map((item) => (
									<li key={item.id} className="flex items-center gap-2">
										{item.met ? (
											<CircleCheck
												className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
												aria-hidden="true"
											/>
										) : item.touched ? (
											<CircleX
												className="size-3.5 shrink-0 text-destructive"
												aria-hidden="true"
											/>
										) : (
											<Circle
												className="size-3.5 shrink-0 text-muted-foreground"
												aria-hidden="true"
											/>
										)}
										<span
											className={
												item.met
													? "text-emerald-700 dark:text-emerald-400"
													: item.touched
														? "text-destructive"
														: "text-muted-foreground"
											}
										>
											{item.label}
										</span>
									</li>
								))}
								<li className="flex items-center gap-2">
									{passwordsMatch ? (
										<CircleCheck
											className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
											aria-hidden="true"
										/>
									) : confirmPasswordValue.length > 0 ? (
										<CircleX
											className="size-3.5 shrink-0 text-destructive"
											aria-hidden="true"
										/>
									) : (
										<Circle
											className="size-3.5 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									)}
									<span
										className={
											passwordsMatch
												? "text-emerald-700 dark:text-emerald-400"
												: confirmPasswordValue.length > 0
													? "text-destructive"
													: "text-muted-foreground"
										}
									>
										{t("resetPassword.criteria.match")}
									</span>
								</li>
							</ul>
						</div>

						<Button type="submit" className="w-full" disabled={!canSubmitReset}>
							{resetForm.formState.isSubmitting ? (
								<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							) : null}
							{t("forgotPassword.updatePassword")}
						</Button>
					</form>
				</Form>
			) : null}
		</div>
	);
}
