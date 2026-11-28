import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { FileClock, SlidersHorizontal } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { AccessDenied } from "#/components/shared/access-denied";
import {
	type DataTableColumn,
	DataTableHeader,
	DataTablePagination,
	DataTableToolbar,
	DataTableView,
	TruncatedCell,
} from "#/components/shared/data-table";
import { ExportDropdownButton } from "#/components/shared/export-menu";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { usePermissions } from "#/features/permissions/context";
import {
	AuditLogFilterDrawer,
	type AuditLogFilters,
} from "#/features/settings/components/audit-log-filter-drawer";
import { buildAuditLogExportConfig } from "#/features/settings/export/audit-log-export-adapter";
import {
	exportAuditLogsFn,
	getAuditLogActorsFn,
	getAuditLogFilterOptionsFn,
	listAuditLogsFn,
} from "#/features/settings/server";
import { parseOsFromUserAgent } from "#/features/settings/utils";
import { useI18n, useTranslations } from "#/i18n";
import { type ExportFormat, exportData } from "#/lib/export";
import type {
	AuditLogCategory,
	AuditLogDevice,
	AuditLogFilterOptions,
	AuditLogListItem,
} from "#/server/repositories/audit.repository";

const EMPTY_FILTER_OPTIONS: AuditLogFilterOptions = {
	actions: [],
	pages: [],
	ipAddresses: [],
};

const PAGE_SIZES = [10, 25, 50, 100] as const;
type AuditPageSize = (typeof PAGE_SIZES)[number];

export const Route = createFileRoute("/_settings/settings/audit-logs")({
	validateSearch: (search: Record<string, unknown>): { actorId?: string } => ({
		actorId:
			typeof search.actorId === "string" && search.actorId.trim()
				? search.actorId.trim()
				: undefined,
	}),
	beforeLoad: ({ context }) => {
		if (
			context.user.role === "USER" ||
			!context.permissions["settings.audit_logs.view"]
		) {
			throw redirect({ to: "/settings/profile" });
		}
	},
	component: AuditLogsSettingsPage,
});

