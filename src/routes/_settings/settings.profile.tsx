import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Eye, EyeOff, Loader2, Upload } from "lucide-react";
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmActionDialog } from "#/components/shared/confirm-action-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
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
import { Label } from "#/components/ui/label";
import { usePermissions } from "#/features/permissions/context";
import { SectionedSettingsLayout } from "#/features/settings/components/sectioned-settings-layout";
import {
	createEmailSchema,
	createProfileSchema,
	type EmailInput,
	type ProfileInput,
} from "#/features/settings/schemas";
import {
	confirmOwnEmailChangeFn,
	requestOwnEmailChangeFn,
	updateOwnProfileFn,
	verifyOwnEmailChangeFn,
} from "#/features/settings/server";
import { useTranslations } from "#/i18n";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const Route = createFileRoute("/_settings/settings/profile")({
	component: ProfileSettingsPage,
});

function splitName(
	name: string,
	firstName?: string | null,
	lastName?: string | null,
) {
	if (firstName || lastName) {
		return { firstName: firstName ?? "", lastName: lastName ?? "" };
	}
	const parts = name.trim().split(/\s+/);
	return {
		firstName: parts[0] ?? "",
		lastName: parts.slice(1).join(" "),
	};
}

function ProfileSettingsPage() {
	const { user } = Route.useRouteContext();
	const { can } = usePermissions();
	const canEditProfile = can("settings.profile.edit");
	const canChangeEmail = can("settings.email.change");
	const router = useRouter();
	const t = useTranslations("settings");
	const tAuth = useTranslations("auth");
	const tDash = useTranslations("dashboard");
	const fileInputRef = useRef<HTMLInputElement>(null);

	const initialNames = splitName(user.name, user.firstName, user.lastName);
	const [avatarPreview, setAvatarPreview] = useState<string | null>(
		user.image ?? null,
	);
	const [avatarDirty, setAvatarDirty] = useState(false);
	const [avatarError, setAvatarError] = useState<string | null>(null);
	const [emailError, setEmailError] = useState<string | null>(null);
	const [showPassword, setShowPassword] = useState(false);
	const [pendingEmailChange, setPendingEmailChange] =
		useState<EmailInput | null>(null);
	const [emailDialogStep, setEmailDialogStep] = useState<
		"closed" | "warning" | "verify"
	>("closed");
	const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
	const [warningError, setWarningError] = useState<string | null>(null);
	const [otpInput, setOtpInput] = useState("");
	const [otpError, setOtpError] = useState<string | null>(null);
	const [confirmingEmail, setConfirmingEmail] = useState(false);
	const [resendingOtp, setResendingOtp] = useState(false);
	const [resendCooldown, setResendCooldown] = useState(0);

	useEffect(() => {
		if (resendCooldown <= 0) return;
		const timer = window.setInterval(() => {
			setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
		}, 1000);
		return () => window.clearInterval(timer);
	}, [resendCooldown]);

	const profileSchema = useMemo(() => createProfileSchema(t), [t]);
	const emailSchema = useMemo(() => createEmailSchema(t), [t]);

	const profileForm = useForm<ProfileInput>({
		resolver: zodResolver(profileSchema),
		defaultValues: {
			firstName: initialNames.firstName,
			lastName: initialNames.lastName,
		},
	});

	const emailForm = useForm<EmailInput>({
		resolver: zodResolver(emailSchema),
		defaultValues: {
			newEmail: "",
			currentPassword: "",
		},
	});

	function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
		setAvatarError(null);
		const file = event.target.files?.[0];
		if (!file) return;

		if (!ALLOWED_MIME_TYPES.has(file.type)) {
			setAvatarError(t("errors.invalidAvatarType"));
			return;
		}
		if (file.size > MAX_AVATAR_BYTES) {
			setAvatarError(t("errors.avatarTooLarge"));
			return;
		}

		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === "string") {
				setAvatarPreview(reader.result);
				setAvatarDirty(true);
			}
		};
		reader.readAsDataURL(file);
	}

	async function onSaveProfile(values: ProfileInput) {
		setAvatarError(null);
		try {
			await updateOwnProfileFn({
				data: {
					firstName: values.firstName,
					lastName: values.lastName,
					...(avatarDirty ? { image: avatarPreview } : {}),
				},
			});
			setAvatarDirty(false);
			profileForm.reset({
				firstName: values.firstName.trim(),
				lastName: values.lastName.trim(),
			});
			toast.success(t("profile.profileSaved"));
			await router.invalidate();
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("INVALID_AVATAR_TYPE")) {
				setAvatarError(t("errors.invalidAvatarType"));
			} else if (message.includes("AVATAR_TOO_LARGE")) {
				setAvatarError(t("errors.avatarTooLarge"));
			} else {
				toast.error(t("errors.generic"));
			}
		}
	}

	function mapEmailRequestError(error: unknown): string {
		const message = error instanceof Error ? error.message : "";
		if (message.includes("INVALID_PASSWORD")) {
			return t("errors.invalidPassword");
		}
		if (message.includes("SAME_EMAIL")) {
			return t("errors.sameEmail");
		}
		if (message.includes("EMAIL_ALREADY_IN_USE")) {
			return t("errors.emailInUse");
		}
		if (message.includes("EMAIL_DELIVERY_FAILED")) {
			return t("errors.emailDeliveryFailed");
		}
		return t("errors.generic");
	}

	async function onRequestEmailChange(values: EmailInput) {
		setEmailError(null);
		try {
			await verifyOwnEmailChangeFn({
				data: {
					newEmail: values.newEmail,
					currentPassword: values.currentPassword,
				},
			});
			setWarningError(null);
			setOtpInput("");
			setOtpError(null);
			setPendingEmailChange(values);
			setEmailDialogStep("warning");
		} catch (error) {
			setEmailError(mapEmailRequestError(error));
		}
	}

	async function handleProceedEmailWarning() {
		if (!pendingEmailChange) return;
		setSendingEmailOtp(true);
		setWarningError(null);
		try {
			await requestOwnEmailChangeFn({
				data: {
					newEmail: pendingEmailChange.newEmail,
					currentPassword: pendingEmailChange.currentPassword,
				},
			});
			setOtpInput("");
			setOtpError(null);
			setResendCooldown(30);
			setEmailDialogStep("verify");
			toast.success(t("profile.emailOtpSentToast"));
		} catch (error) {
			setWarningError(mapEmailRequestError(error));
		} finally {
			setSendingEmailOtp(false);
		}
	}

	async function handleResendEmailOtp() {
		if (!pendingEmailChange) return;
		setResendingOtp(true);
		setOtpError(null);
		try {
			await requestOwnEmailChangeFn({
				data: {
					newEmail: pendingEmailChange.newEmail,
					currentPassword: pendingEmailChange.currentPassword,
				},
			});
			setOtpInput("");
			setResendCooldown(30);
			toast.success(t("profile.emailOtpSentToast"));
		} catch (error) {
			setOtpError(mapEmailRequestError(error));
		} finally {
			setResendingOtp(false);
		}
	}

	function handleCloseEmailDialog() {
		if (confirmingEmail || resendingOtp || sendingEmailOtp) return;
		setEmailDialogStep("closed");
		setPendingEmailChange(null);
		setWarningError(null);
		setOtpInput("");
		setOtpError(null);
	}

	async function handleConfirmEmailChange() {
		if (!pendingEmailChange || otpInput.length !== 6) return;
		setConfirmingEmail(true);
		setOtpError(null);

		try {
			await confirmOwnEmailChangeFn({
				data: { otp: otpInput },
			});
			setEmailDialogStep("closed");
			setPendingEmailChange(null);
			setOtpInput("");
			setOtpError(null);
			emailForm.reset({ newEmail: "", currentPassword: "" });
			toast.success(t("profile.emailSaved"));
			await router.invalidate();
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("INVALID_OTP")) {
				setOtpError(t("errors.invalidOtp"));
			} else if (message.includes("OTP_EXPIRED")) {
				setOtpError(t("errors.otpExpired"));
			} else if (message.includes("TOO_MANY_ATTEMPTS")) {
				setOtpError(t("errors.tooManyAttempts"));
			} else if (message.includes("EMAIL_ALREADY_IN_USE")) {
				setOtpError(t("errors.emailInUse"));
			} else {
				setOtpError(t("errors.generic"));
			}
		} finally {
			setConfirmingEmail(false);
		}
	}

	const roleLabel =
		user.role === "SUPER_ADMIN"
			? tDash("roles.SUPER_ADMIN")
			: user.role === "ADMIN"
				? tDash("roles.ADMIN")
				: tDash("roles.USER");

	const initials = (
		`${initialNames.firstName[0] ?? ""}${initialNames.lastName[0] ?? ""}` ||
		user.email.slice(0, 2)
	).toUpperCase();

	return (
		<>
			<SectionedSettingsLayout
				title={t("nav.sections.account")}
				defaultOpenId="profile-details"
				sections={[
					{
						id: "profile-details",
						label: t("profile.title"),
						content: (
							<div className="space-y-6">
								<div className="space-y-3">
									<div className="text-sm font-medium text-foreground">
										{t("profile.avatar")}
									</div>
									<div className="flex flex-wrap items-center gap-4">
										<Avatar className="size-16">
											{avatarPreview ? (
												<AvatarImage src={avatarPreview} alt={user.name} />
											) : null}
											<AvatarFallback className="text-base font-medium">
												{initials}
											</AvatarFallback>
										</Avatar>

										<div className="flex flex-wrap items-center gap-2">
											<input
												ref={fileInputRef}
												type="file"
												accept="image/jpeg,image/png,image/webp"
												onChange={handleAvatarFileChange}
												className="hidden"
											/>
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={!canEditProfile}
												onClick={() => fileInputRef.current?.click()}
											>
												<Upload className="size-4" aria-hidden="true" />
												{t("profile.uploadAvatar")}
											</Button>
											{avatarPreview ? (
												<Button
													type="button"
													variant="ghost"
													size="sm"
													disabled={!canEditProfile}
													onClick={() => {
														setAvatarPreview(null);
														setAvatarDirty((user.image ?? null) !== null);
													}}
												>
													{t("profile.removeAvatar")}
												</Button>
											) : null}
										</div>
									</div>
									{avatarError ? (
										<p role="alert" className="text-sm text-destructive">
											{avatarError}
										</p>
									) : null}
								</div>

								<div className="space-y-1 text-sm">
									<div className="text-muted-foreground">
										{t("users.columns.role")}
									</div>
									<div className="font-medium text-foreground">{roleLabel}</div>
								</div>

								<Form {...profileForm}>
									<form
										onSubmit={profileForm.handleSubmit(onSaveProfile)}
										className="max-w-xl space-y-4"
										noValidate
									>
										<div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
											<FormField
												control={profileForm.control}
												name="firstName"
												render={({ field }) => (
													<FormItem>
														<FormLabel>{t("profile.firstName")}</FormLabel>
														<FormControl>
															<Input
																autoComplete="given-name"
																disabled={
																	!canEditProfile ||
																	profileForm.formState.isSubmitting
																}
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>

											<FormField
												control={profileForm.control}
												name="lastName"
												render={({ field }) => (
													<FormItem>
														<FormLabel>{t("profile.lastName")}</FormLabel>
														<FormControl>
															<Input
																autoComplete="family-name"
																disabled={
																	!canEditProfile ||
																	profileForm.formState.isSubmitting
																}
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
										</div>

										<div className="flex justify-end">
											<Button
												type="submit"
												disabled={
													!canEditProfile ||
													profileForm.formState.isSubmitting ||
													(!profileForm.formState.isDirty && !avatarDirty)
												}
											>
												{profileForm.formState.isSubmitting ? (
													<Loader2
														className="size-4 animate-spin"
														aria-hidden="true"
													/>
												) : null}
												{t("profile.saveProfile")}
											</Button>
										</div>
									</form>
								</Form>
							</div>
						),
					},
					{
						id: "email",
						label: t("profile.emailHeading"),
						content: (
							<div className="space-y-4">
								<div className="space-y-1 text-sm">
									<div className="text-muted-foreground">
										{t("profile.currentEmail")}
									</div>
									<div className="font-medium text-foreground">
										{user.email}
									</div>
								</div>

								{emailError ? (
									<p role="alert" className="text-sm text-destructive">
										{emailError}
									</p>
								) : null}

								<Form {...emailForm}>
									<form
										onSubmit={emailForm.handleSubmit(onRequestEmailChange)}
										className="max-w-md space-y-4"
										noValidate
									>
										<FormField
											control={emailForm.control}
											name="newEmail"
											render={({ field }) => (
												<FormItem>
													<FormLabel>{t("profile.email")}</FormLabel>
													<FormControl>
														<Input
															type="email"
															autoComplete="email"
															disabled={
																!canChangeEmail ||
																emailForm.formState.isSubmitting
															}
															{...field}
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>

										<FormField
											control={emailForm.control}
											name="currentPassword"
											render={({ field }) => (
												<FormItem>
													<FormLabel>{t("profile.currentPassword")}</FormLabel>
													<FormControl>
														<div className="relative">
															<Input
																type={showPassword ? "text" : "password"}
																autoComplete="current-password"
																className="pr-10"
																disabled={
																	!canChangeEmail ||
																	emailForm.formState.isSubmitting
																}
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
															>
																{showPassword ? (
																	<EyeOff
																		className="size-4"
																		aria-hidden="true"
																	/>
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

										<div className="flex justify-end">
											<Button
												type="submit"
												disabled={
													!canChangeEmail || emailForm.formState.isSubmitting
												}
											>
												{emailForm.formState.isSubmitting ? (
													<Loader2
														className="size-4 animate-spin"
														aria-hidden="true"
													/>
												) : null}
												{t("profile.saveEmail")}
											</Button>
										</div>
									</form>
								</Form>
							</div>
						),
					},
				]}
			/>

			<ConfirmActionDialog
				open={emailDialogStep === "warning"}
				onOpenChange={(open) => {
					if (!open) handleCloseEmailDialog();
				}}
				title={t("profile.emailWarningTitle")}
				description={t("profile.emailWarningDescription", {
					email: pendingEmailChange?.newEmail ?? "",
				})}
				note={t("profile.cannotBeUndone")}
				confirmLabel={t("profile.emailWarningYes")}
				cancelLabel={t("profile.emailWarningNo")}
				loading={sendingEmailOtp}
				errorMessage={warningError}
				onConfirm={handleProceedEmailWarning}
			/>

			<ConfirmActionDialog
				open={emailDialogStep === "verify"}
				onOpenChange={(open) => {
					if (!open) handleCloseEmailDialog();
				}}
				title={t("profile.emailConfirmTitle")}
				description={t("profile.emailConfirmWarning", {
					email: pendingEmailChange?.newEmail ?? "",
				})}
				confirmLabel={t("profile.emailConfirmAction")}
				cancelLabel={t("profile.emailConfirmCancel")}
				loading={confirmingEmail}
				confirmDisabled={otpInput.length !== 6}
				errorMessage={otpError}
				onConfirm={handleConfirmEmailChange}
			>
				<div className="space-y-4">
					<div className="space-y-2">
						<Label>{t("profile.emailConfirmPrompt")}</Label>
						<InputOTP
							maxLength={6}
							pattern={REGEXP_ONLY_DIGITS}
							autoComplete="one-time-code"
							disabled={confirmingEmail}
							value={otpInput}
							onChange={setOtpInput}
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
					</div>

					<Button
						type="button"
						variant="link"
						size="sm"
						className="h-auto px-0 text-muted-foreground"
						disabled={resendingOtp || resendCooldown > 0 || confirmingEmail}
						onClick={handleResendEmailOtp}
					>
						{resendingOtp ? (
							<Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
						) : null}
						{resendCooldown > 0
							? tAuth("verify2fa.resendIn", { seconds: resendCooldown })
							: tAuth("verify2fa.resendCode")}
					</Button>
				</div>
			</ConfirmActionDialog>
		</>
	);
}
