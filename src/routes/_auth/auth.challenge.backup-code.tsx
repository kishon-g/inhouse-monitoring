import { zodResolver } from "@hookform/resolvers/zod";
import {
	createFileRoute,
	Link,
	redirect,
	useNavigate,
} from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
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
	type BackupCodeInput,
	createBackupCodeSchema,
} from "#/features/authentication/schemas";
import { cancelPendingTwoFactorChallengeFn } from "#/features/authentication/server";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_auth/auth/challenge/backup-code")({
	beforeLoad: ({ context }) => {
		if (!context.pendingUser.hasAuthenticator) {
			throw redirect({ to: "/auth/challenge", replace: true });
		}
	},
	component: BackupCodeChallengePage,
});

function BackupCodeChallengePage() {
	const navigate = useNavigate();
	const t = useTranslations("auth");
	const [cancelling, setCancelling] = useState(false);

	const backupCodeSchema = useMemo(() => createBackupCodeSchema(t), [t]);

	const form = useForm<BackupCodeInput>({
		resolver: zodResolver(backupCodeSchema),
		defaultValues: { code: "" },
	});

	async function handleVerifyBackupCode(values: BackupCodeInput) {
		try {
			const { error } = await authClient.twoFactor.verifyBackupCode({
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
			await navigate({ to: "/dashboard", replace: true });
		} catch {
			toast.error(t("verify2fa.errors.verificationFailed"));
		}
	}

	async function handleBackToSignIn() {
		setCancelling(true);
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
						{t("verify2fa.backupTitle")}
					</h1>
					<p className="text-sm text-muted-foreground">
						{t("verify2fa.backupCodeDescription")}
					</p>
				</div>
			</div>

			<Form {...form}>
				<form
					onSubmit={form.handleSubmit(handleVerifyBackupCode)}
					className="space-y-5"
					noValidate
				>
					<FormField
						control={form.control}
						name="code"
						render={({ field }) => (
							<FormItem>
								<FormLabel>{t("verify2fa.code")}</FormLabel>
								<FormControl>
									<Input
										autoComplete="off"
										autoCapitalize="none"
										autoCorrect="off"
										spellCheck={false}
										enterKeyHint="done"
										disabled={form.formState.isSubmitting}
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
						disabled={form.formState.isSubmitting}
					>
						{form.formState.isSubmitting ? (
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						) : null}
						{t("verify2fa.verify")}
					</Button>
				</form>
			</Form>

			<div className="pt-2 text-sm">
				<Link
					to="/auth/challenge"
					className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
				>
					<ArrowLeft className="size-3.5" aria-hidden="true" />
					{t("verify2fa.chooseAnotherMethod")}
				</Link>
			</div>
		</div>
	);
}