function AuditLogsSettingsPage() {
	const { user } = Route.useRouteContext();
	const searchParams = Route.useSearch();
	const navigate = useNavigate();
	const { can } = usePermissions();
	const { locale } = useI18n();
	const t = useTranslations("settings");
	const captionId = useId();

	const isSuperAdmin = user.role === "SUPER_ADMIN";
	const canView = can("settings.audit_logs.view") && user.role !== "USER";
	const canExport = can("settings.audit_logs.export") && user.role !== "USER";

	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState<AuditPageSize>(25);
	const [category, setCategory] = useState<AuditLogCategory>("all");
	const [action, setAction] = useState<string>("all");
	const [pagePath, setPagePath] = useState<string>("all");
	const [actorId, setActorId] = useState<string>(
		isSuperAdmin ? (searchParams.actorId ?? "all") : "all",
	);
	const [ipAddress, setIpAddress] = useState<string>("all");
	const [device, setDevice] = useState<string>("all");
	const [searchInput, setSearchInput] = useState("");
	const [debouncedSearch, setDebouncedSearch] = useState("");
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
	const [selectedEntry, setSelectedEntry] = useState<AuditLogListItem | null>(
		null,
	);
	const [isExporting, setIsExporting] = useState(false);

	useEffect(() => {
		if (isSuperAdmin) {
			setActorId(searchParams.actorId ?? "all");
			setPage(1);
		}
	}, [searchParams.actorId, isSuperAdmin]);

	useEffect(() => {
		const timer = window.setTimeout(() => {
			setDebouncedSearch(searchInput.trim());
			setPage(1);
		}, 300);
		return () => window.clearTimeout(timer);
	}, [searchInput]);

	const effectiveActorId =
		isSuperAdmin && actorId !== "all" ? actorId : undefined;
	const effectiveAction = action !== "all" ? action : undefined;
	const effectivePagePath = pagePath !== "all" ? pagePath : undefined;
	const effectiveIpAddress = ipAddress !== "all" ? ipAddress : undefined;
	const effectiveDevice =
		device !== "all" ? (device as AuditLogDevice) : undefined;

	const { data: actorOptions = [] } = useQuery({
		queryKey: ["settings", "audit-log-actors"],
		queryFn: () => getAuditLogActorsFn(),
		enabled: canView && isSuperAdmin,
	});

	const { data: filterOptions = EMPTY_FILTER_OPTIONS } = useQuery({
		queryKey: ["settings", "audit-log-filter-options"],
		queryFn: () => getAuditLogFilterOptionsFn(),
		enabled: canView,
		staleTime: 60_000,
	});

	const { data, isLoading, isFetching } = useQuery({
		queryKey: [
			"settings",
			"audit-logs",
			page,
			pageSize,
			category,
			effectiveAction ?? "",
			effectivePagePath ?? "",
			effectiveActorId ?? "",
			effectiveIpAddress ?? "",
			effectiveDevice ?? "",
			debouncedSearch,
			fromDate,
			toDate,
		],
		queryFn: () =>
			listAuditLogsFn({
				data: {
					page,
					pageSize,
					category,
					action: effectiveAction,
					pagePath: effectivePagePath,
					actorId: effectiveActorId,
					ipAddress: effectiveIpAddress,
					device: effectiveDevice,
					search: debouncedSearch || undefined,
					from: fromDate || undefined,
					to: toDate || undefined,
				},
			}),
		enabled: canView,
		placeholderData: keepPreviousData,
	});

	const dateTimeFormatter = useMemo(
		() =>
			new Intl.DateTimeFormat(locale, {
				dateStyle: "medium",
				timeStyle: "medium",
			}),
		[locale],
	);

	const appliedFilters = useMemo<AuditLogFilters>(
		() => ({
			category,
			action,
			pagePath,
			actorId,
			ipAddress,
			device,
			fromDate,
			toDate,
		}),
		[category, action, pagePath, actorId, ipAddress, device, fromDate, toDate],
	);

	const activeDrawerFilterCount =
		(category !== "all" ? 1 : 0) +
		(action !== "all" ? 1 : 0) +
		(pagePath !== "all" ? 1 : 0) +
		(isSuperAdmin && actorId !== "all" ? 1 : 0) +
		(ipAddress !== "all" ? 1 : 0) +
		(device !== "all" ? 1 : 0) +
		(fromDate.length > 0 ? 1 : 0) +
		(toDate.length > 0 ? 1 : 0);

	const hasActiveFilters =
		activeDrawerFilterCount > 0 || debouncedSearch.length > 0;

	const columns = useMemo<DataTableColumn<AuditLogListItem>[]>(() => {
		const cols: DataTableColumn<AuditLogListItem>[] = [
			{
				id: "timestamp",
				label: t("auditLogs.columns.timestamp"),
				render: (row) => (
					<span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
						{dateTimeFormatter.format(new Date(row.createdAt))}
					</span>
				),
			},
		];

		if (isSuperAdmin) {
			cols.push({
				id: "actor",
				label: t("auditLogs.columns.actor"),
				render: (row) => (
					<div className="flex flex-col items-center gap-0.5">
						<div className="flex items-center gap-1.5 text-sm font-medium">
							<span>
								{row.actorName ?? row.actorEmail ?? t("auditLogs.systemActor")}
							</span>
							{row.isDeletedActor ? (
								<Badge variant="outline" className="text-[10px]">
									{t("auditLogs.deletedUser")}
								</Badge>
							) : null}
						</div>
						{row.actorEmail && row.actorName ? (
							<span className="text-xs text-muted-foreground">
								{row.actorEmail}
							</span>
						) : null}
					</div>
				),
			});
		}

		cols.push(
			{
				id: "action",
				label: t("auditLogs.columns.action"),
				render: (row) => (
					<Badge
						variant={row.action === "page.viewed" ? "secondary" : "outline"}
						className="font-mono text-xs"
					>
						{row.action}
					</Badge>
				),
			},
			{
				id: "resource",
				label: t("auditLogs.columns.resource"),
				render: (row) => (
					<TruncatedCell
						value={
							row.resourceId
								? `${row.resource}: ${row.resourceId}`
								: row.resource
						}
						maxWidthClass="max-w-[260px] font-mono text-xs text-muted-foreground"
					/>
				),
			},
			{
				id: "ipDevice",
				label: t("auditLogs.columns.ipDevice"),
				render: (row) => (
					<span className="whitespace-nowrap text-xs text-muted-foreground">
						{row.ipAddress ?? "—"} · {parseOsFromUserAgent(row.userAgent, "—")}
					</span>
				),
			},
		);

		return cols;
	}, [t, dateTimeFormatter, isSuperAdmin]);

	if (!canView) {
		return <AccessDenied backTo="/settings/profile" />;
	}

	const items = (data?.items ?? []) as AuditLogListItem[];
	const total = data?.total ?? 0;
	const totalPages = data?.totalPages ?? 1;

	function handleApplyFilters(next: AuditLogFilters) {
		setCategory(next.category);
		setAction(next.action);
		setPagePath(next.pagePath);
		setIpAddress(next.ipAddress);
		setDevice(next.device);
		setFromDate(next.fromDate);
		setToDate(next.toDate);
		setPage(1);
		if (isSuperAdmin && next.actorId !== actorId) {
			setActorId(next.actorId);
			void navigate({
				to: "/settings/audit-logs",
				search: {
					actorId: next.actorId === "all" ? undefined : next.actorId,
				},
				replace: true,
			});
		}
	}

	function handleClearFilters() {
		setCategory("all");
		setAction("all");
		setPagePath("all");
		setIpAddress("all");
		setDevice("all");
		setSearchInput("");
		setDebouncedSearch("");
		setFromDate("");
		setToDate("");
		setPage(1);
		if (isSuperAdmin && actorId !== "all") {
			setActorId("all");
			void navigate({
				to: "/settings/audit-logs",
				search: { actorId: undefined },
				replace: true,
			});
		}
	}

	async function handleExport(format: ExportFormat) {
		if (isExporting) return;
		setIsExporting(true);
		const toastId = toast.loading(t("auditLogs.export.generating"));
		try {
			const result = await exportAuditLogsFn({
				data: {
					format,
					category,
					action: effectiveAction,
					pagePath: effectivePagePath,
					actorId: effectiveActorId,
					ipAddress: effectiveIpAddress,
					device: effectiveDevice,
					search: debouncedSearch || undefined,
					from: fromDate || undefined,
					to: toDate || undefined,
				},
			});
			if (result.items.length === 0) {
				toast.info(t("auditLogs.export.emptyToast"), { id: toastId });
				return;
			}
			const config = buildAuditLogExportConfig({
				rows: result.items,
				generatedBy: result.exportedBy,
				locale,
			});
			await exportData(format, config);
			toast.success(t("auditLogs.export.successToast"), { id: toastId });
		} catch {
			toast.error(t("auditLogs.export.errorToast"), { id: toastId });
		} finally {
			setIsExporting(false);
		}
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
			<DataTableHeader
				title={t("auditLogs.title")}
				subtitle={!isSuperAdmin ? t("auditLogs.ownScopeNotice") : undefined}
				captionId={captionId}
			/>

			<DataTableToolbar
				searchValue={searchInput}
				onSearchChange={(val) => setSearchInput(val)}
				onSearchClear={() => {
					setSearchInput("");
					setDebouncedSearch("");
					setPage(1);
				}}
				searchPlaceholder={t("auditLogs.searchPlaceholder")}
				searchLabel={t("auditLogs.searchPlaceholder")}
				clearSearchLabel={t("auditLogs.clearFilters")}
				leftSlot={
					<Tooltip>
						<TooltipTrigger asChild>
							<Button
								type="button"
								variant="outline"
								size="icon"
								onClick={() => setFilterDrawerOpen(true)}
								aria-label={t("auditLogs.filters.button")}
								className="relative shrink-0"
							>
								<SlidersHorizontal className="size-4" aria-hidden="true" />
								{activeDrawerFilterCount > 0 ? (
									<Badge className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full p-0 text-[10px]">
										{activeDrawerFilterCount}
									</Badge>
								) : null}
							</Button>
						</TooltipTrigger>
						<TooltipContent>{t("auditLogs.filters.button")}</TooltipContent>
					</Tooltip>
				}
				rightSlot={
					canExport ? (
						<ExportDropdownButton
							disabled={total === 0}
							isExporting={isExporting}
							labels={{
								button: t("auditLogs.export.button"),
								pdf: t("auditLogs.export.pdf"),
								excel: t("auditLogs.export.excel"),
							}}
							onExport={(format) => {
								void handleExport(format);
							}}
						/>
					) : undefined
				}
			/>

			<DataTableView
				captionId={captionId}
				caption={t("auditLogs.title")}
				columns={columns}
				rows={items}
				isLoading={isLoading}
				isFetching={isFetching}
				onRowClick={(row) => setSelectedEntry(row)}
				showTopHorizontalScrollbar={false}
				emptyState={
					<Empty className="min-h-72 border-0">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<FileClock className="size-5" aria-hidden="true" />
							</EmptyMedia>
							<EmptyTitle>{t("auditLogs.emptyTitle")}</EmptyTitle>
							<EmptyDescription>
								{t("auditLogs.emptyDescription")}
							</EmptyDescription>
						</EmptyHeader>
						{hasActiveFilters ? (
							<EmptyContent>
								<Button
									type="button"
									variant="outline"
									onClick={handleClearFilters}
								>
									{t("auditLogs.clearFilters")}
								</Button>
							</EmptyContent>
						) : null}
					</Empty>
				}
			/>

			<DataTablePagination
				page={page}
				totalPages={totalPages}
				pageSize={pageSize}
				pageSizes={PAGE_SIZES}
				onPageChange={setPage}
				onPageSizeChange={(val) => {
					setPageSize(val as AuditPageSize);
					setPage(1);
				}}
				labels={{
					rowsPerPage: t("auditLogs.pagination.rowsPerPage"),
					totalRecords: t("auditLogs.pagination.totalRecords", { total }),
					pageOf: t("auditLogs.pagination.pageOf", { page, totalPages }),
				}}
			/>

			{/* Right-Side Filter Drawer */}
			<AuditLogFilterDrawer
				open={filterDrawerOpen}
				onOpenChange={setFilterDrawerOpen}
				appliedFilters={appliedFilters}
				isSuperAdmin={isSuperAdmin}
				actorOptions={actorOptions}
				filterOptions={filterOptions}
				onApply={handleApplyFilters}
			/>

			{/* Detail Drawer */}
			<Sheet
				open={Boolean(selectedEntry)}
				onOpenChange={(open) => {
					if (!open) setSelectedEntry(null);
				}}
			>
				<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
					{selectedEntry ? (
						<>
							<SheetHeader>
								<SheetTitle>{t("auditLogs.detail.title")}</SheetTitle>
								<SheetDescription className="font-mono text-xs">
									{selectedEntry.action}
								</SheetDescription>
							</SheetHeader>

							<div className="mt-6 space-y-4 text-sm">
								<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
									<div>
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.timestamp")}
										</p>
										<p className="font-medium">
											{dateTimeFormatter.format(
												new Date(selectedEntry.createdAt),
											)}
										</p>
									</div>

									<div>
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.actor")}
										</p>
										<p className="font-medium">
											{selectedEntry.actorName ??
												selectedEntry.actorEmail ??
												t("auditLogs.systemActor")}
										</p>
										{selectedEntry.actorEmail && selectedEntry.actorName ? (
											<p className="text-xs text-muted-foreground">
												{selectedEntry.actorEmail}
											</p>
										) : null}
										{selectedEntry.isDeletedActor ? (
											<Badge variant="outline" className="mt-1 text-[10px]">
												{t("auditLogs.deletedUser")}
											</Badge>
										) : null}
									</div>

									<div>
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.role")}
										</p>
										<p className="font-medium">
											{selectedEntry.actorRole ?? "—"}
										</p>
									</div>

									<div>
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.resource")}
										</p>
										<p className="font-mono text-xs font-medium">
											{selectedEntry.resource}
										</p>
									</div>

									<div className="sm:col-span-2">
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.resourceId")}
										</p>
										<div className="flex items-center gap-2">
											<p className="break-all font-mono text-xs">
												{selectedEntry.resourceId ?? "—"}
											</p>
										</div>
									</div>

									<div>
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.ipAddress")}
										</p>
										<p className="font-mono text-xs">
											{selectedEntry.ipAddress ?? "—"}
										</p>
									</div>

									<div>
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.device")}
										</p>
										<p className="text-xs">
											{parseOsFromUserAgent(selectedEntry.userAgent, "—")}
										</p>
									</div>

									<div className="sm:col-span-2">
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.userAgent")}
										</p>
										<p className="break-all font-mono text-xs text-muted-foreground">
											{selectedEntry.userAgent ?? "—"}
										</p>
									</div>
								</div>

								<div>
									<p className="mb-1.5 text-xs text-muted-foreground">
										{t("auditLogs.detail.metadata")}
									</p>
									{selectedEntry.metadata &&
									Object.keys(selectedEntry.metadata).length > 0 ? (
										<pre className="overflow-x-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
											{JSON.stringify(selectedEntry.metadata, null, 2)}
										</pre>
									) : (
										<p className="text-xs text-muted-foreground">
											{t("auditLogs.detail.noMetadata")}
										</p>
									)}
								</div>
							</div>
						</>
					) : null}
				</SheetContent>
			</Sheet>
		</div>
	);
}
