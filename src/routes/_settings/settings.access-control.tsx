import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { RotateCcw, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmActionDialog } from "#/components/shared/confirm-action-dialog";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Skeleton } from "#/components/ui/skeleton";
import type { UserRole } from "#/db/schema";
import { RbacMatrixTable } from "#/features/permissions/components/rbac-matrix-table";
import {
	MY_PERMISSIONS_QUERY_KEY,
	RBAC_MATRIX_QUERY_KEY,
} from "#/features/permissions/context";
import {
	type FeatureKey,
	PERMISSION_GROUPS,
	type PermissionGroupId,
	RBAC_ROLES,
} from "#/features/permissions/registry";
import type {
	RbacMatrixResponse,
	RbacMatrixRow,
} from "#/features/permissions/schemas";
import {
	getRbacMatrixFn,
	resetRbacPermissionsFn,
	updateRoleGroupPermissionsFn,
	updateRolePermissionFn,
} from "#/features/permissions/server";
import {
	SectionedSettingsLayout,
	type SettingsContentSection,
} from "#/features/settings/components/sectioned-settings-layout";
import { type TranslationKey, useTranslations } from "#/i18n";

export const Route = createFileRoute("/_settings/settings/access-control")({
	beforeLoad: ({ context }) => {
		if (context.user.role !== "SUPER_ADMIN") {
			throw redirect({ to: "/settings/profile" });
		}
	},
	component: AccessControlSettingsPage,
});

const GROUP_LABEL_KEYS: Record<
	PermissionGroupId,
	TranslationKey<"settings">
> = {
	dashboard: "accessControl.groups.dashboard",
	organizations: "accessControl.groups.organizations",
	employees: "accessControl.groups.employees",
	projects: "accessControl.groups.projects",
	timesheets: "accessControl.groups.timesheets",
	users: "accessControl.groups.users",
	account: "accessControl.groups.account",
	accessControl: "accessControl.groups.accessControl",
	audit: "accessControl.groups.audit",
	trash: "accessControl.groups.trash",
};

const ROLE_LABEL_KEYS: Record<UserRole, TranslationKey<"settings">> = {
	SUPER_ADMIN: "accessControl.columns.superAdmin",
	ADMIN: "accessControl.columns.admin",
	USER: "accessControl.columns.user",
};

type PendingToggleAction =
	| {
			kind: "feature";
			role: UserRole;
			featureKey: FeatureKey;
			enabled: boolean;
	  }
	| {
			kind: "group";
			role: UserRole;
			groupId: PermissionGroupId;
			enabled: boolean;
	  };

function recomputeMatrixDependencies(
	rows: readonly RbacMatrixRow[],
): RbacMatrixRow[] {
	const byKey = new Map(rows.map((r) => [r.featureKey, r]));

	function isEffectivelyEnabled(
		role: UserRole,
		key: FeatureKey,
		visited = new Set<string>(),
	): boolean {
		if (visited.has(key)) return false;
		visited.add(key);
		const row = byKey.get(key);
		if (!row) return false;
		const cell = row.roles[role];
		if (!cell.enabled) return false;
		if (!row.parentKey) return true;
		return isEffectivelyEnabled(role, row.parentKey, visited);
	}

	return rows.map((row) => {
		const nextRoles = { ...row.roles };
		for (const role of RBAC_ROLES) {
			const effective = isEffectivelyEnabled(role, row.featureKey);
			const parentDisabled = row.parentKey
				? !isEffectivelyEnabled(role, row.parentKey)
				: false;
			nextRoles[role] = {
				...row.roles[role],
				effective,
				parentDisabled,
			};
		}
		return {
			...row,
			roles: nextRoles,
		};
	});
}

