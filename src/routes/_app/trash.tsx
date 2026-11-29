import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AccessDenied } from "#/components/shared/access-denied";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Skeleton } from "#/components/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { listOrganizationsFn } from "#/features/organizations/server";
import { usePermissions } from "#/features/permissions/context";
import type {
	TrashEntityType,
	TrashFilterType,
	TrashTargetItem,
} from "#/features/trash/schemas";
import {
	listTrashItemsFn,
	permanentlyDeleteTrashItemsFn,
	restoreTrashItemsFn,
} from "#/features/trash/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/trash")({
	component: TrashPage,
});

function itemKey(item: { entityType: TrashEntityType; id: string }): string {
	return `${item.entityType}:${item.id}`;
}

function getRestoreErrorKey(
	message: string,
):
	| "errors.conflictCode"
	| "errors.conflictName"
	| "errors.conflictEmail"
	| "errors.conflictSlug"
	| "errors.conflictPeriod"
	| "errors.conflictOverlap"
	| "errors.parentInactive"
	| "errors.timesheetApproved"
	| "errors.restoreFailed" {
	if (message.includes("same code")) return "errors.conflictCode";
	if (message.includes("same name")) return "errors.conflictName";
	if (message.includes("work email")) return "errors.conflictEmail";
	if (message.includes("same slug")) return "errors.conflictSlug";
	if (message.includes("period already exists")) return "errors.conflictPeriod";
	if (message.includes("overlaps")) return "errors.conflictOverlap";
	if (message.includes("parent record")) return "errors.parentInactive";
	if (message.includes("approved timesheet")) return "errors.timesheetApproved";
	return "errors.restoreFailed";
}

