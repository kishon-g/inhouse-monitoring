import { Lock } from "lucide-react";
import { Badge } from "#/components/ui/badge";
import { Switch } from "#/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import type { UserRole } from "#/db/schema";
import {
	CONFIGURABLE_RBAC_ROLES,
	type FeatureKey,
	type PermissionGroupId,
} from "#/features/permissions/registry";
import type { RbacMatrixRow } from "#/features/permissions/schemas";
import { type TranslationKey, useTranslations } from "#/i18n";

interface RbacMatrixTableProps {
	groupId: PermissionGroupId;
	groupLabel: string;
	rows: readonly RbacMatrixRow[];
	showGroupToggle?: boolean;
	pendingCells: ReadonlySet<string>;
	pendingGroups: ReadonlySet<string>;
	onToggle: (role: UserRole, featureKey: FeatureKey, enabled: boolean) => void;
	onToggleGroup: (
		role: UserRole,
		groupId: PermissionGroupId,
		enabled: boolean,
	) => void;
}

const ROLE_LABEL_KEYS: Record<UserRole, TranslationKey<"settings">> = {
	SUPER_ADMIN: "accessControl.columns.superAdmin",
	ADMIN: "accessControl.columns.admin",
	USER: "accessControl.columns.user",
};

function toFeatureI18nId(key: FeatureKey): string {
	return key.replaceAll(".", "_");
}

function getFeatureTitleKey(key: FeatureKey): TranslationKey<"settings"> {
	return `accessControl.features.${toFeatureI18nId(key)}.title` as TranslationKey<"settings">;
}

function getFeatureDescKey(key: FeatureKey): TranslationKey<"settings"> {
	return `accessControl.features.${toFeatureI18nId(key)}.description` as TranslationKey<"settings">;
}

