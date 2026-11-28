import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Loader2, MoreHorizontal, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AccessDenied } from "#/components/shared/access-denied";
import { ConfirmActionDialog } from "#/components/shared/confirm-action-dialog";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { usePermissions } from "#/features/permissions/context";
import { AddUserDialog } from "#/features/settings/components/add-user-dialog";
import {
	type EditableManagedUser,
	EditUserDialog,
} from "#/features/settings/components/edit-user-dialog";
import { SectionedSettingsLayout } from "#/features/settings/components/sectioned-settings-layout";
import {
	deleteManagedUserFn,
	getInactiveUserCredentialsFn,
	listManageableUsersFn,
	resetManagedUserTwoFactorFn,
	sendManagedUserPasswordResetLinkFn,
	updateManagedUserStatusFn,
} from "#/features/settings/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_settings/settings/users/")({
	beforeLoad: ({ context }) => {
		if (
			context.user.role === "USER" ||
			!context.permissions["users.list.view"]
		) {
			throw redirect({ to: "/settings/profile" });
		}
	},
	component: UsersListSettingsPage,
});

type UserActionType =
	| "suspend"
	| "reactivate"
	| "reset2fa"
	| "resetPassword"
	| "delete";

interface PendingUserAction {
	type: UserActionType;
	target: {
		id: string;
		email: string;
	};
}

