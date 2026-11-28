import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
} from "#/components/ui/input-otp";
import { clearLoginOnboardingPassword } from "#/features/authentication/onboarding-handoff";
import {
	createOtpCodeSchema,
	type OtpCodeInput,
} from "#/features/authentication/schemas";
import { cancelPendingTwoFactorChallengeFn } from "#/features/authentication/server";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_auth/auth/challenge/email")({
	validateSearch: (
		search: Record<string, unknown>,
	): { afterVerify?: "setup-2fa" } => ({
		afterVerify: search.afterVerify === "setup-2fa" ? "setup-2fa" : undefined,
	}),
	component: EmailOtpChallengePage,
});

const RESEND_COOLDOWN_SECONDS = 60;

function EmailOtpChallengePage() {
	const { pendingUser } = Route.useRouteContext();
	const { afterVerify } = Route.useSearch();
	const navigate = useNavigate();
	const t = useTranslations("auth");
	const [sendingOtp, setSendingOtp] = useState(true);
	const [resendCooldown, setResendCooldown] = useState(0);
	const [cancelling, setCancelling] = useState(false);
	const hasAutoSentRef = useRef(false);

	useEffect(() => {
		if (resendCooldown <= 0) return;
		const timer = window.setInterval(() => {
			setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
		}, 1000);
		return () => window.clearInterval(timer);
	}, [resendCooldown]);

	const otpCodeSchema = useMemo(() => createOtpCodeSchema(t), [t]);

	const form = useForm<OtpCodeInput>({
		resolver: zodResolver(otpCodeSchema),
		defaultValues: { code: "" },
	});

	const handleSendEmailOtp = useCallback(async () => {
		setSendingOtp(true);

		const { error } = await authClient.twoFactor.sendOtp();

		setSendingOtp(false);

		if (error) {
			if (error.code === "INVALID_TWO_FACTOR_COOKIE") {
				toast.error(t("verify2fa.errors.challengeExpired"));
				await navigate({ to: "/login", replace: true });
				return;
			}
			toast.error(t("verify2fa.errors.sendFailed"));
			return;
		}

		setResendCooldown(RESEND_COOLDOWN_SECONDS);
		toast.success(t("verify2fa.codeSentToast"));
	}, [navigate, t]);

	useEffect(() => {
		if (hasAutoSentRef.current) return;
		hasAutoSentRef.current = true;
		void handleSendEmailOtp();
	}, [handleSendEmailOtp]);

	async function handleVerifyEmailOtp(values: OtpCodeInput) {
		try {
			const { error } = await authClient.twoFactor.verifyOtp({
				code: values.code,
				trustDevice: false,
			});

			if (error) {
				toast.error(t("verify2fa.errors.verificationFailed"));
				if (error.code === "INVALID_TWO_FACTOR_COOKIE") {
					await navigate({ to: "/login", replace: true });
				}
				return;
			}

			toast.success(t("verify2fa.verifiedToast"));
			if (afterVerify === "setup-2fa") {
				await navigate({ to: "/setup-2fa", replace: true });
				return;
			}
			clearLoginOnboardingPassword();
			await navigate({ to: "/dashboard", replace: true });
		} catch {
			toast.error(t("verify2fa.errors.verificationFailed"));
		}
	}

	async function handleBackToSignIn() {
		setCancelling(true);
		clearLoginOnboardingPassword();
		try {
			await cancelPendingTwoFactorChallengeFn();
		} finally {
			await navigate({ to: "/login", replace: true });
		}
	}

	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<button
					type="button"
					className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
					onClick={handleBackToSignIn}
					disabled={cancelling}
				>
					<ArrowLeft className="size-3.5" aria-hidden="true" />
					{t("verify2fa.backToSignIn")}
				</button>
				<div className="space-y-1.5">
					<h1 className="text-2xl font-semibold leading-snug text-foreground">
						{t("verify2fa.options.emailOtp")}
					</h1>
					{afterVerify === "setup-2fa" ? (
						<p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-foreground">
							{t("verify2fa.emailOtpForAuthenticatorSetup")}
						</p>
					) : null}
					<p className="text-sm text-muted-foreground break-all">
						{t("verify2fa.emailOtpDescription", { email: pendingUser.email })}
					</p>
				</div>
			</div>

			<Form {...form}>
				<form
					onSubmit={form.handleSubmit(handleVerifyEmailOtp)}
					className="space-y-5"
					noValidate
				>
					<FormField
						control={form.control}
						name="code"
						render={({ field }) => (
							<FormItem className="flex flex-col items-center">
								<FormLabel className="sr-only">{t("verify2fa.code")}</FormLabel>
								<FormControl>
									<InputOTP
										maxLength={6}
										pattern={REGEXP_ONLY_DIGITS}
										inputMode="numeric"
										autoComplete="one-time-code"
										enterKeyHint="done"
										containerClassName="justify-center"
										disabled={form.formState.isSubmitting}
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
								<FormMessage />
							</FormItem>
						)}
					/>

					<Button
						type="submit"
						className="w-full"
						disabled={form.formState.isSubmitting}
					>
						{form.formState.isSubmitting ? (
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						) : null}
						{t("verify2fa.verify")}
					</Button>
				</form>
			</Form>

			<div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-sm">
				<Link
					to="/auth/challenge"
					className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
				>
					<ArrowLeft className="size-3.5" aria-hidden="true" />
					{t("verify2fa.chooseAnotherMethod")}
				</Link>

				<Button
					type="button"
					variant="link"
					size="sm"
					className="h-auto p-0"
					onClick={() => void handleSendEmailOtp()}
					disabled={sendingOtp || resendCooldown > 0}
				>
					{sendingOtp ? (
						<Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
					) : null}
					{resendCooldown > 0
						? t("verify2fa.resendIn", { seconds: resendCooldown })
						: t("verify2fa.resendCode")}
				</Button>
			</div>
		</div>
	);
}