function TrashPage() {
	const t = useTranslations("trash");
	const queryClient = useQueryClient();
	const { role, permissions } = usePermissions();

	const canView = Boolean(permissions["trash.view"]);
	const canRestore = Boolean(permissions["trash.restore"]);
	const canPermanentDelete = Boolean(permissions["trash.permanent_delete"]);
	const isSuperAdmin = role === "SUPER_ADMIN";
	const isEmployeeOnly = role === "USER";

	const [entityType, setEntityType] = useState<TrashFilterType>("all");
	const [organizationId, setOrganizationId] = useState<string>("all");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [selected, setSelected] = useState<Map<string, TrashTargetItem>>(
		() => new Map(),
	);
	const [confirmDeleteItems, setConfirmDeleteItems] = useState<
		TrashTargetItem[] | null
	>(null);

	const orgsQuery = useQuery({
		queryKey: ["organizations", "trash-filter"],
		queryFn: () => listOrganizationsFn(),
		enabled: canView && isSuperAdmin,
	});

	const trashQuery = useQuery({
		queryKey: ["trash", entityType, organizationId, search, page],
		queryFn: () =>
			listTrashItemsFn({
				data: {
					entityType,
					organizationId:
						isSuperAdmin && organizationId !== "all" ? organizationId : null,
					search: search.trim() || null,
					page,
					pageSize: 20,
				},
			}),
		enabled: canView,
	});

	const restoreMutation = useMutation({
		mutationFn: (items: TrashTargetItem[]) =>
			restoreTrashItemsFn({ data: { items } }),
		onSuccess: (res) => {
			toast.success(t("toasts.restored", { count: res.restoredCount }));
			setSelected(new Map());
			void queryClient.invalidateQueries({ queryKey: ["trash"] });
		},
		onError: (err) => {
			const msg = err instanceof Error ? err.message : "";
			toast.error(t(getRestoreErrorKey(msg)));
		},
	});

	const permanentDeleteMutation = useMutation({
		mutationFn: (items: TrashTargetItem[]) =>
			permanentlyDeleteTrashItemsFn({ data: { items } }),
		onSuccess: (res) => {
			toast.success(
				t("toasts.permanentlyDeleted", { count: res.deletedCount }),
			);
			setConfirmDeleteItems(null);
			setSelected(new Map());
			void queryClient.invalidateQueries({ queryKey: ["trash"] });
		},
		onError: () => {
			toast.error(t("errors.deleteFailed"));
		},
	});

	if (!canView) {
		return <AccessDenied />;
	}

	const items = trashQuery.data?.items ?? [];
	const totalCount = trashQuery.data?.totalCount ?? 0;
	const totalPages = trashQuery.data?.totalPages ?? 1;

	const visibleTabs: TrashFilterType[] = isEmployeeOnly
		? ["all", "timesheet", "timesheet_entry"]
		: isSuperAdmin
			? [
					"all",
					"organization",
					"employee",
					"project",
					"timesheet",
					"timesheet_entry",
					"employee_role",
				]
			: [
					"all",
					"employee",
					"project",
					"timesheet",
					"timesheet_entry",
					"employee_role",
				];

	const allVisibleSelected =
		items.length > 0 && items.every((row) => selected.has(itemKey(row)));

	function toggleSelectAll(checked: boolean) {
		const next = new Map(selected);
		for (const row of items) {
			const k = itemKey(row);
			if (checked) {
				next.set(k, {
					entityType: row.entityType,
					id: row.id,
					organizationId: row.organizationId,
				});
			} else {
				next.delete(k);
			}
		}
		setSelected(next);
	}

	function toggleRow(
		row: {
			entityType: TrashEntityType;
			id: string;
			organizationId: string | null;
		},
		checked: boolean,
	) {
		const next = new Map(selected);
		const k = itemKey(row);
		if (checked) {
			next.set(k, {
				entityType: row.entityType,
				id: row.id,
				organizationId: row.organizationId,
			});
		} else {
			next.delete(k);
		}
		setSelected(next);
	}

	const selectedList = Array.from(selected.values());

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-1">
				<h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
				<p className="text-sm text-muted-foreground">{t("subtitle")}</p>
			</div>

			<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
				<Tabs
					value={entityType}
					onValueChange={(val) => {
						setEntityType(val as TrashFilterType);
						setPage(1);
					}}
				>
					<TabsList className="flex h-auto flex-wrap justify-start">
						{visibleTabs.map((tab) => (
							<TabsTrigger key={tab} value={tab}>
								{t(`tabs.${tab}`)}
							</TabsTrigger>
						))}
					</TabsList>
				</Tabs>

				<div className="flex flex-wrap items-center gap-2">
					{isSuperAdmin ? (
						<Select
							value={organizationId}
							onValueChange={(val) => {
								setOrganizationId(val);
								setPage(1);
							}}
						>
							<SelectTrigger className="w-52">
								<SelectValue placeholder={t("filters.allOrganizations")} />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">
									{t("filters.allOrganizations")}
								</SelectItem>
								{(orgsQuery.data ?? []).map((org) => (
									<SelectItem key={org.id} value={org.id}>
										{org.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					) : null}

					<div className="relative w-60">
						<Search
							className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
							aria-hidden="true"
						/>
						<Input
							value={search}
							onChange={(e) => {
								setSearch(e.target.value);
								setPage(1);
							}}
							placeholder={t("filters.searchPlaceholder")}
							className="pr-8 pl-8"
						/>
						{search ? (
							<button
								type="button"
								onClick={() => {
									setSearch("");
									setPage(1);
								}}
								aria-label="Clear"
								className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-foreground"
							>
								<X className="size-4" />
							</button>
						) : null}
					</div>
				</div>
			</div>

			{selectedList.length > 0 ? (
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-4 py-2.5">
					<span className="text-sm font-medium">
						{t("bulk.selectedCount", { count: selectedList.length })}
					</span>
					<div className="flex items-center gap-2">
						{canRestore ? (
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={restoreMutation.isPending}
								onClick={() => restoreMutation.mutate(selectedList)}
							>
								<RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
								{t("actions.restoreSelected", { count: selectedList.length })}
							</Button>
						) : null}
						{canPermanentDelete ? (
							<Button
								type="button"
								size="sm"
								variant="destructive"
								disabled={permanentDeleteMutation.isPending}
								onClick={() => setConfirmDeleteItems(selectedList)}
							>
								<Trash2 className="mr-1.5 size-3.5" aria-hidden="true" />
								{t("actions.deleteSelected", { count: selectedList.length })}
							</Button>
						) : null}
					</div>
				</div>
			) : null}

			<div className="rounded-md border">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="w-10">
								<Checkbox
									checked={allVisibleSelected}
									onCheckedChange={(c) => toggleSelectAll(c === true)}
									aria-label={t("table.selectAll")}
								/>
							</TableHead>
							<TableHead>{t("table.type")}</TableHead>
							<TableHead>{t("table.identifier")}</TableHead>
							{isSuperAdmin ? (
								<TableHead>{t("table.organization")}</TableHead>
							) : null}
							<TableHead>{t("table.deletedBy")}</TableHead>
							<TableHead>{t("table.deletedAt")}</TableHead>
							<TableHead>{t("table.expiresIn")}</TableHead>
							<TableHead className="text-right">{t("table.actions")}</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{trashQuery.isLoading ? (
							["sk-1", "sk-2", "sk-3", "sk-4", "sk-5"].map((skKey) => (
								<TableRow key={skKey}>
									<TableCell colSpan={isSuperAdmin ? 8 : 7}>
										<Skeleton className="h-8 w-full" />
									</TableCell>
								</TableRow>
							))
						) : items.length === 0 ? (
							<TableRow>
								<TableCell
									colSpan={isSuperAdmin ? 8 : 7}
									className="py-10 text-center text-sm text-muted-foreground"
								>
									{t("empty")}
								</TableCell>
							</TableRow>
						) : (
							items.map((row) => {
								const key = itemKey(row);
								const isChecked = selected.has(key);
								const target: TrashTargetItem = {
									entityType: row.entityType,
									id: row.id,
									organizationId: row.organizationId,
								};
								return (
									<TableRow key={key}>
										<TableCell>
											<Checkbox
												checked={isChecked}
												onCheckedChange={(c) => toggleRow(row, c === true)}
												aria-label={row.displayName}
											/>
										</TableCell>
										<TableCell>
											<Badge variant="outline">
												{t(`tabs.${row.entityType}`)}
											</Badge>
										</TableCell>
										<TableCell>
											<div className="font-medium">{row.displayName}</div>
											<div className="text-xs text-muted-foreground">
												{row.recordCode}
											</div>
										</TableCell>
										{isSuperAdmin ? (
											<TableCell className="text-sm">
												{row.organizationName ?? "—"}
											</TableCell>
										) : null}
										<TableCell className="text-sm text-muted-foreground">
											{row.deletedByName ?? "—"}
										</TableCell>
										<TableCell className="text-sm text-muted-foreground">
											{new Date(row.deletedAt).toLocaleDateString()}
										</TableCell>
										<TableCell>
											<Badge
												variant={
													row.daysRemaining <= 5 ? "destructive" : "secondary"
												}
											>
												{t("table.daysLeft", { days: row.daysRemaining })}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											<div className="flex justify-end gap-1.5">
												{canRestore ? (
													<Button
														type="button"
														size="sm"
														variant="outline"
														disabled={restoreMutation.isPending}
														onClick={() => restoreMutation.mutate([target])}
													>
														<RotateCcw
															className="mr-1 size-3.5"
															aria-hidden="true"
														/>
														{t("actions.restore")}
													</Button>
												) : null}
												{canPermanentDelete ? (
													<Button
														type="button"
														size="sm"
														variant="destructive"
														disabled={permanentDeleteMutation.isPending}
														onClick={() => setConfirmDeleteItems([target])}
													>
														<Trash2
															className="mr-1 size-3.5"
															aria-hidden="true"
														/>
														{t("actions.deletePermanently")}
													</Button>
												) : null}
											</div>
										</TableCell>
									</TableRow>
								);
							})
						)}
					</TableBody>
				</Table>
			</div>

			{totalPages > 1 ? (
				<div className="flex items-center justify-between text-sm text-muted-foreground">
					<span>{t("pagination.total", { count: totalCount })}</span>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={page <= 1}
							onClick={() => setPage((p) => Math.max(1, p - 1))}
						>
							Previous
						</Button>
						<span>
							{page} / {totalPages}
						</span>
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={page >= totalPages}
							onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
						>
							Next
						</Button>
					</div>
				</div>
			) : null}

			<AlertDialog
				open={Boolean(confirmDeleteItems)}
				onOpenChange={(open) => {
					if (permanentDeleteMutation.isPending && !open) return;
					if (!open) setConfirmDeleteItems(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("confirmPermanent.title")}</AlertDialogTitle>
						<AlertDialogDescription>
							{t("confirmPermanent.description", {
								count: confirmDeleteItems?.length ?? 1,
							})}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={permanentDeleteMutation.isPending}>
							Cancel
						</AlertDialogCancel>
						<Button
							type="button"
							variant="destructive"
							disabled={permanentDeleteMutation.isPending}
							onClick={() => {
								if (confirmDeleteItems) {
									permanentDeleteMutation.mutate(confirmDeleteItems);
								}
							}}
						>
							{permanentDeleteMutation.isPending ? (
								<Loader2
									className="mr-1.5 size-4 animate-spin"
									aria-hidden="true"
								/>
							) : null}
							{t("actions.deletePermanently")}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