function AccessControlSettingsPage() {
	const t = useTranslations("settings");
	const queryClient = useQueryClient();
	const [search, setSearch] = useState("");
	const [activeSectionId, setActiveSectionId] = useState<string>(
		`rbac-${PERMISSION_GROUPS[0]}`,
	);
	const [pendingCells, setPendingCells] = useState<Set<string>>(
		() => new Set(),
	);
	const [pendingGroups, setPendingGroups] = useState<Set<string>>(
		() => new Set(),
	);
	const [pendingToggle, setPendingToggle] =
		useState<PendingToggleAction | null>(null);
	const [toggleStep, setToggleStep] = useState<"warning" | "confirm" | null>(
		null,
	);
	const [toggling, setToggling] = useState(false);
	const [toggleError, setToggleError] = useState<string | null>(null);
	const [resetStep, setResetStep] = useState<"warning" | "confirm" | null>(
		null,
	);
	const [resetting, setResetting] = useState(false);
	const [resetError, setResetError] = useState<string | null>(null);

	const { data, isLoading } = useQuery({
		queryKey: RBAC_MATRIX_QUERY_KEY,
		queryFn: () => getRbacMatrixFn(),
	});

	function handleRequestToggle(
		role: UserRole,
		featureKey: FeatureKey,
		enabled: boolean,
	) {
		setPendingToggle({ kind: "feature", role, featureKey, enabled });
		setToggleError(null);
		setToggleStep("warning");
	}

	function handleRequestToggleGroup(
		role: UserRole,
		groupId: PermissionGroupId,
		enabled: boolean,
	) {
		setPendingToggle({ kind: "group", role, groupId, enabled });
		setToggleError(null);
		setToggleStep("warning");
	}

	function closeToggleDialog() {
		if (toggling) return;
		setToggleStep(null);
		setPendingToggle(null);
		setToggleError(null);
	}

	async function executeToggle(
		role: UserRole,
		featureKey: FeatureKey,
		enabled: boolean,
	) {
		const cellId = `${role}:${featureKey}`;
		if (pendingCells.has(cellId)) return;

		setPendingCells((prev) => {
			const next = new Set(prev);
			next.add(cellId);
			return next;
		});

		const previous = queryClient.getQueryData<RbacMatrixResponse>(
			RBAC_MATRIX_QUERY_KEY,
		);

		if (previous) {
			const optimisticRows = previous.rows.map((row) => {
				if (row.featureKey !== featureKey) return row;
				return {
					...row,
					roles: {
						...row.roles,
						[role]: {
							...row.roles[role],
							enabled,
						},
					},
				};
			});
			queryClient.setQueryData<RbacMatrixResponse>(RBAC_MATRIX_QUERY_KEY, {
				rows: recomputeMatrixDependencies(optimisticRows),
			});
		}

		try {
			await updateRolePermissionFn({
				data: { role, featureKey, enabled },
			});
			toast.success(t("accessControl.toasts.updated"));
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: RBAC_MATRIX_QUERY_KEY }),
				queryClient.invalidateQueries({ queryKey: MY_PERMISSIONS_QUERY_KEY }),
			]);
		} catch (error) {
			if (previous) {
				queryClient.setQueryData(RBAC_MATRIX_QUERY_KEY, previous);
			}
			toast.error(t("accessControl.toasts.updateFailed"));
			throw error;
		} finally {
			setPendingCells((prev) => {
				const next = new Set(prev);
				next.delete(cellId);
				return next;
			});
		}
	}

	async function executeToggleGroup(
		role: UserRole,
		groupId: PermissionGroupId,
		enabled: boolean,
	) {
		const groupKey = `${role}:${groupId}`;
		if (pendingGroups.has(groupKey)) return;

		setPendingGroups((prev) => {
			const next = new Set(prev);
			next.add(groupKey);
			return next;
		});

		const previous = queryClient.getQueryData<RbacMatrixResponse>(
			RBAC_MATRIX_QUERY_KEY,
		);

		if (previous) {
			const optimisticRows = previous.rows.map((row) => {
				if (row.group !== groupId || row.roles[role].lock !== null) return row;
				return {
					...row,
					roles: {
						...row.roles,
						[role]: {
							...row.roles[role],
							enabled,
						},
					},
				};
			});
			queryClient.setQueryData<RbacMatrixResponse>(RBAC_MATRIX_QUERY_KEY, {
				rows: recomputeMatrixDependencies(optimisticRows),
			});
		}

		try {
			await updateRoleGroupPermissionsFn({
				data: { role, groupId, enabled },
			});
			toast.success(t("accessControl.toasts.updated"));
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: RBAC_MATRIX_QUERY_KEY }),
				queryClient.invalidateQueries({ queryKey: MY_PERMISSIONS_QUERY_KEY }),
			]);
		} catch (error) {
			if (previous) {
				queryClient.setQueryData(RBAC_MATRIX_QUERY_KEY, previous);
			}
			toast.error(t("accessControl.toasts.updateFailed"));
			throw error;
		} finally {
			setPendingGroups((prev) => {
				const next = new Set(prev);
				next.delete(groupKey);
				return next;
			});
		}
	}

	async function handleConfirmToggle() {
		if (!pendingToggle) return;
		setToggling(true);
		setToggleError(null);
		try {
			if (pendingToggle.kind === "feature") {
				await executeToggle(
					pendingToggle.role,
					pendingToggle.featureKey,
					pendingToggle.enabled,
				);
			} else {
				await executeToggleGroup(
					pendingToggle.role,
					pendingToggle.groupId,
					pendingToggle.enabled,
				);
			}
			setToggleStep(null);
			setPendingToggle(null);
		} catch {
			setToggleError(t("accessControl.toasts.updateFailed"));
		} finally {
			setToggling(false);
		}
	}

	async function handleConfirmReset() {
		setResetting(true);
		setResetError(null);
		try {
			await resetRbacPermissionsFn({ data: {} });
			toast.success(t("accessControl.toasts.resetSuccess"));
			setResetStep(null);
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: RBAC_MATRIX_QUERY_KEY }),
				queryClient.invalidateQueries({ queryKey: MY_PERMISSIONS_QUERY_KEY }),
			]);
		} catch {
			setResetError(t("accessControl.toasts.resetFailed"));
			toast.error(t("accessControl.toasts.resetFailed"));
		} finally {
			setResetting(false);
		}
	}

	const normalizedSearch = search.trim().toLowerCase();

	const { filteredRowsByGroup, bestMatchGroup } = useMemo(() => {
		const rows = data?.rows ?? [];
		const grouped = new Map<PermissionGroupId, RbacMatrixRow[]>();
		const groupScores = new Map<
			PermissionGroupId,
			{ bestScore: number; count: number }
		>();
		for (const group of PERMISSION_GROUPS) {
			grouped.set(group, []);
			groupScores.set(group, { bestScore: 0, count: 0 });
		}

		for (const row of rows) {
			if (normalizedSearch) {
				const featureI18nId = row.featureKey.replaceAll(".", "_");
				const title = t(
					`accessControl.features.${featureI18nId}.title` as TranslationKey<"settings">,
				).toLowerCase();
				const description = t(
					`accessControl.features.${featureI18nId}.description` as TranslationKey<"settings">,
				).toLowerCase();
				const keyLower = row.featureKey.toLowerCase();

				let score = 0;
				if (title === normalizedSearch) score += 100;
				else if (title.startsWith(normalizedSearch)) score += 60;
				else if (title.includes(normalizedSearch)) score += 30;
				if (description.includes(normalizedSearch)) score += 15;
				if (keyLower.includes(normalizedSearch)) score += 10;

				if (score === 0) continue;

				const current = groupScores.get(row.group);
				if (current) {
					current.bestScore = Math.max(current.bestScore, score);
					current.count += 1;
				}
			}
			grouped.get(row.group)?.push(row);
		}

		let topGroup: PermissionGroupId | null = null;
		if (normalizedSearch) {
			let topScore = 0;
			let topCount = 0;
			for (const group of PERMISSION_GROUPS) {
				const stats = groupScores.get(group);
				if (!stats || stats.count === 0) continue;
				if (
					stats.bestScore > topScore ||
					(stats.bestScore === topScore && stats.count > topCount)
				) {
					topGroup = group;
					topScore = stats.bestScore;
					topCount = stats.count;
				}
			}
		}

		return {
			filteredRowsByGroup: grouped,
			bestMatchGroup: topGroup,
		};
	}, [data?.rows, normalizedSearch, t]);

	useEffect(() => {
		if (!normalizedSearch || !bestMatchGroup) return;
		setActiveSectionId(`rbac-${bestMatchGroup}`);
	}, [normalizedSearch, bestMatchGroup]);

	const sections: SettingsContentSection[] = PERMISSION_GROUPS.map((group) => ({
		id: `rbac-${group}`,
		label: t(GROUP_LABEL_KEYS[group]),
		content: isLoading ? (
			<div className="space-y-3 py-2">
				{["a", "b", "c", "d"].map((key) => (
					<Skeleton key={key} className="h-12 w-full rounded-md" />
				))}
			</div>
		) : (
			<RbacMatrixTable
				groupId={group}
				groupLabel={t(GROUP_LABEL_KEYS[group])}
				rows={filteredRowsByGroup.get(group) ?? []}
				showGroupToggle={!normalizedSearch}
				pendingCells={pendingCells}
				pendingGroups={pendingGroups}
				onToggle={handleRequestToggle}
				onToggleGroup={handleRequestToggleGroup}
			/>
		),
	}));

	const toggleMode = pendingToggle?.enabled ? "allow" : "disallow";
	const toggleRoleLabel = pendingToggle
		? t(ROLE_LABEL_KEYS[pendingToggle.role])
		: "";
	const toggleTargetLabel = pendingToggle
		? pendingToggle.kind === "feature"
			? t(
					`accessControl.features.${pendingToggle.featureKey.replaceAll(".", "_")}.title` as TranslationKey<"settings">,
				)
			: t(GROUP_LABEL_KEYS[pendingToggle.groupId])
		: "";
	const toggleWarningDescription = pendingToggle
		? pendingToggle.kind === "feature"
			? t(
					`accessControl.toggleDialog.${toggleMode}.warningFeatureDescription`,
					{
						role: toggleRoleLabel,
						feature: toggleTargetLabel,
					},
				)
			: t(`accessControl.toggleDialog.${toggleMode}.warningGroupDescription`, {
					role: toggleRoleLabel,
					group: toggleTargetLabel,
				})
		: "";
	const toggleConfirmDescription = pendingToggle
		? pendingToggle.kind === "feature"
			? t(
					`accessControl.toggleDialog.${toggleMode}.confirmFeatureDescription`,
					{
						role: toggleRoleLabel,
						feature: toggleTargetLabel,
					},
				)
			: t(`accessControl.toggleDialog.${toggleMode}.confirmGroupDescription`, {
					role: toggleRoleLabel,
					group: toggleTargetLabel,
				})
		: "";

	return (
		<>
			<SectionedSettingsLayout
				title={t("accessControl.title")}
				sections={sections}
				activeId={activeSectionId}
				onActiveIdChange={setActiveSectionId}
				containScroll
				headerAction={
					<div className="flex flex-wrap items-center gap-2">
						<div className="relative w-56 sm:w-64">
							<Search
								className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
								aria-hidden="true"
							/>
							<Input
								type="search"
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								placeholder={t("accessControl.searchPlaceholder")}
								className="h-9 pr-8 pl-8 [&::-webkit-search-cancel-button]:appearance-none"
							/>
							{search.length > 0 ? (
								<Button
									type="button"
									variant="ghost"
									size="icon"
									onClick={() => setSearch("")}
									aria-label={t("accessControl.searchPlaceholder")}
									className="absolute top-1/2 right-1 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
								>
									<X className="size-3.5" aria-hidden="true" />
								</Button>
							) : null}
						</div>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								setResetError(null);
								setResetStep("warning");
							}}
						>
							<RotateCcw className="size-4" aria-hidden="true" />
							<span>{t("accessControl.resetDefaults")}</span>
						</Button>
					</div>
				}
			/>

			<ConfirmActionDialog
				open={toggleStep === "warning" && Boolean(pendingToggle)}
				onOpenChange={(open) => {
					if (!open) closeToggleDialog();
				}}
				title={t(`accessControl.toggleDialog.${toggleMode}.warningTitle`)}
				description={toggleWarningDescription}
				confirmLabel={t("accessControl.toggleDialog.warningYes")}
				cancelLabel={t("accessControl.toggleDialog.warningNo")}
				confirmVariant={pendingToggle?.enabled ? "default" : "destructive"}
				onConfirm={() => {
					setToggleError(null);
					setToggleStep("confirm");
				}}
			/>

			<ConfirmActionDialog
				open={toggleStep === "confirm" && Boolean(pendingToggle)}
				onOpenChange={(open) => {
					if (!open) closeToggleDialog();
				}}
				title={t(`accessControl.toggleDialog.${toggleMode}.confirmTitle`)}
				description={toggleConfirmDescription}
				confirmLabel={t(`accessControl.toggleDialog.${toggleMode}.action`)}
				cancelLabel={t("accessControl.toggleDialog.cancel")}
				confirmVariant={pendingToggle?.enabled ? "default" : "destructive"}
				loading={toggling}
				errorMessage={toggleError}
				expectedText={toggleMode}
				inputLabel={t(`accessControl.toggleDialog.${toggleMode}.prompt`)}
				inputPlaceholder={toggleMode}
				onConfirm={handleConfirmToggle}
			/>

			<ConfirmActionDialog
				open={resetStep === "warning"}
				onOpenChange={(open) => {
					if (!open && !resetting) {
						setResetStep(null);
						setResetError(null);
					}
				}}
				title={t("accessControl.resetDialog.warningTitle")}
				description={t("accessControl.resetDialog.warningDescription")}
				confirmLabel={t("accessControl.resetDialog.warningYes")}
				cancelLabel={t("accessControl.resetDialog.warningNo")}
				onConfirm={() => {
					setResetError(null);
					setResetStep("confirm");
				}}
			/>

			<ConfirmActionDialog
				open={resetStep === "confirm"}
				onOpenChange={(open) => {
					if (!open && !resetting) {
						setResetStep(null);
						setResetError(null);
					}
				}}
				title={t("accessControl.resetDialog.confirmTitle")}
				description={t("accessControl.resetDialog.confirmDescription")}
				confirmLabel={t("accessControl.resetDialog.action")}
				cancelLabel={t("accessControl.resetDialog.cancel")}
				loading={resetting}
				errorMessage={resetError}
				expectedText="reset"
				inputLabel={t("accessControl.resetDialog.prompt")}
				inputPlaceholder="reset"
				onConfirm={handleConfirmReset}
			/>
		</>
	);
}