export function RbacMatrixTable({
	groupId,
	groupLabel,
	rows,
	showGroupToggle = true,
	pendingCells,
	pendingGroups,
	onToggle,
	onToggleGroup,
}: RbacMatrixTableProps) {
	const t = useTranslations("settings");

	if (rows.length === 0) {
		return (
			<p className="py-6 text-center text-sm text-muted-foreground">
				{t("accessControl.noMatches")}
			</p>
		);
	}

	const canShowGroupRow = showGroupToggle && rows.length > 1;

	function renderGroupControl(role: UserRole) {
		const unlockedRows = rows.filter((row) => row.roles[role].lock === null);
		const groupKey = `${role}:${groupId}`;
		const isPending = pendingGroups.has(groupKey);
		const roleLabel = t(ROLE_LABEL_KEYS[role]);
		const ariaLabel = t("accessControl.toggleAllAriaLabel", {
			group: groupLabel,
			role: roleLabel,
		});

		if (unlockedRows.length === 0) {
			const allLockedOn = rows.every((row) => row.roles[role].enabled);
			return (
				<Tooltip>
					<TooltipTrigger asChild>
						<span className="inline-flex items-center gap-1.5">
							<Switch checked={allLockedOn} disabled aria-label={ariaLabel} />
							<Lock
								className="size-3.5 text-muted-foreground"
								aria-hidden="true"
							/>
						</span>
					</TooltipTrigger>
					<TooltipContent side="top">
						{t("accessControl.locks.allLocked")}
					</TooltipContent>
				</Tooltip>
			);
		}

		const anyEnabled = unlockedRows.some((row) => row.roles[role].enabled);
		return (
			<Switch
				checked={anyEnabled}
				disabled={isPending}
				aria-label={ariaLabel}
				onCheckedChange={(checked) => onToggleGroup(role, groupId, checked)}
			/>
		);
	}

	function renderCellControl(row: RbacMatrixRow, role: UserRole) {
		const cell = row.roles[role];
		const cellId = `${role}:${row.featureKey}`;
		const groupKey = `${role}:${groupId}`;
		const isPending = pendingCells.has(cellId) || pendingGroups.has(groupKey);
		const isLocked = cell.lock !== null;
		const featureTitle = t(getFeatureTitleKey(row.featureKey));
		const roleLabel = t(ROLE_LABEL_KEYS[role]);
		const ariaLabel = t("accessControl.toggleAriaLabel", {
			feature: featureTitle,
			role: roleLabel,
		});

		const switchControl = (
			<Switch
				checked={cell.enabled}
				disabled={isLocked || isPending}
				aria-label={ariaLabel}
				onCheckedChange={(checked) => onToggle(role, row.featureKey, checked)}
				className={cell.parentDisabled && !isLocked ? "opacity-50" : undefined}
			/>
		);

		if (isLocked) {
			const lockTooltip =
				cell.lock === "LOCKED_ON"
					? t("accessControl.locks.lockedOn")
					: t("accessControl.locks.lockedOff");
			return (
				<Tooltip>
					<TooltipTrigger asChild>
						<span className="inline-flex items-center gap-1.5">
							{switchControl}
							<Lock
								className="size-3.5 text-muted-foreground"
								aria-hidden="true"
							/>
						</span>
					</TooltipTrigger>
					<TooltipContent side="top">{lockTooltip}</TooltipContent>
				</Tooltip>
			);
		}

		if (cell.parentDisabled && row.parentKey) {
			const parentTitle = t(getFeatureTitleKey(row.parentKey));
			return (
				<Tooltip>
					<TooltipTrigger asChild>
						<span className="inline-flex items-center">{switchControl}</span>
					</TooltipTrigger>
					<TooltipContent side="top">
						{t("accessControl.parentDisabled", { parent: parentTitle })}
					</TooltipContent>
				</Tooltip>
			);
		}

		return switchControl;
	}

	return (
		<>
			{/* Desktop matrix table */}
			<div className="hidden md:block">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="w-full">
								{t("accessControl.columns.feature")}
							</TableHead>
							{CONFIGURABLE_RBAC_ROLES.map((role) => (
								<TableHead
									key={role}
									className="w-28 whitespace-nowrap text-center"
								>
									{t(ROLE_LABEL_KEYS[role])}
								</TableHead>
							))}
						</TableRow>
					</TableHeader>
					<TableBody>
						{canShowGroupRow ? (
							<TableRow className="bg-muted/30 hover:bg-muted/40">
								<TableCell className="py-3 align-top">
									<div className="flex flex-col gap-0.5">
										<span className="text-sm font-medium text-foreground">
											{t("accessControl.toggleAllLabel")}
										</span>
										<span className="text-xs text-muted-foreground">
											{t("accessControl.toggleAllDescription")}
										</span>
									</div>
								</TableCell>
								{CONFIGURABLE_RBAC_ROLES.map((role) => (
									<TableCell
										key={role}
										className="py-3 text-center align-middle"
									>
										<div className="flex justify-center">
											{renderGroupControl(role)}
										</div>
									</TableCell>
								))}
							</TableRow>
						) : null}
						{rows.map((row) => {
							const title = t(getFeatureTitleKey(row.featureKey));
							const description = t(getFeatureDescKey(row.featureKey));
							const parentTitle = row.parentKey
								? t(getFeatureTitleKey(row.parentKey))
								: null;
							const anyParentDisabled = CONFIGURABLE_RBAC_ROLES.some(
								(role) => row.roles[role].parentDisabled,
							);

							return (
								<TableRow key={row.featureKey}>
									<TableCell className="py-3.5 align-top">
										<div className="flex flex-col gap-0.5">
											<div className="flex flex-wrap items-center gap-2">
												<span className="text-sm font-medium text-foreground">
													{title}
												</span>
												{parentTitle && anyParentDisabled ? (
													<Badge
														variant="secondary"
														className="text-[11px] font-normal"
													>
														{t("accessControl.parentDisabled", {
															parent: parentTitle,
														})}
													</Badge>
												) : null}
											</div>
											<span className="text-xs text-muted-foreground">
												{description}
											</span>
										</div>
									</TableCell>
									{CONFIGURABLE_RBAC_ROLES.map((role) => (
										<TableCell
											key={role}
											className="py-3.5 text-center align-middle"
										>
											<div className="flex justify-center">
												{renderCellControl(row, role)}
											</div>
										</TableCell>
									))}
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</div>

			{/* Mobile stacked rows */}
			<div className="divide-y divide-border md:hidden">
				{canShowGroupRow ? (
					<div className="space-y-3 rounded-md bg-muted/30 p-3">
						<div className="space-y-0.5">
							<span className="text-sm font-medium text-foreground">
								{t("accessControl.toggleAllLabel")}
							</span>
							<p className="text-xs text-muted-foreground">
								{t("accessControl.toggleAllDescription")}
							</p>
						</div>
						<div className="grid grid-cols-2 gap-2">
							{CONFIGURABLE_RBAC_ROLES.map((role) => (
								<div
									key={role}
									className="flex flex-col items-start gap-1.5 rounded-md border border-border/70 bg-background px-2.5 py-2"
								>
									<span className="text-[11px] font-medium text-muted-foreground">
										{t(ROLE_LABEL_KEYS[role])}
									</span>
									{renderGroupControl(role)}
								</div>
							))}
						</div>
					</div>
				) : null}
				{rows.map((row) => {
					const title = t(getFeatureTitleKey(row.featureKey));
					const description = t(getFeatureDescKey(row.featureKey));
					const parentTitle = row.parentKey
						? t(getFeatureTitleKey(row.parentKey))
						: null;
					const anyParentDisabled = CONFIGURABLE_RBAC_ROLES.some(
						(role) => row.roles[role].parentDisabled,
					);

					return (
						<div key={row.featureKey} className="space-y-3 py-4 first:pt-1">
							<div className="space-y-1">
								<div className="flex flex-wrap items-center gap-2">
									<span className="text-sm font-medium text-foreground">
										{title}
									</span>
									{parentTitle && anyParentDisabled ? (
										<Badge
											variant="secondary"
											className="text-[11px] font-normal"
										>
											{t("accessControl.parentDisabled", {
												parent: parentTitle,
											})}
										</Badge>
									) : null}
								</div>
								<p className="text-xs text-muted-foreground">{description}</p>
							</div>

							<div className="grid grid-cols-2 gap-2">
								{CONFIGURABLE_RBAC_ROLES.map((role) => (
									<div
										key={role}
										className="flex flex-col items-start gap-1.5 rounded-md border border-border/70 px-2.5 py-2"
									>
										<span className="text-[11px] font-medium text-muted-foreground">
											{t(ROLE_LABEL_KEYS[role])}
										</span>
										{renderCellControl(row, role)}
									</div>
								))}
							</div>
						</div>
					);
				})}
			</div>
		</>
	);
}
