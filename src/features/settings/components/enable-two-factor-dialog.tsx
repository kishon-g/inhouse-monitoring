import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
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
import {
	type ConfirmPasswordInput,
	createConfirmPasswordSchema,
} from "#/features/authentication/schemas";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

interface EnableTwoFactorDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onCompleted: () => void;
}

export function EnableTwoFactorDialog({
	open,
	onOpenChange,
	onCompleted,
}: EnableTwoFactorDialogProps) {
	const tAuth = useTranslations("auth");
	const tSettings = useTranslations("settings");
	const tCommon = useTranslations("common");

	const [step, setStep] = useState<"password" | "verify" | "backup">(
		"password",
	);
	const [enrollment, setEnrollment] = useState<TotpEnrollmentPayload | null>(
		null,
	);
	const [showPassword, setShowPassword] = useState(false);

	const confirmPasswordSchema = useMemo(
		() => createConfirmPasswordSchema(tAuth),
		[tAuth],
	);

	const passwordForm = useForm<ConfirmPasswordInput>({
		resolver: zodResolver(confirmPasswordSchema),
		defaultValues: { password: "" },
	});

	function resetState() {
		setStep("password");
		setEnrollment(null);
		setShowPassword(false);
		passwordForm.reset({ password: "" });
	}

	function handleOpenChange(nextOpen: boolean) {
		if (!nextOpen && step === "backup") {
			// Require explicit acknowledgement on backup step before closing
			return;
		}
		if (!nextOpen) {
			resetState();
		}
		onOpenChange(nextOpen);
	}

	async function handleConfirmPassword(values: ConfirmPasswordInput) {
		const { data, error } = await authClient.twoFactor.enable({
			password: values.password,
			issuer: "Inhouse Monitoring",
		});

		if (error || !data) {
			toast.error(tAuth("setup2fa.errors.invalidPassword"));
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

	async function handleVerifyTotp(code: string) {
		const { error } = await authClient.twoFactor.verifyTotp({ code });

		if (error) {
			toast.error(tAuth("setup2fa.errors.invalidCode"));
			return;
		}

		toast.success(tAuth("setup2fa.enabledToast"));
		setStep("backup");
	}

	function handleFinish() {
		resetState();
		onOpenChange(false);
		onCompleted();
	}

	const description =
		step === "password"
			? tSettings("security.enable2faDialog.passwordDescription")
			: step === "verify"
				? tSettings("security.enable2faDialog.verifyDescription")
				: tSettings("security.enable2faDialog.backupDescription");

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent
				className="sm:max-w-md"
				showCloseButton={step !== "backup"}
				onEscapeKeyDown={(event) => {
					if (step === "backup") {
						event.preventDefault();
					}
				}}
				onInteractOutside={(event) => {
					if (step === "backup") {
						event.preventDefault();
					}
				}}
			>
				<DialogHeader>
					<DialogTitle>
						{step === "backup"
							? tAuth("setup2fa.backupTitle")
							: tSettings("security.enable2faDialog.title")}
					</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>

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
										<FormLabel>{tAuth("setup2fa.currentPassword")}</FormLabel>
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
															? tAuth("login.hidePassword")
															: tAuth("login.showPassword")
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

							<DialogFooter>
								<Button
									type="button"
									variant="outline"
									onClick={() => handleOpenChange(false)}
									disabled={passwordForm.formState.isSubmitting}
								>
									{tSettings("security.enable2faDialog.cancel")}
								</Button>
								<Button
									type="submit"
									disabled={passwordForm.formState.isSubmitting}
								>
									{passwordForm.formState.isSubmitting ? (
										<Loader2
											className="size-4 animate-spin"
											aria-hidden="true"
										/>
									) : null}
									{tCommon("actions.continue")}
								</Button>
							</DialogFooter>
						</form>
					</Form>
				) : null}

				{step === "verify" && enrollment ? (
					<TotpVerificationStep
						totpURI={enrollment.totpURI}
						onVerify={handleVerifyTotp}
					/>
				) : null}

				{step === "backup" && enrollment ? (
					<BackupCodesStep
						backupCodes={enrollment.backupCodes}
						continueLabel={tSettings("security.enable2faDialog.done")}
						onContinue={handleFinish}
					/>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
