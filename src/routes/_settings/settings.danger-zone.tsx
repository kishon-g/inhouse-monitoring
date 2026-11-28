import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { AccessDenied } from "#/components/shared/access-denied";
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
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { usePermissions } from "#/features/permissions/context";
import { SectionedSettingsLayout } from "#/features/settings/components/sectioned-settings-layout";
import {
	deactivateOwnAccountFn,
	deleteOwnAccountFn,
	verifyOwnPasswordFn,
} from "#/features/settings/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_settings/settings/danger-zone")({
	beforeLoad: ({ context }) => {
		const canAnyDangerZone =
			context.permissions["settings.danger_zone.deactivate"] ||
			context.permissions["settings.danger_zone.delete"];
		if (context.user.role === "SUPER_ADMIN" || !canAnyDangerZone) {
			throw redirect({ to: "/settings/profile" });
		}
	},
	component: DangerZoneSettingsPage,
});

type DangerActionType = "deactivate" | "permanentDelete";
type DialogStep = "password" | "warning" | "confirm" | null;

function DangerZoneSettingsPage() {
	const { user } = Route.useRouteContext();
	const { can } = usePermissions();
	const canDeactivate = can("settings.danger_zone.deactivate");
	const canDelete = can("settings.danger_zone.delete");
	const navigate = useNavigate();
	const t = useTranslations("settings");
	const tAuth = useTranslations("auth");
	const passwordInputId = useId();

	const [pendingType, setPendingType] = useState<DangerActionType | null>(null);
	const [dialogStep, setDialogStep] = useState<DialogStep>(null);
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [verifyingPassword, setVerifyingPassword] = useState(false);
	const [passwordError, setPasswordError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [dialogError, setDialogError] = useState<string | null>(null);

	function openPasswordDialog(type: DangerActionType) {
		setPendingType(type);
		setPassword("");
		setShowPassword(false);
		setPasswordError(null);
		setDialogError(null);
		setDialogStep("password");
	}

	function closeAllDialogs() {
		if (verifyingPassword || submitting) return;
		setDialogStep(null);
		setPendingType(null);
		setPassword("");
		setShowPassword(false);
		setPasswordError(null);
		setDialogError(null);
	}

	async function handleVerifyPassword(event: React.FormEvent) {
		event.preventDefault();
		if (!pendingType) return;
		if (!password.trim()) {
			setPasswordError(t("validation.currentPasswordRequired"));
			return;
		}

		setVerifyingPassword(true);
		setPasswordError(null);

		try {
			await verifyOwnPasswordFn({ data: { currentPassword: password } });
			setDialogStep("warning");
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("LAST_SUPER_ADMIN")) {
				setPasswordError(
					pendingType === "deactivate"
						? t("errors.lastSuperAdminDeactivate")
						: t("errors.lastSuperAdmin"),
				);
			} else if (message.includes("INVALID_PASSWORD")) {
				setPasswordError(t("errors.invalidPassword"));
			} else {
				setPasswordError(t("errors.generic"));
			}
		} finally {
			setVerifyingPassword(false);
		}
	}

	async function handleExecuteAction() {
		if (!pendingType) return;
		setSubmitting(true);
		setDialogError(null);

		try {
			const payload = {
				confirmEmail: user.email,
				currentPassword: password,
			};
			if (pendingType === "deactivate") {
				await deactivateOwnAccountFn({ data: payload });
				toast.success(t("dangerZone.deactivate.toast"));
			} else {
				await deleteOwnAccountFn({ data: payload });
				toast.success(t("dangerZone.permanentDelete.toast"));
			}
			setDialogStep(null);
			setPendingType(null);
			setPassword("");
			await navigate({ to: "/login" });
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("LAST_SUPER_ADMIN")) {
				setDialogError(
					pendingType === "deactivate"
						? t("errors.lastSuperAdminDeactivate")
						: t("errors.lastSuperAdmin"),
				);
			} else if (message.includes("INVALID_PASSWORD")) {
				setDialogError(t("errors.invalidPassword"));
			} else {
				setDialogError(t("errors.generic"));
			}
		} finally {
			setSubmitting(false);
		}
	}

	const deactivateSection = (
		<div className="max-w-lg space-y-5">
			<div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground">
				<AlertTriangle
					className="mt-0.5 size-4 shrink-0 text-destructive"
					aria-hidden="true"
				/>
				<p>{t("dangerZone.deactivate.warning")}</p>
			</div>

			<div className="flex justify-end">
				<Button
					type="button"
					variant="destructive"
					onClick={() => openPasswordDialog("deactivate")}
				>
					{t("dangerZone.deactivate.button")}
				</Button>
			</div>
		</div>
	);

	const permanentDeleteSection = (
		<div className="max-w-lg space-y-5">
			<div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground">
				<AlertTriangle
					className="mt-0.5 size-4 shrink-0 text-destructive"
					aria-hidden="true"
				/>
				<p>{t("dangerZone.permanentDelete.warning")}</p>
			</div>

			<div className="flex justify-end">
				<Button
					type="button"
					variant="destructive"
					onClick={() => openPasswordDialog("permanentDelete")}
				>
					{t("dangerZone.permanentDelete.button")}
				</Button>
			</div>
		</div>
	);

	const dangerSections = [
		...(canDeactivate
			? [
					{
						id: "deactivate",
						label: t("dangerZone.deactivate.heading"),
						content: deactivateSection,
					},
				]
			: []),
		...(canDelete
			? [
					{
						id: "permanent-delete",
						label: t("dangerZone.permanentDelete.heading"),
						content: permanentDeleteSection,
					},
				]
			: []),
	];

	if (dangerSections.length === 0) {
		return <AccessDenied backTo="/settings/profile" />;
	}

	return (
		<>
			<SectionedSettingsLayout
				title={t("dangerZone.title")}
				defaultOpenId={dangerSections[0]?.id}
				sections={dangerSections}
			/>

			<Dialog
				open={dialogStep === "password" && Boolean(pendingType)}
				onOpenChange={(open) => {
					if (!open) closeAllDialogs();
				}}
			>
				<DialogContent showCloseButton={!verifyingPassword}>
					<DialogHeader>
						<DialogTitle>{t("dangerZone.passwordDialog.title")}</DialogTitle>
						<DialogDescription>
							{t("dangerZone.passwordDialog.description")}
						</DialogDescription>
					</DialogHeader>

					<form
						onSubmit={handleVerifyPassword}
						className="space-y-4"
						noValidate
					>
						{passwordError ? (
							<p role="alert" className="text-sm text-destructive">
								{passwordError}
							</p>
						) : null}

						<div className="space-y-2">
							<Label htmlFor={passwordInputId}>
								{t("dangerZone.currentPassword")}
							</Label>
							<div className="relative">
								<Input
									id={passwordInputId}
									type={showPassword ? "text" : "password"}
									value={password}
									onChange={(event) => {
										setPassword(event.target.value);
										if (passwordError) setPasswordError(null);
									}}
									autoComplete="current-password"
									className="pr-10"
									disabled={verifyingPassword}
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
								disabled={verifyingPassword || password.length === 0}
							>
								{verifyingPassword ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("dangerZone.passwordDialog.confirm")}
							</Button>
							<Button
								type="button"
								variant="outline"
								disabled={verifyingPassword}
								onClick={closeAllDialogs}
							>
								{t("dangerZone.cancel")}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<ConfirmActionDialog
				open={dialogStep === "warning" && Boolean(pendingType)}
				onOpenChange={(open) => {
					if (!open) closeAllDialogs();
				}}
				title={pendingType ? t(`dangerZone.${pendingType}.warningTitle`) : ""}
				description={
					pendingType ? t(`dangerZone.${pendingType}.warningDescription`) : ""
				}
				note={
					pendingType === "permanentDelete"
						? t("profile.cannotBeUndone")
						: undefined
				}
				confirmLabel={t("dangerZone.yesContinue")}
				cancelLabel={t("dangerZone.noCancel")}
				confirmVariant="destructive"
				onConfirm={() => {
					setDialogError(null);
					setDialogStep("confirm");
				}}
			/>

			<ConfirmActionDialog
				open={dialogStep === "confirm" && Boolean(pendingType)}
				onOpenChange={(open) => {
					if (!open) closeAllDialogs();
				}}
				title={pendingType ? t(`dangerZone.${pendingType}.confirmTitle`) : ""}
				description={
					pendingType ? t(`dangerZone.${pendingType}.confirmDescription`) : ""
				}
				confirmLabel={pendingType ? t(`dangerZone.${pendingType}.action`) : ""}
				cancelLabel={t("dangerZone.cancel")}
				confirmVariant="destructive"
				loading={submitting}
				errorMessage={dialogError}
				expectedText={pendingType === "deactivate" ? "deactivate" : "delete"}
				inputLabel={pendingType ? t(`dangerZone.${pendingType}.prompt`) : ""}
				inputPlaceholder={
					pendingType === "deactivate" ? "deactivate" : "delete"
				}
				onConfirm={handleExecuteAction}
			/>
		</>
	);
}
