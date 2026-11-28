import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
	createFileRoute,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import {
	Check,
	Circle,
	CircleCheck,
	CircleX,
	Copy,
	Eye,
	EyeOff,
	History,
	Loader2,
	RefreshCw,
	X,
} from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmActionDialog } from "#/components/shared/confirm-action-dialog";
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
import { Label } from "#/components/ui/label";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { usePermissions } from "#/features/permissions/context";
import { EnableTwoFactorDialog } from "#/features/settings/components/enable-two-factor-dialog";
import { SectionedSettingsLayout } from "#/features/settings/components/sectioned-settings-layout";
import {
	type ChangePasswordInput,
	createChangePasswordSchema,
} from "#/features/settings/schemas";
import {
	changeOwnPasswordFn,
	disableOwnTwoFactorFn,
	getOwnTwoFactorStatusFn,
	listOwnPastActivityFn,
	listOwnSessionsFn,
	regenerateOwnBackupCodesFn,
	revealOwnBackupCodesFn,
	revokeOtherSessionsFn,
	revokeOwnSessionFn,
} from "#/features/settings/server";
import {
	formatElapsedDuration,
	parseOsFromUserAgent,
} from "#/features/settings/utils";
import { useI18n, useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_settings/settings/security")({
	component: SecuritySettingsPage,
});