function UsersListSettingsPage() {
	const { user } = Route.useRouteContext();
	const navigate = useNavigate();
	const { can } = usePermissions();
	const canListUsers = can("users.list.view");
	const canCreateUsers = can("users.create");
	const canEditUsers = can("users.edit");
	const canCopyCredentials = can("users.credentials.copy");
	const canManageStatus = can("users.status.manage");
	const canResetTwoFactor = can("users.two_factor.reset");
	const canResetPassword = can("users.password.reset");
	const canDeleteUsers = can("users.delete");
	const canViewUserAuditLogs =
		user.role === "SUPER_ADMIN" && can("settings.audit_logs.view");
	const hasAnyRowAction =
		canEditUsers ||
		canCopyCredentials ||
		canManageStatus ||
		canResetTwoFactor ||
		canResetPassword ||
		canDeleteUsers ||
		canViewUserAuditLogs;
	const t = useTranslations("settings");
	const tCommon = useTranslations("common");
	const tDash = useTranslations("dashboard");
	const queryClient = useQueryClient();
	const [addUserOpen, setAddUserOpen] = useState(false);
	const [editingUser, setEditingUser] = useState<EditableManagedUser | null>(
		null,
	);
	const [pendingAction, setPendingAction] = useState<PendingUserAction | null>(
		null,
	);
	const [actionStep, setActionStep] = useState<"warning" | "confirm" | null>(
		null,
	);
	const [actionLoading, setActionLoading] = useState(false);
	const [actionError, setActionError] = useState<string | null>(null);

	const { data: users = [], isLoading } = useQuery({
		queryKey: ["settings", "users"],
		queryFn: () => listManageableUsersFn(),
		enabled: canListUsers,
	});

	if (!canListUsers) {
		return <AccessDenied backTo="/settings/profile" />;
	}

	async function handleCopyUser(row: { id: string; email: string }) {
		try {
			const creds = await getInactiveUserCredentialsFn({
				data: { targetUserId: row.id },
			});
			const loginUrl = `${window.location.origin}/login`;
			const textToCopy = [
				`${t("users.createdDialog.urlLabel")}: ${loginUrl}`,
				`${t("users.createdDialog.emailLabel")}: ${creds.email}`,
				`${t("users.createdDialog.passwordLabel")}: ${creds.temporaryPassword}`,
			].join("\n");
			await navigator.clipboard.writeText(textToCopy);
			toast.success(t("users.toasts.credentialsCopied"));
		} catch {
			toast.error(tCommon("actions.copyFailed"));
		}
	}
	function openActionDialog(
		type: UserActionType,
		target: { id: string; email: string },
	) {
		setPendingAction({ type, target });
		setActionError(null);
		setActionStep("warning");
	}

	function closeActionDialog() {
		if (actionLoading) return;
		setActionStep(null);
		setPendingAction(null);
		setActionError(null);
	}

	async function handleExecuteAction() {
		if (!pendingAction) return;
		setActionLoading(true);
		setActionError(null);

		try {
			if (pendingAction.type === "suspend") {
				await updateManagedUserStatusFn({
					data: { targetUserId: pendingAction.target.id, status: "SUSPENDED" },
				});
				toast.success(t("users.toasts.suspended"));
			} else if (pendingAction.type === "reactivate") {
				await updateManagedUserStatusFn({
					data: { targetUserId: pendingAction.target.id, status: "ACTIVE" },
				});
				toast.success(t("users.toasts.reactivated"));
			} else if (pendingAction.type === "reset2fa") {
				await resetManagedUserTwoFactorFn({
					data: { targetUserId: pendingAction.target.id },
				});
				toast.success(t("users.toasts.twoFactorReset"));
			} else if (pendingAction.type === "resetPassword") {
				await sendManagedUserPasswordResetLinkFn({
					data: { targetUserId: pendingAction.target.id },
				});
				toast.success(t("users.toasts.passwordResetLinkSent"));
			} else if (pendingAction.type === "delete") {
				await deleteManagedUserFn({
					data: { targetUserId: pendingAction.target.id },
				});
				toast.success(t("users.toasts.deleted"));
			}

			await queryClient.invalidateQueries({ queryKey: ["settings", "users"] });
			setActionStep(null);
			setPendingAction(null);
		} catch {
			setActionError(t("errors.generic"));
		} finally {
			setActionLoading(false);
		}
	}

	const visibleRoles: Array<"SUPER_ADMIN" | "ADMIN" | "USER"> =
		user.role === "SUPER_ADMIN" ? ["SUPER_ADMIN", "ADMIN", "USER"] : ["USER"];

	function renderRoleTable(roleFilter: "SUPER_ADMIN" | "ADMIN" | "USER") {
		const filteredUsers = users.filter((row) => row.role === roleFilter);

		if (isLoading) {
			return (
				<div className="flex items-center justify-center py-8 text-muted-foreground">
					<Loader2 className="size-4 animate-spin" aria-hidden="true" />
				</div>
			);
		}

		if (filteredUsers.length === 0) {
			return (
				<div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-sm text-muted-foreground">
					<Users className="size-5" aria-hidden="true" />
					<p>{t("users.empty")}</p>
				</div>
			);
		}

		return (
			<div className="overflow-x-auto">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>{t("users.columns.name")}</TableHead>
							<TableHead>{t("users.columns.email")}</TableHead>
							<TableHead>{t("users.columns.status")}</TableHead>
							<TableHead>{t("users.columns.twoFactor")}</TableHead>
							<TableHead className="text-right">
								{t("users.columns.actions")}
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{filteredUsers.map((row) => {
							const isCurrentUser = row.id === user.id;
							const isInactive =
								row.status === "ACTIVE" && row.mustChangePassword;
							const statusLabel =
								row.status === "SUSPENDED"
									? t("users.status.SUSPENDED")
									: isInactive
										? t("users.status.INACTIVE")
										: t("users.status.ACTIVE");
							return (
								<TableRow key={row.id}>
									<TableCell className="font-medium">{row.name}</TableCell>
									<TableCell className="text-muted-foreground">
										{row.email}
									</TableCell>
									<TableCell>{statusLabel}</TableCell>
									<TableCell>
										{row.twoFactorEnabled
											? t("security.statusEnabled")
											: t("security.statusDisabled")}
									</TableCell>
									<TableCell className="text-right">
										<DropdownMenu>
											<DropdownMenuTrigger asChild>
												<Button
													type="button"
													variant="ghost"
													size="icon"
													className="size-8"
													disabled={
														(!canViewUserAuditLogs && isCurrentUser) ||
														!hasAnyRowAction
													}
													aria-label={t("users.columns.actions")}
												>
													<MoreHorizontal
														className="size-4"
														aria-hidden="true"
													/>
												</Button>
											</DropdownMenuTrigger>
											<DropdownMenuContent align="end">
												{!isCurrentUser && canEditUsers ? (
													<DropdownMenuItem
														onSelect={() =>
															setEditingUser({
																id: row.id,
																firstName: row.firstName,
																lastName: row.lastName,
																name: row.name,
																email: row.email,
																role: row.role,
															})
														}
													>
														{t("users.actions.edit")}
													</DropdownMenuItem>
												) : null}
												{canViewUserAuditLogs ? (
													<DropdownMenuItem
														onSelect={() =>
															void navigate({
																to: "/settings/audit-logs",
																search: { actorId: row.id },
															})
														}
													>
														{t("users.actions.viewAuditLogs")}
													</DropdownMenuItem>
												) : null}
												{!isCurrentUser && canCopyCredentials ? (
													<DropdownMenuItem
														disabled={!isInactive}
														onSelect={() => handleCopyUser(row)}
													>
														{t("users.actions.copyUser")}
													</DropdownMenuItem>
												) : null}
												{!isCurrentUser && canManageStatus ? (
													<DropdownMenuItem
														onSelect={() =>
															openActionDialog(
																row.status === "ACTIVE"
																	? "suspend"
																	: "reactivate",
																{ id: row.id, email: row.email },
															)
														}
													>
														{row.status === "ACTIVE"
															? t("users.actions.suspend")
															: t("users.actions.reactivate")}
													</DropdownMenuItem>
												) : null}
												{!isCurrentUser && canResetTwoFactor ? (
													<DropdownMenuItem
														onSelect={() =>
															openActionDialog("reset2fa", {
																id: row.id,
																email: row.email,
															})
														}
													>
														{t("users.actions.reset2fa")}
													</DropdownMenuItem>
												) : null}
												{!isCurrentUser && canResetPassword ? (
													<DropdownMenuItem
														disabled={row.status === "SUSPENDED"}
														onSelect={() =>
															openActionDialog("resetPassword", {
																id: row.id,
																email: row.email,
															})
														}
													>
														{t("users.actions.resetPassword")}
													</DropdownMenuItem>
												) : null}
												{!isCurrentUser && canDeleteUsers ? (
													<DropdownMenuItem
														onSelect={() =>
															openActionDialog("delete", {
																id: row.id,
																email: row.email,
															})
														}
														className="text-destructive focus:text-destructive"
													>
														{t("users.actions.delete")}
													</DropdownMenuItem>
												) : null}
											</DropdownMenuContent>
										</DropdownMenu>
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</div>
		);
	}

	const sections = visibleRoles.map((roleKey) => ({
		id: `role-${roleKey.toLowerCase()}`,
		label:
			roleKey === "SUPER_ADMIN"
				? tDash("roles.SUPER_ADMIN")
				: roleKey === "ADMIN"
					? tDash("roles.ADMIN")
					: tDash("roles.USER"),
		content: renderRoleTable(roleKey),
	}));

	const actionVariant: "default" | "destructive" =
		pendingAction?.type === "reactivate" ||
		pendingAction?.type === "resetPassword"
			? "default"
			: "destructive";
	const actionEmail = pendingAction?.target.email ?? "";

	return (
		<>
			<SectionedSettingsLayout
				title={t("users.title")}
				defaultOpenId={sections[0]?.id}
				headerAction={
					canCreateUsers ? (
						<Button
							type="button"
							size="sm"
							onClick={() => setAddUserOpen(true)}
						>
							<UserPlus className="size-4" aria-hidden="true" />
							{t("users.addButton")}
						</Button>
					) : undefined
				}
				sections={sections}
			/>

			<AddUserDialog
				open={addUserOpen}
				onOpenChange={setAddUserOpen}
				actorRole={user.role}
			/>

			<EditUserDialog
				user={editingUser}
				onOpenChange={(open) => {
					if (!open) setEditingUser(null);
				}}
				actorRole={user.role}
			/>

			<ConfirmActionDialog
				open={actionStep === "warning" && Boolean(pendingAction)}
				onOpenChange={(open) => {
					if (!open) closeActionDialog();
				}}
				title={
					pendingAction
						? t(`users.confirm.${pendingAction.type}.warningTitle`)
						: ""
				}
				description={
					pendingAction
						? t(`users.confirm.${pendingAction.type}.warningDescription`, {
								email: actionEmail,
							})
						: ""
				}
				note={
					pendingAction?.type === "delete"
						? t("profile.cannotBeUndone")
						: undefined
				}
				confirmLabel={t("users.confirm.yesContinue")}
				cancelLabel={t("users.confirm.noCancel")}
				confirmVariant={actionVariant}
				onConfirm={() => {
					setActionError(null);
					setActionStep("confirm");
				}}
			/>

			<ConfirmActionDialog
				open={actionStep === "confirm" && Boolean(pendingAction)}
				onOpenChange={(open) => {
					if (!open) closeActionDialog();
				}}
				title={
					pendingAction
						? t(`users.confirm.${pendingAction.type}.confirmTitle`)
						: ""
				}
				description={
					pendingAction
						? t(`users.confirm.${pendingAction.type}.confirmDescription`, {
								email: actionEmail,
							})
						: ""
				}
				confirmLabel={
					pendingAction ? t(`users.confirm.${pendingAction.type}.action`) : ""
				}
				cancelLabel={t("users.confirm.cancel")}
				confirmVariant={actionVariant}
				loading={actionLoading}
				errorMessage={actionError}
				expectedText={pendingAction?.type === "delete" ? "delete" : undefined}
				inputLabel={
					pendingAction?.type === "delete"
						? t("users.confirm.delete.prompt")
						: undefined
				}
				inputPlaceholder={
					pendingAction?.type === "delete" ? "delete" : undefined
				}
				onConfirm={handleExecuteAction}
			/>
		</>
	);
}