function SecuritySettingsPage() {
	const { user } = Route.useRouteContext();
	const { can } = usePermissions();
	const mustChangePassword = Boolean(user.mustChangePassword);
	const canChangePassword =
		mustChangePassword || can("settings.security.password_change");
	const canDisableTwoFactor = can("settings.security.two_factor_disable");
	const canManageSessions = can("settings.security.sessions_manage");
	const { locale } = useI18n();
	const t = useTranslations("settings");
	const tAuth = useTranslations("auth");
	const tCommon = useTranslations("common");
	const navigate = useNavigate();
	const router = useRouter();
	const queryClient = useQueryClient();

	const [passwordError, setPasswordError] = useState<string | null>(null);
	const [showCurrent, setShowCurrent] = useState(false);
	const [showNew, setShowNew] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);
	const [logoutTarget, setLogoutTarget] = useState<{
		id: string;
		isCurrent: boolean;
	} | null>(null);
	const [logoutStep, setLogoutStep] = useState<
		"closed" | "warning" | "confirm"
	>("closed");
	const [loggingOutSession, setLoggingOutSession] = useState(false);
	const [logoutSessionError, setLogoutSessionError] = useState<string | null>(
		null,
	);
	const [revokingOthers, setRevokingOthers] = useState(false);
	const [disable2faStep, setDisable2faStep] = useState<
		"closed" | "warning" | "confirm"
	>("closed");
	const [enable2faDialogOpen, setEnable2faDialogOpen] = useState(false);
	const [disabling2fa, setDisabling2fa] = useState(false);
	const [disable2faError, setDisable2faError] = useState<string | null>(null);
	const [revealedBackupCodes, setRevealedBackupCodes] = useState<
		string[] | null
	>(null);
	const [showBackupCodes, setShowBackupCodes] = useState(false);
	const [copiedBackupCodes, setCopiedBackupCodes] = useState(false);
	const [regeneratingCodes, setRegeneratingCodes] = useState(false);
	const [backupCodeAuthAction, setBackupCodeAuthAction] = useState<
		"view" | "copy" | null
	>(null);
	const [backupCodePassword, setBackupCodePassword] = useState("");
	const [showBackupCodePassword, setShowBackupCodePassword] = useState(false);
	const [verifyingBackupCodePassword, setVerifyingBackupCodePassword] =
		useState(false);
	const backupCodePasswordInputId = useId();

	const changePasswordSchema = useMemo(
		() => createChangePasswordSchema(t),
		[t],
	);

	const form = useForm<ChangePasswordInput>({
		resolver: zodResolver(changePasswordSchema),
		mode: "onChange",
		defaultValues: {
			currentPassword: "",
			newPassword: "",
			confirmPassword: "",
		},
	});

	const currentPasswordValue = form.watch("currentPassword");
	const newPasswordValue = form.watch("newPassword");
	const confirmPasswordValue = form.watch("confirmPassword");

	const hasStartedNewPassword = newPasswordValue.length > 0;

	const passwordCriteria = [
		{
			id: "minLength",
			label: t("security.criteria.minLength"),
			met: newPasswordValue.length >= 12,
			touched: hasStartedNewPassword,
		},
		{
			id: "uppercase",
			label: t("security.criteria.uppercase"),
			met: /[A-Z]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "lowercase",
			label: t("security.criteria.lowercase"),
			met: /[a-z]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "number",
			label: t("security.criteria.number"),
			met: /\d/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "special",
			label: t("security.criteria.special"),
			met: /[^A-Za-z0-9]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
	];

	const passwordsMatch =
		confirmPasswordValue.length > 0 &&
		newPasswordValue === confirmPasswordValue;

	const canSubmitPassword =
		canChangePassword &&
		currentPasswordValue.length > 0 &&
		passwordCriteria.every((item) => item.met) &&
		passwordsMatch &&
		!form.formState.isSubmitting;

	const { data: twoFactorStatus } = useQuery({
		queryKey: ["settings", "two-factor-status"],
		queryFn: () => getOwnTwoFactorStatusFn(),
	});

	const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
		queryKey: ["settings", "sessions"],
		queryFn: () => listOwnSessionsFn(),
		enabled: canManageSessions && !mustChangePassword,
	});

	const { data: pastActivity = [], isLoading: pastActivityLoading } = useQuery({
		queryKey: ["settings", "past-activity"],
		queryFn: () => listOwnPastActivityFn(),
		enabled: canManageSessions && !mustChangePassword,
	});

	const dateTimeFormatter = useMemo(
		() =>
			new Intl.DateTimeFormat(locale, {
				dateStyle: "medium",
				timeStyle: "short",
			}),
		[locale],
	);

	const isTwoFactorEnabled =
		twoFactorStatus?.enabled ?? Boolean(user.twoFactorEnabled);
	const backupCodesCount =
		revealedBackupCodes !== null
			? revealedBackupCodes.length
			: (twoFactorStatus?.backupCodesCount ?? 0);
	const maskedBackupSlots = useMemo(
		() =>
			Array.from(
				{ length: backupCodesCount },
				(_, offset) => `masked-backup-slot-${offset + 1}`,
			),
		[backupCodesCount],
	);

	function formatTwoFactorDuration(enabledAtIso: string | null): string | null {
		if (!enabledAtIso) return null;
		const diffMs = Math.max(0, Date.now() - new Date(enabledAtIso).getTime());
		const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
		if (totalHours < 1) {
			return t("security.enabledLessThanHour");
		}
		if (totalHours < 24) {
			return totalHours === 1
				? t("security.enabledForOneHour")
				: t("security.enabledForHours", { count: totalHours });
		}
		const totalDays = Math.floor(totalHours / 24);
		return totalDays === 1
			? t("security.enabledForOneDay")
			: t("security.enabledForDays", { count: totalDays });
	}

	const twoFactorDurationLabel = isTwoFactorEnabled
		? formatTwoFactorDuration(twoFactorStatus?.enabledAt ?? null)
		: null;

	async function onSubmitPassword(values: ChangePasswordInput) {
		setPasswordError(null);
		try {
			await changeOwnPasswordFn({
				data: {
					currentPassword: values.currentPassword,
					newPassword: values.newPassword,
				},
			});
			form.reset();
			toast.success(t("security.passwordUpdated"));
			await queryClient.invalidateQueries({
				queryKey: ["settings", "sessions"],
			});
			await router.invalidate();
			if (mustChangePassword) {
				await navigate({ to: "/dashboard" });
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			setPasswordError(
				message.includes("INVALID_PASSWORD")
					? t("errors.invalidPassword")
					: t("errors.generic"),
			);
		}
	}

	async function handleConfirmLogoutSession() {
		if (!logoutTarget) return;
		setLoggingOutSession(true);
		setLogoutSessionError(null);
		try {
			if (logoutTarget.isCurrent) {
				await authClient.signOut();
				setLogoutStep("closed");
				setLogoutTarget(null);
				toast.success(t("security.sessionRevoked"));
				await navigate({ to: "/login" });
				return;
			}
			await revokeOwnSessionFn({ data: { sessionId: logoutTarget.id } });
			setLogoutStep("closed");
			setLogoutTarget(null);
			toast.success(t("security.sessionRevoked"));
			await queryClient.invalidateQueries({
				queryKey: ["settings", "sessions"],
			});
			await queryClient.invalidateQueries({
				queryKey: ["settings", "past-activity"],
			});
		} catch {
			setLogoutSessionError(t("errors.generic"));
		} finally {
			setLoggingOutSession(false);
		}
	}

	async function handleRevokeOthers() {
		setRevokingOthers(true);
		try {
			await revokeOtherSessionsFn();
			toast.success(t("security.otherSessionsRevoked"));
			await queryClient.invalidateQueries({
				queryKey: ["settings", "sessions"],
			});
		} catch {
			toast.error(t("errors.generic"));
		} finally {
			setRevokingOthers(false);
		}
	}

	async function handleDisableTwoFactor() {
		setDisabling2fa(true);
		setDisable2faError(null);
		try {
			await disableOwnTwoFactorFn();
			setDisable2faStep("closed");
			setShowBackupCodes(false);
			setRevealedBackupCodes(null);
			toast.success(t("security.disable2faToast"));
			await queryClient.invalidateQueries({
				queryKey: ["settings", "two-factor-status"],
			});
			await queryClient.invalidateQueries({
				queryKey: ["settings", "sessions"],
			});
			await router.invalidate();
		} catch {
			setDisable2faError(t("errors.generic"));
		} finally {
			setDisabling2fa(false);
		}
	}

	async function copyBackupCodesToClipboard(codes: string[]) {
		if (codes.length === 0) return;
		try {
			await navigator.clipboard.writeText(codes.join("\n"));
			setCopiedBackupCodes(true);
			window.setTimeout(() => setCopiedBackupCodes(false), 2000);
			toast.success(t("security.backupCodesCopied"));
		} catch {
			toast.error(tCommon("actions.copyFailed"));
		}
	}

	function openBackupCodePasswordDialog(action: "view" | "copy") {
		setBackupCodeAuthAction(action);
		setBackupCodePassword("");
		setShowBackupCodePassword(false);
	}

	function closeBackupCodePasswordDialog() {
		if (verifyingBackupCodePassword) return;
		setBackupCodeAuthAction(null);
		setBackupCodePassword("");
		setShowBackupCodePassword(false);
	}

	function handleToggleBackupCodesVisibility() {
		if (showBackupCodes) {
			setShowBackupCodes(false);
			return;
		}
		if (revealedBackupCodes !== null) {
			setShowBackupCodes(true);
			return;
		}
		openBackupCodePasswordDialog("view");
	}

	function handleRequestCopyBackupCodes() {
		if (backupCodesCount === 0) return;
		if (revealedBackupCodes !== null) {
			void copyBackupCodesToClipboard(revealedBackupCodes);
			return;
		}
		openBackupCodePasswordDialog("copy");
	}

	async function handleVerifyBackupCodePassword(event: React.FormEvent) {
		event.preventDefault();
		if (!backupCodeAuthAction) return;
		if (!backupCodePassword.trim()) {
			toast.error(t("validation.currentPasswordRequired"));
			return;
		}

		setVerifyingBackupCodePassword(true);
		const action = backupCodeAuthAction;

		try {
			const result = await revealOwnBackupCodesFn({
				data: { currentPassword: backupCodePassword },
			});
			if (!result.ok) {
				toast.error(
					result.code === "INVALID_PASSWORD"
						? t("errors.invalidPassword")
						: t("errors.generic"),
				);
				return;
			}

			setRevealedBackupCodes(result.backupCodes);
			setBackupCodeAuthAction(null);
			setBackupCodePassword("");
			setShowBackupCodePassword(false);
			if (action === "view") {
				setShowBackupCodes(true);
				toast.success(t("security.backupCodesRevealed"));
			} else {
				await copyBackupCodesToClipboard(result.backupCodes);
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			toast.error(
				message.includes("INVALID_PASSWORD")
					? t("errors.invalidPassword")
					: t("errors.generic"),
			);
		} finally {
			setVerifyingBackupCodePassword(false);
		}
	}

	async function handleRegenerateBackupCodes() {
		setRegeneratingCodes(true);
		try {
			const result = await regenerateOwnBackupCodesFn();
			setRevealedBackupCodes(result.backupCodes);
			queryClient.setQueryData(
				["settings", "two-factor-status"],
				(
					prev:
						| {
								enabled: boolean;
								enabledAt: string | null;
								backupCodesCount: number;
						  }
						| undefined,
				) => ({
					enabled: prev?.enabled ?? true,
					enabledAt: prev?.enabledAt ?? null,
					backupCodesCount: result.backupCodes.length,
				}),
			);
			setShowBackupCodes(true);
			toast.success(t("security.backupCodesRegenerated"));
			await queryClient.invalidateQueries({
				queryKey: ["settings", "two-factor-status"],
			});
		} catch {
			toast.error(t("errors.generic"));
		} finally {
			setRegeneratingCodes(false);
		}
	}

	const hasOtherSessions = sessions.some((s) => !s.isCurrent);

	return (
		<>
			<SectionedSettingsLayout
				title={t("security.title")}
				defaultOpenId="password"
				sections={[
					{
						id: "password",
						label: t("security.passwordHeading"),
						content: (
							<div className="space-y-4">
								{mustChangePassword ? (
									<div
										role="alert"
										className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
									>
										{t("security.mustChangePasswordBanner")}
									</div>
								) : null}

								{passwordError ? (
									<p role="alert" className="text-sm text-destructive">
										{passwordError}
									</p>
								) : null}

								<div className="grid grid-cols-1 items-center gap-8 xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
									<Form {...form}>
										<form
											onSubmit={form.handleSubmit(onSubmitPassword)}
											className="space-y-4"
											noValidate
										>
											<FormField
												control={form.control}
												name="currentPassword"
												render={({ field }) => (
													<FormItem>
														<FormLabel>
															{t("security.currentPassword")}
														</FormLabel>
														<FormControl>
															<div className="relative">
																<Input
																	type={showCurrent ? "text" : "password"}
																	autoComplete="current-password"
																	className="pr-10"
																	disabled={form.formState.isSubmitting}
																	{...field}
																/>
																<Button
																	type="button"
																	variant="ghost"
																	size="icon"
																	className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
																	onClick={() =>
																		setShowCurrent((prev) => !prev)
																	}
																	aria-label={
																		showCurrent
																			? tAuth("login.hidePassword")
																			: tAuth("login.showPassword")
																	}
																>
																	{showCurrent ? (
																		<EyeOff
																			className="size-4"
																			aria-hidden="true"
																		/>
																	) : (
																		<Eye
																			className="size-4"
																			aria-hidden="true"
																		/>
																	)}
																</Button>
															</div>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>

											<FormField
												control={form.control}
												name="newPassword"
												render={({ field }) => (
													<FormItem>
														<FormLabel>{t("security.newPassword")}</FormLabel>
														<FormControl>
															<div className="relative">
																<Input
																	type={showNew ? "text" : "password"}
																	autoComplete="new-password"
																	className="pr-10"
																	disabled={form.formState.isSubmitting}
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
																			? tAuth("login.hidePassword")
																			: tAuth("login.showPassword")
																	}
																>
																	{showNew ? (
																		<EyeOff
																			className="size-4"
																			aria-hidden="true"
																		/>
																	) : (
																		<Eye
																			className="size-4"
																			aria-hidden="true"
																		/>
																	)}
																</Button>
															</div>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>

											<FormField
												control={form.control}
												name="confirmPassword"
												render={({ field }) => (
													<FormItem>
														<FormLabel>
															{t("security.confirmPassword")}
														</FormLabel>
														<FormControl>
															<div className="relative">
																<Input
																	type={showConfirm ? "text" : "password"}
																	autoComplete="new-password"
																	className="pr-10"
																	disabled={form.formState.isSubmitting}
																	{...field}
																/>
																<Button
																	type="button"
																	variant="ghost"
																	size="icon"
																	className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
																	onClick={() =>
																		setShowConfirm((prev) => !prev)
																	}
																	aria-label={
																		showConfirm
																			? tAuth("login.hidePassword")
																			: tAuth("login.showPassword")
																	}
																>
																	{showConfirm ? (
																		<EyeOff
																			className="size-4"
																			aria-hidden="true"
																		/>
																	) : (
																		<Eye
																			className="size-4"
																			aria-hidden="true"
																		/>
																	)}
																</Button>
															</div>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>

											<div className="flex justify-end">
												<Button type="submit" disabled={!canSubmitPassword}>
													{form.formState.isSubmitting ? (
														<Loader2
															className="size-4 animate-spin"
															aria-hidden="true"
														/>
													) : null}
													{t("security.updatePassword")}
												</Button>
											</div>
										</form>
									</Form>

									{/* Live password criteria checklist */}
									<div className="flex xl:justify-center">
										<div className="space-y-3">
											<div className="text-sm font-medium text-foreground">
												{t("security.criteriaHeading")}
											</div>
											<ul className="space-y-2 text-sm">
												{passwordCriteria.map((criterion) => (
													<li
														key={criterion.id}
														className={`flex items-center gap-2 ${
															criterion.met
																? "text-foreground"
																: criterion.touched
																	? "text-destructive"
																	: "text-muted-foreground"
														}`}
													>
														{criterion.met ? (
															<Check
																className="size-4 shrink-0 text-emerald-500"
																aria-hidden="true"
															/>
														) : criterion.touched ? (
															<X
																className="size-4 shrink-0 text-destructive"
																aria-hidden="true"
															/>
														) : (
															<Circle
																className="size-3.5 shrink-0 text-muted-foreground"
																aria-hidden="true"
															/>
														)}
														<span>{criterion.label}</span>
													</li>
												))}
											</ul>
										</div>
									</div>
								</div>
							</div>
						),
					},
					{
						id: "two-factor",
						label: t("security.twoFactorHeading"),
						content: (
							<div className="space-y-5">
								<div className="flex flex-wrap items-center justify-between gap-4 text-sm">
									<div className="space-y-1.5">
										<div className="flex items-center gap-2 font-medium text-foreground">
											{isTwoFactorEnabled ? (
												<>
													<CircleCheck
														className="size-4 shrink-0 text-emerald-500"
														aria-hidden="true"
													/>
													<span>{t("security.statusEnabled")}</span>
												</>
											) : (
												<>
													<CircleX
														className="size-4 shrink-0 text-destructive"
														aria-hidden="true"
													/>
													<span>{t("security.statusDisabled")}</span>
												</>
											)}
										</div>
										{twoFactorDurationLabel ? (
											<p className="text-muted-foreground">
												{twoFactorDurationLabel}
											</p>
										) : null}
									</div>

									<div>
										{isTwoFactorEnabled ? (
											canDisableTwoFactor ? (
												<Button
													type="button"
													variant="destructive"
													size="sm"
													onClick={() => {
														setDisable2faError(null);
														setDisable2faStep("warning");
													}}
												>
													{t("security.disable2fa")}
												</Button>
											) : null
										) : (
											<Button
												type="button"
												size="sm"
												onClick={() => setEnable2faDialogOpen(true)}
												className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
											>
												{t("security.enable2fa")}
											</Button>
										)}
									</div>
								</div>

								{isTwoFactorEnabled ? (
									<div className="space-y-3 border-t border-border pt-4">
										<div className="flex flex-wrap items-center justify-between gap-3">
											<div className="space-y-0.5 text-sm">
												<h4 className="font-medium text-foreground">
													{t("security.backupCodesHeading")}
												</h4>
												<p className="text-muted-foreground">
													{backupCodesCount > 0
														? t("security.backupCodesRemaining", {
																count: backupCodesCount,
															})
														: t("security.noBackupCodes")}
												</p>
											</div>

											{backupCodesCount > 0 ? (
												<div className="flex flex-wrap items-center gap-2">
													<Button
														type="button"
														variant="outline"
														size="icon"
														className="size-8"
														onClick={handleToggleBackupCodesVisibility}
														aria-pressed={showBackupCodes}
														aria-label={t(
															"security.toggleBackupCodesVisibility",
														)}
													>
														{showBackupCodes ? (
															<EyeOff className="size-4" aria-hidden="true" />
														) : (
															<Eye className="size-4" aria-hidden="true" />
														)}
													</Button>
													<Button
														type="button"
														variant="outline"
														size="sm"
														onClick={handleRequestCopyBackupCodes}
													>
														{copiedBackupCodes ? (
															<Check className="size-4" aria-hidden="true" />
														) : (
															<Copy className="size-4" aria-hidden="true" />
														)}
														{copiedBackupCodes
															? tCommon("actions.copied")
															: t("security.copyBackupCodes")}
													</Button>
												</div>
											) : null}
										</div>

										{backupCodesCount > 0 ? (
											<ul className="mx-auto grid w-full max-w-md grid-cols-2 gap-2 font-mono text-sm">
												{showBackupCodes && revealedBackupCodes
													? revealedBackupCodes.map((code) => (
															<li
																key={code}
																className="rounded-md bg-muted px-3 py-2 text-center select-all"
															>
																{code}
															</li>
														))
													: maskedBackupSlots.map((slotId) => (
															<li
																key={slotId}
																className="rounded-md bg-muted px-3 py-2 text-center select-none"
															>
																•••••-•••••
															</li>
														))}
											</ul>
										) : (
											<div>
												<Button
													type="button"
													variant="outline"
													size="sm"
													disabled={regeneratingCodes}
													onClick={handleRegenerateBackupCodes}
												>
													{regeneratingCodes ? (
														<Loader2
															className="size-4 animate-spin"
															aria-hidden="true"
														/>
													) : (
														<RefreshCw className="size-4" aria-hidden="true" />
													)}
													{t("security.generateNewCodes")}
												</Button>
											</div>
										)}
									</div>
								) : null}
							</div>
						),
					},
					{
						id: "sessions",
						label: t("security.sessionsHeading"),
						content: (
							<div className="space-y-4">
								{hasOtherSessions ? (
									<div className="flex justify-end">
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={handleRevokeOthers}
											disabled={revokingOthers}
										>
											{revokingOthers ? (
												<Loader2
													className="size-4 animate-spin"
													aria-hidden="true"
												/>
											) : null}
											{t("security.revokeOthers")}
										</Button>
									</div>
								) : null}

								{sessionsLoading ? (
									<div className="flex items-center justify-center py-8 text-muted-foreground">
										<Loader2
											className="size-4 animate-spin"
											aria-hidden="true"
										/>
									</div>
								) : sessions.length === 0 ? (
									<div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-sm text-muted-foreground">
										<History className="size-5" aria-hidden="true" />
										<p>{t("security.noSessions")}</p>
									</div>
								) : (
									<div className="overflow-x-auto">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead>{t("security.deviceColumn")}</TableHead>
													<TableHead>IP</TableHead>
													<TableHead className="text-right">
														{t("users.columns.actions")}
													</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{sessions.map((item) => (
													<TableRow key={item.id}>
														<TableCell className="text-sm font-medium">
															<span>
																{parseOsFromUserAgent(
																	item.userAgent,
																	t("security.unknownDevice"),
																)}
															</span>
															{item.isCurrent ? (
																<span className="ml-2 text-xs font-normal text-muted-foreground">
																	({t("security.currentSession")})
																</span>
															) : null}
														</TableCell>
														<TableCell className="text-sm text-muted-foreground">
															{item.ipAddress || "—"}
														</TableCell>
														<TableCell className="text-right">
															<Button
																type="button"
																variant="ghost"
																size="sm"
																className="text-destructive hover:bg-destructive/10 hover:text-destructive"
																onClick={() => {
																	setLogoutSessionError(null);
																	setLogoutTarget({
																		id: item.id,
																		isCurrent: item.isCurrent,
																	});
																	setLogoutStep("warning");
																}}
															>
																{t("security.logoutSession")}
															</Button>
														</TableCell>
													</TableRow>
												))}
											</TableBody>
										</Table>
									</div>
								)}
							</div>
						),
					},
					{
						id: "past-activity",
						label: t("security.pastActivityHeading"),
						content: (
							<div>
								{pastActivityLoading ? (
									<div className="flex items-center justify-center py-8 text-muted-foreground">
										<Loader2
											className="size-4 animate-spin"
											aria-hidden="true"
										/>
									</div>
								) : pastActivity.length === 0 ? (
									<div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-sm text-muted-foreground">
										<History className="size-5" aria-hidden="true" />
										<p>{t("security.noPastActivity")}</p>
									</div>
								) : (
									<div className="overflow-x-auto">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead>{t("security.deviceColumn")}</TableHead>
													<TableHead>IP</TableHead>
													<TableHead>{t("security.loggedInAt")}</TableHead>
													<TableHead>{t("security.loggedOutAt")}</TableHead>
													<TableHead className="text-right">
														{t("security.duration")}
													</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{pastActivity.map((item) => (
													<TableRow key={item.id}>
														<TableCell className="text-sm font-medium">
															{parseOsFromUserAgent(
																item.userAgent,
																t("security.unknownDevice"),
															)}
														</TableCell>
														<TableCell className="text-sm text-muted-foreground">
															{item.ipAddress || "—"}
														</TableCell>
														<TableCell className="text-sm text-muted-foreground">
															{dateTimeFormatter.format(
																new Date(item.loggedInAt),
															)}
														</TableCell>
														<TableCell className="text-sm text-muted-foreground">
															{item.loggedOutAt
																? dateTimeFormatter.format(
																		new Date(item.loggedOutAt),
																	)
																: "—"}
														</TableCell>
														<TableCell className="text-right text-sm text-muted-foreground">
															{item.loggedOutAt
																? formatElapsedDuration(
																		item.loggedInAt,
																		item.loggedOutAt,
																	)
																: "—"}
														</TableCell>
													</TableRow>
												))}
											</TableBody>
										</Table>
									</div>
								)}
							</div>
						),
					},
				]}
			/>

			<ConfirmActionDialog
				open={disable2faStep === "warning"}
				onOpenChange={(open) => {
					if (!open) setDisable2faStep("closed");
				}}
				title={t("security.disable2faWarningTitle")}
				description={t("security.disable2faWarning")}
				note={t("profile.cannotBeUndone")}
				confirmLabel={t("security.disable2faWarningYes")}
				cancelLabel={t("security.disable2faWarningNo")}
				confirmVariant="destructive"
				onConfirm={() => {
					setDisable2faError(null);
					setDisable2faStep("confirm");
				}}
			/>

			<ConfirmActionDialog
				open={logoutStep === "warning"}
				onOpenChange={(open) => {
					if (!open && !loggingOutSession) {
						setLogoutStep("closed");
						setLogoutTarget(null);
					}
				}}
				title={t("security.logoutWarningTitle")}
				description={
					logoutTarget?.isCurrent
						? t("security.logoutWarningCurrent")
						: t("security.logoutWarningOther")
				}
				note={t("profile.cannotBeUndone")}
				confirmLabel={t("security.logoutYesContinue")}
				cancelLabel={t("security.logoutNoCancel")}
				confirmVariant="destructive"
				onConfirm={() => {
					setLogoutSessionError(null);
					setLogoutStep("confirm");
				}}
			/>

			<ConfirmActionDialog
				open={logoutStep === "confirm"}
				onOpenChange={(open) => {
					if (!open && !loggingOutSession) {
						setLogoutStep("closed");
						setLogoutTarget(null);
					}
				}}
				title={t("security.logoutConfirmTitle")}
				description={
					logoutTarget?.isCurrent
						? t("security.logoutConfirmCurrent")
						: t("security.logoutConfirmOther")
				}
				confirmLabel={t("security.logoutSession")}
				cancelLabel={t("security.logoutCancel")}
				confirmVariant="destructive"
				loading={loggingOutSession}
				errorMessage={logoutSessionError}
				onConfirm={handleConfirmLogoutSession}
			/>

			<ConfirmActionDialog
				open={disable2faStep === "confirm"}
				onOpenChange={(open) => {
					if (!open) setDisable2faStep("closed");
				}}
				title={t("security.disable2faTitle")}
				description={t("security.disable2faConfirmDescription")}
				confirmLabel={t("security.disable2faAction")}
				cancelLabel={t("security.disable2faCancel")}
				confirmVariant="destructive"
				expectedText="disable"
				inputLabel={t("security.disable2faPrompt")}
				loading={disabling2fa}
				errorMessage={disable2faError}
				onConfirm={handleDisableTwoFactor}
			/>

			<Dialog
				open={backupCodeAuthAction !== null}
				onOpenChange={(open) => {
					if (!open) closeBackupCodePasswordDialog();
				}}
			>
				<DialogContent showCloseButton={!verifyingBackupCodePassword}>
					<DialogHeader>
						<DialogTitle>
							{t("security.backupCodesPasswordDialog.title")}
						</DialogTitle>
						<DialogDescription>
							{backupCodeAuthAction === "copy"
								? t("security.backupCodesPasswordDialog.copyDescription")
								: t("security.backupCodesPasswordDialog.viewDescription")}
						</DialogDescription>
					</DialogHeader>

					<form
						onSubmit={handleVerifyBackupCodePassword}
						className="space-y-4"
						noValidate
					>
						<div className="space-y-2">
							<Label htmlFor={backupCodePasswordInputId}>
								{t("security.currentPassword")}
							</Label>
							<div className="relative">
								<Input
									id={backupCodePasswordInputId}
									type={showBackupCodePassword ? "text" : "password"}
									value={backupCodePassword}
									onChange={(event) => {
										setBackupCodePassword(event.target.value);
									}}
									autoComplete="current-password"
									className="pr-10"
									disabled={verifyingBackupCodePassword}
								/>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
									onClick={() => setShowBackupCodePassword((prev) => !prev)}
									aria-label={
										showBackupCodePassword
											? tAuth("login.hidePassword")
											: tAuth("login.showPassword")
									}
								>
									{showBackupCodePassword ? (
										<EyeOff className="size-4" aria-hidden="true" />
									) : (
										<Eye className="size-4" aria-hidden="true" />
									)}
								</Button>
							</div>
						</div>

						<DialogFooter className="gap-2 sm:justify-end">
							<Button
								type="submit"
								disabled={
									verifyingBackupCodePassword || backupCodePassword.length === 0
								}
							>
								{verifyingBackupCodePassword ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("security.backupCodesPasswordDialog.confirm")}
							</Button>
							<Button
								type="button"
								variant="outline"
								disabled={verifyingBackupCodePassword}
								onClick={closeBackupCodePasswordDialog}
							>
								{t("security.backupCodesPasswordDialog.cancel")}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<EnableTwoFactorDialog
				open={enable2faDialogOpen}
				onOpenChange={setEnable2faDialogOpen}
				onCompleted={() => {
					setRevealedBackupCodes(null);
					setShowBackupCodes(false);
					void queryClient.invalidateQueries({
						queryKey: ["settings", "two-factor-status"],
					});
					void router.invalidate();
				}}
			/>
		</>
	);
}
