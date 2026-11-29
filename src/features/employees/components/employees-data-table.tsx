import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	ArrowUpRight,
	Columns3,
	MoreVertical,
	Plus,
	Search,
	SlidersHorizontal,
	Trash2,
	Users,
	X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmActionDialog } from "#/components/shared/confirm-action-dialog";
import {
	ExportDropdownButton,
	ExportSubMenu,
} from "#/components/shared/export-menu";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty";
import { Input } from "#/components/ui/input";
import {
	Pagination,
	PaginationContent,
	PaginationEllipsis,
	PaginationItem,
	PaginationLink,
	PaginationNext,
	PaginationPrevious,
} from "#/components/ui/pagination";
import { ScrollArea, ScrollBar } from "#/components/ui/scroll-area";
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
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import {
	EMPLOYEE_COLUMN_CONFIGS,
	type EmployeeColumnId,
	type EmployeeColumnPreferences,
	loadColumnPreferences,
	saveColumnPreferences,
} from "#/features/employees/components/employee-columns";
import { EmployeeDocumentsDrawer } from "#/features/employees/components/employee-documents-drawer";
import { EmployeesColumnsDrawer } from "#/features/employees/components/employees-columns-drawer";
import {
	countActiveEmployeeFilters,
	EMPTY_EMPLOYEE_FILTERS,
	type EmployeeFilterState,
	EmployeesFilterDrawer,
} from "#/features/employees/components/employees-filter-drawer";
import {
	buildEmployeeExportConfig,
	getExportableEmployeeColumnIds,
} from "#/features/employees/export/employee-export-adapter";
import {
	EMPLOYEE_PAGE_SIZES,
	type EmployeeSortColumn,
} from "#/features/employees/schemas";
import {
	deleteEmployeeFn,
	deleteEmployeesBulkFn,
	getEmployeeFilterOptionsFn,
	getEmployeesForExportFn,
	listEmployeesFn,
} from "#/features/employees/server";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";
import { type ExportFormat, exportData } from "#/lib/export";
import type { EmployeeTableItem } from "#/server/services/employee.service";

interface EmployeesDataTableProps {
	isSuperAdmin: boolean;
}

function TruncatedCell({
	value,
	maxWidthClass = "max-w-[180px]",
}: {
	value: string | null | undefined;
	maxWidthClass?: string;
}) {
	if (!value) {
		return <span className="text-muted-foreground">—</span>;
	}
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span className={`block truncate text-sm ${maxWidthClass}`}>
					{value}
				</span>
			</TooltipTrigger>
			<TooltipContent>{value}</TooltipContent>
		</Tooltip>
	);
}

function formatDateValue(value: Date | string | null | undefined): string {
	if (!value) return "—";
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return String(value);
	return date.toISOString().slice(0, 10);
}

function statusBadgeVariant(
	status: EmployeeTableItem["employmentStatus"],
): "default" | "secondary" | "destructive" | "outline" {
	switch (status) {
		case "ACTIVE":
			return "default";
		case "PROBATION":
		case "ON_LEAVE":
			return "secondary";
		case "SUSPENDED":
		case "TERMINATED":
			return "destructive";
	}
}

function getPageNumbers(
	current: number,
	total: number,
): Array<number | "ellipsis"> {
	if (total <= 7) {
		return Array.from({ length: total }, (_, i) => i + 1);
	}
	const pages: Array<number | "ellipsis"> = [1];
	if (current > 3) pages.push("ellipsis");
	const start = Math.max(2, current - 1);
	const end = Math.min(total - 1, current + 1);
	for (let p = start; p <= end; p++) {
		pages.push(p);
	}
	if (current < total - 2) pages.push("ellipsis");
	pages.push(total);
	return pages;
}

export function EmployeesDataTable({ isSuperAdmin }: EmployeesDataTableProps) {
	const t = useTranslations("employees");
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { can } = usePermissions();

	const canCreate = can("employees.create");
	const canEdit = can("employees.edit");
	const canDelete = can("employees.delete");
	const canExport = can("employees.export");

	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState<10 | 20 | 50 | 100>(20);
	const [sortBy, setSortBy] = useState<EmployeeSortColumn>("employeeCode");
	const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
	const [searchInput, setSearchInput] = useState("");
	const [debouncedSearch, setDebouncedSearch] = useState("");
	const [filters, setFilters] = useState<EmployeeFilterState>(
		EMPTY_EMPLOYEE_FILTERS,
	);
	const [selectedIds, setSelectedIds] = useState<string[]>([]);

	const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
	const [columnsDrawerOpen, setColumnsDrawerOpen] = useState(false);
	const [documentsEmployeeId, setDocumentsEmployeeId] = useState<string | null>(
		null,
	);
	const [deleteTarget, setDeleteTarget] = useState<EmployeeTableItem | null>(
		null,
	);
	const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
	const [isExporting, setIsExporting] = useState(false);

	const [columnPrefs, setColumnPrefs] = useState<EmployeeColumnPreferences>(
		() => loadColumnPreferences(isSuperAdmin),
	);

	useEffect(() => {
		const timer = setTimeout(() => {
			setDebouncedSearch(searchInput.trim());
			setPage(1);
		}, 300);
		return () => clearTimeout(timer);
	}, [searchInput]);

	const { data, isLoading } = useQuery({
		queryKey: [
			"employees",
			page,
			pageSize,
			sortBy,
			sortDir,
			debouncedSearch,
			filters,
		],
		queryFn: () =>
			listEmployeesFn({
				data: {
					page,
					pageSize,
					sortBy,
					sortDir,
					search: debouncedSearch,
					organizationIds: isSuperAdmin ? filters.organizationIds : [],
					employeeRoleIds: filters.employeeRoleIds,
					departments: filters.departments,
					employmentStatuses: filters.employmentStatuses,
					employmentTypes: filters.employmentTypes,
					workModes: filters.workModes,
					systemRoles: filters.systemRoles,
				},
			}),
	});

	const { data: filterOptions } = useQuery({
		queryKey: ["employee-filter-options"],
		queryFn: () => getEmployeeFilterOptionsFn(),
	});

	const deleteSingleMutation = useMutation({
		mutationFn: (emp: EmployeeTableItem) =>
			deleteEmployeeFn({
				data: { id: emp.id, organizationId: emp.organizationId },
			}),
		onSuccess: () => {
			toast.success(t("toast.deleted"));
			setDeleteTarget(null);
			setSelectedIds((prev) =>
				deleteTarget ? prev.filter((id) => id !== deleteTarget.id) : prev,
			);
			void queryClient.invalidateQueries({ queryKey: ["employees"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const deleteBulkMutation = useMutation({
		mutationFn: (ids: string[]) => deleteEmployeesBulkFn({ data: { ids } }),
		onSuccess: (res) => {
			toast.success(
				t("toast.bulkDeleted").replace("{count}", String(res.deletedCount)),
			);
			setBulkDeleteOpen(false);
			setSelectedIds([]);
			void queryClient.invalidateQueries({ queryKey: ["employees"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const items = data?.items ?? [];
	const totalCount = data?.totalCount ?? 0;
	const totalPages = data?.totalPages ?? 1;
	const activeFilterCount = countActiveEmployeeFilters(filters, isSuperAdmin);
	const hasActiveQuery = debouncedSearch.length > 0 || activeFilterCount > 0;

	const configMap = useMemo(
		() => new Map(EMPLOYEE_COLUMN_CONFIGS.map((c) => [c.id, c])),
		[],
	);

	const visibleColumns = useMemo(
		() =>
			columnPrefs.order.filter((id) => {
				const cfg = configMap.get(id);
				if (!cfg) return false;
				if (cfg.superAdminOnly && !isSuperAdmin) return false;
				if (id === "actions") return true;
				return !columnPrefs.hidden.includes(id);
			}),
		[columnPrefs, configMap, isSuperAdmin],
	);

	const pageRowIds = useMemo(() => items.map((i) => i.id), [items]);
	const allPageSelected =
		pageRowIds.length > 0 && pageRowIds.every((id) => selectedIds.includes(id));
	const somePageSelected =
		pageRowIds.some((id) => selectedIds.includes(id)) && !allPageSelected;

	function toggleSelectAll() {
		if (allPageSelected) {
			setSelectedIds((prev) => prev.filter((id) => !pageRowIds.includes(id)));
		} else {
			setSelectedIds((prev) => Array.from(new Set([...prev, ...pageRowIds])));
		}
	}

	function toggleSelectRow(id: string) {
		setSelectedIds((prev) =>
			prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
		);
	}

	function handleSort(column: EmployeeSortColumn) {
		if (sortBy === column) {
			setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
		} else {
			setSortBy(column);
			setSortDir("asc");
		}
		setPage(1);
	}

	async function handleExport(
		ids: string[],
		format: ExportFormat,
		source: "table" | "row",
	) {
		if (ids.length === 0 || isExporting) return;
		const exportableCols = getExportableEmployeeColumnIds(
			visibleColumns,
			isSuperAdmin,
		);
		if (exportableCols.length === 0) {
			toast.warning(t("export.noColumnsWarning"));
			return;
		}
		setIsExporting(true);
		try {
			const res = await getEmployeesForExportFn({
				data: { ids, format, source },
			});
			const config = buildEmployeeExportConfig({
				rows: res.items,
				visibleColumnIds: visibleColumns,
				isSuperAdmin,
				generatedBy: res.exportedBy,
			});
			await exportData(format, config);
			toast.success(t("export.successToast"));
		} catch (err) {
			toast.error(err instanceof Error ? err.message : t("export.errorToast"));
		} finally {
			setIsExporting(false);
		}
	}

	function renderSortIcon(column: EmployeeSortColumn) {
		if (sortBy !== column) {
			return <ArrowUpDown className="size-3.5 text-muted-foreground/60" />;
		}
		return sortDir === "asc" ? (
			<ArrowUp className="size-3.5 text-foreground" />
		) : (
			<ArrowDown className="size-3.5 text-foreground" />
		);
	}

	function renderCell(
		row: EmployeeTableItem,
		colId: EmployeeColumnId,
	): ReactNode {
		switch (colId) {
			case "actions":
				return (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={t("actions.rowActions")}
							>
								<MoreVertical className="size-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start">
							<DropdownMenuItem
								onClick={() =>
									void navigate({
										to: "/employees/$employeeId",
										params: { employeeId: row.id },
									})
								}
							>
								{t("actions.view")}
							</DropdownMenuItem>
							{canEdit ? (
								<DropdownMenuItem
									onClick={() =>
										void navigate({
											to: "/employees/$employeeId",
											params: { employeeId: row.id },
											search: { mode: "edit" },
										})
									}
								>
									{t("actions.edit")}
								</DropdownMenuItem>
							) : null}
							{canExport ? (
								<ExportSubMenu
									labels={{
										button: t("export.button"),
										pdf: t("export.pdf"),
										excel: t("export.excel"),
									}}
									disabled={isExporting}
									onExport={(format) =>
										void handleExport([row.id], format, "row")
									}
								/>
							) : null}
							{canDelete ? (
								<DropdownMenuItem
									className="text-destructive focus:text-destructive"
									onClick={() => setDeleteTarget(row)}
								>
									{t("actions.delete")}
								</DropdownMenuItem>
							) : null}
						</DropdownMenuContent>
					</DropdownMenu>
				);
			case "employeeCode":
				return (
					<span className="text-sm font-medium tabular-nums">
						{row.employeeCode}
					</span>
				);
			case "employee": {
				const fullName = `${row.firstName} ${row.lastName}`.trim();
				const initials =
					`${row.firstName[0] ?? ""}${row.lastName[0] ?? ""}`.toUpperCase();
				return (
					<div className="flex items-center gap-2.5">
						<Avatar className="size-7">
							{row.avatarUrl ? (
								<AvatarImage src={row.avatarUrl} alt={fullName} />
							) : null}
							<AvatarFallback className="text-xs">{initials}</AvatarFallback>
						</Avatar>
						<TruncatedCell value={fullName} maxWidthClass="max-w-[160px]" />
					</div>
				);
			}
			case "organizationName":
				return <TruncatedCell value={row.organizationName} />;
			case "workEmail":
				return (
					<TruncatedCell value={row.workEmail} maxWidthClass="max-w-[200px]" />
				);
			case "primaryPhone":
				return (
					<div className="text-center text-sm tabular-nums">
						{row.primaryPhone}
					</div>
				);
			case "employeeRoleName":
				return (
					<div className="text-center text-sm">{row.employeeRoleName}</div>
				);
			case "systemRole":
				return (
					<div className="text-center">
						{row.systemRole ? (
							<Badge variant="outline" className="text-xs">
								{t(`enums.systemRole.${row.systemRole}`)}
							</Badge>
						) : (
							<span className="text-muted-foreground">—</span>
						)}
					</div>
				);
			case "department":
				return (
					<div className="flex justify-center">
						<TruncatedCell value={row.department} />
					</div>
				);
			case "jobTitle":
				return <TruncatedCell value={row.jobTitle} />;
			case "managerFullName":
				return (
					<div className="flex justify-center">
						<TruncatedCell value={row.managerFullName} />
					</div>
				);
			case "employmentType":
				return (
					<div className="text-center text-sm">
						{t(`enums.employmentType.${row.employmentType}`)}
					</div>
				);
			case "workMode":
				return (
					<div className="text-center text-sm">
						{t(`enums.workMode.${row.workMode}`)}
					</div>
				);
			case "employmentStatus":
				return (
					<div className="text-center">
						<Badge variant={statusBadgeVariant(row.employmentStatus)}>
							{t(`enums.employmentStatus.${row.employmentStatus}`)}
						</Badge>
					</div>
				);
			case "hireDate":
				return (
					<div className="text-center text-sm tabular-nums">{row.hireDate}</div>
				);
			case "workLocation":
				return (
					<div className="flex justify-center">
						<TruncatedCell value={row.workLocation} />
					</div>
				);
			case "weeklyHoursTarget":
				return (
					<div className="text-center text-sm tabular-nums">
						{row.weeklyHoursTarget}h
					</div>
				);
			case "attachmentCount":
				return (
					<div className="flex items-center justify-center gap-1 text-sm">
						{row.attachmentCount === 0 ? (
							<span className="text-muted-foreground">—</span>
						) : (
							<>
								<span className="tabular-nums">
									{row.attachmentCount === 1
										? t("documents.singleFile")
										: t("documents.multipleFiles").replace(
												"{count}",
												String(row.attachmentCount),
											)}
								</span>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="size-6"
									aria-label={t("documents.openDrawer")}
									onClick={() => setDocumentsEmployeeId(row.id)}
								>
									<ArrowUpRight className="size-3.5" />
								</Button>
							</>
						)}
					</div>
				);
			case "createdAt":
				return (
					<div className="text-center text-sm tabular-nums">
						{formatDateValue(row.createdAt)}
					</div>
				);
			case "updatedAt":
				return (
					<div className="text-center text-sm tabular-nums">
						{formatDateValue(row.updatedAt)}
					</div>
				);
			default:
				return null;
		}
	}

	const rangeFrom = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
	const rangeTo = Math.min(page * pageSize, totalCount);

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden py-3">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
				{canCreate ? (
					<Button asChild>
						<Link to="/employees/new">
							<Plus className="mr-2 size-4" />
							{t("addEmployee")}
						</Link>
					</Button>
				) : null}
			</div>

			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
					<div className="relative flex-1">
						<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
						<Input
							value={searchInput}
							onChange={(e) => setSearchInput(e.target.value)}
							placeholder={t("searchPlaceholder")}
							className="pr-8 pl-9 text-sm"
						/>
						{searchInput.length > 0 ? (
							<button
								type="button"
								aria-label={t("actions.clearSearch")}
								onClick={() => setSearchInput("")}
								className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
							>
								<X className="size-4" />
							</button>
						) : null}
					</div>

					<Tooltip>
						<TooltipTrigger asChild>
							<Button
								type="button"
								variant="outline"
								size="icon"
								className="relative shrink-0"
								aria-label={t("filters.tooltip")}
								onClick={() => setFilterDrawerOpen(true)}
							>
								<SlidersHorizontal className="size-4" />
								{activeFilterCount > 0 ? (
									<Badge className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full p-0 text-[10px]">
										{activeFilterCount}
									</Badge>
								) : null}
							</Button>
						</TooltipTrigger>
						<TooltipContent>{t("filters.tooltip")}</TooltipContent>
					</Tooltip>
				</div>

				<div className="flex items-center gap-2">
					{canExport ? (
						<ExportDropdownButton
							labels={{
								button:
									selectedIds.length > 0
										? t("export.buttonCount").replace(
												"{count}",
												String(selectedIds.length),
											)
										: t("export.button"),
								pdf: t("export.pdf"),
								excel: t("export.excel"),
							}}
							disabled={selectedIds.length === 0}
							isExporting={isExporting}
							onExport={(format) =>
								void handleExport(selectedIds, format, "table")
							}
						/>
					) : null}
					<Button
						type="button"
						variant="outline"
						onClick={() => setColumnsDrawerOpen(true)}
					>
						<Columns3 className="mr-2 size-4" />
						{t("customColumns.button")}
					</Button>
					{canDelete ? (
						<Button
							type="button"
							variant="destructive"
							disabled={selectedIds.length === 0}
							onClick={() => setBulkDeleteOpen(true)}
						>
							<Trash2 className="mr-2 size-4" />
							{selectedIds.length > 0
								? t("actions.deleteCount").replace(
										"{count}",
										String(selectedIds.length),
									)
								: t("actions.delete")}
						</Button>
					) : null}
				</div>
			</div>

			<div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
				{isLoading ? (
					<div className="space-y-2 p-4">
						{["s1", "s2", "s3", "s4", "s5", "s6"].map((skKey) => (
							<Skeleton key={skKey} className="h-10 w-full" />
						))}
					</div>
				) : items.length === 0 ? (
					<Empty className="my-auto border-0">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<Users className="size-5" />
							</EmptyMedia>
							<EmptyTitle>
								{hasActiveQuery ? t("emptyFiltered") : t("empty")}
							</EmptyTitle>
							<EmptyDescription>
								{hasActiveQuery
									? t("emptyFilteredDescription")
									: t("emptyDescription")}
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							{hasActiveQuery ? (
								<Button
									type="button"
									variant="outline"
									onClick={() => {
										setSearchInput("");
										setDebouncedSearch("");
										setFilters(EMPTY_EMPLOYEE_FILTERS);
										setPage(1);
									}}
								>
									{t("clearFilters")}
								</Button>
							) : canCreate ? (
								<Button asChild>
									<Link to="/employees/new">
										<Plus className="mr-2 size-4" />
										{t("addEmployee")}
									</Link>
								</Button>
							) : null}
						</EmptyContent>
					</Empty>
				) : (
					<ScrollArea className="min-h-0 flex-1">
						<ScrollBar orientation="horizontal" className="top-0 bottom-auto" />
						<Table>
							<TableHeader className="sticky top-0 z-10 bg-background">
								<TableRow>
									<TableHead className="w-10 text-center">
										<Checkbox
											checked={
												allPageSelected
													? true
													: somePageSelected
														? "indeterminate"
														: false
											}
											onCheckedChange={toggleSelectAll}
											aria-label={t("actions.selectAll")}
										/>
									</TableHead>
									{visibleColumns.map((colId) => {
										const cfg = configMap.get(colId);
										if (!cfg) return null;
										return (
											<TableHead key={colId} className="whitespace-nowrap">
												{cfg.sortable ? (
													<button
														type="button"
														onClick={() =>
															handleSort(colId as EmployeeSortColumn)
														}
														className="flex w-full items-center justify-center gap-1.5 text-sm font-medium"
													>
														<span>
															{t(cfg.labelKey as Parameters<typeof t>[0])}
														</span>
														{renderSortIcon(colId as EmployeeSortColumn)}
													</button>
												) : (
													<div className="text-center text-sm font-medium">
														{t(cfg.labelKey as Parameters<typeof t>[0])}
													</div>
												)}
											</TableHead>
										);
									})}
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map((row) => (
									<TableRow key={row.id}>
										<TableCell className="w-10 text-center">
											<Checkbox
												checked={selectedIds.includes(row.id)}
												onCheckedChange={() => toggleSelectRow(row.id)}
												aria-label={t("actions.selectRow")}
											/>
										</TableCell>
										{visibleColumns.map((colId) => (
											<TableCell key={colId} className="whitespace-nowrap">
												{renderCell(row, colId)}
											</TableCell>
										))}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</ScrollArea>
				)}
			</div>

			<div className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-center gap-4 text-sm text-muted-foreground tabular-nums">
					<span>
						{totalCount === 0
							? t("pagination.emptyRange")
							: t("pagination.range")
									.replace("{from}", String(rangeFrom))
									.replace("{to}", String(rangeTo))
									.replace("{total}", String(totalCount))}
					</span>
					<div className="flex items-center gap-2">
						<span>{t("pagination.rowsPerPage")}</span>
						<Select
							value={String(pageSize)}
							onValueChange={(v) => {
								setPageSize(Number(v) as 10 | 20 | 50 | 100);
								setPage(1);
							}}
						>
							<SelectTrigger className="h-8 w-[72px] text-sm tabular-nums">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{EMPLOYEE_PAGE_SIZES.map((size) => (
									<SelectItem key={size} value={String(size)}>
										{size}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>

				<div className="flex items-center gap-4">
					<span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
						{t("pagination.pageOf")
							.replace("{page}", String(page))
							.replace("{totalPages}", String(totalPages))}
					</span>
					<Pagination className="mx-0 w-auto">
						<PaginationContent>
							<PaginationItem>
								<PaginationPrevious
									href="#"
									aria-disabled={page <= 1}
									className={
										page <= 1 ? "pointer-events-none opacity-50" : undefined
									}
									onClick={(e) => {
										e.preventDefault();
										if (page > 1) setPage(page - 1);
									}}
								/>
							</PaginationItem>
							{getPageNumbers(page, totalPages).map((p, idx) =>
								p === "ellipsis" ? (
									<PaginationItem key={idx < 3 ? "el-start" : "el-end"}>
										<PaginationEllipsis />
									</PaginationItem>
								) : (
									<PaginationItem key={p}>
										<PaginationLink
											href="#"
											isActive={p === page}
											onClick={(e) => {
												e.preventDefault();
												setPage(p);
											}}
										>
											{p}
										</PaginationLink>
									</PaginationItem>
								),
							)}
							<PaginationItem>
								<PaginationNext
									href="#"
									aria-disabled={page >= totalPages}
									className={
										page >= totalPages
											? "pointer-events-none opacity-50"
											: undefined
									}
									onClick={(e) => {
										e.preventDefault();
										if (page < totalPages) setPage(page + 1);
									}}
								/>
							</PaginationItem>
						</PaginationContent>
					</Pagination>
				</div>
			</div>

			<EmployeesFilterDrawer
				open={filterDrawerOpen}
				onOpenChange={setFilterDrawerOpen}
				isSuperAdmin={isSuperAdmin}
				value={filters}
				options={filterOptions}
				onApply={(next) => {
					setFilters(next);
					setPage(1);
				}}
			/>

			<EmployeesColumnsDrawer
				open={columnsDrawerOpen}
				onOpenChange={setColumnsDrawerOpen}
				isSuperAdmin={isSuperAdmin}
				value={columnPrefs}
				onApply={(next) => {
					setColumnPrefs(next);
					saveColumnPreferences(next);
				}}
			/>

			<EmployeeDocumentsDrawer
				employeeId={documentsEmployeeId}
				onOpenChange={(open) => {
					if (!open) setDocumentsEmployeeId(null);
				}}
			/>

			<ConfirmActionDialog
				open={Boolean(deleteTarget)}
				onOpenChange={(open) => {
					if (!open) setDeleteTarget(null);
				}}
				title={t("deleteDialog.singleTitle")}
				description={
					deleteTarget
						? t("deleteDialog.singleDescription")
								.replace(
									"{name}",
									`${deleteTarget.firstName} ${deleteTarget.lastName}`.trim(),
								)
								.replace("{code}", deleteTarget.employeeCode)
						: ""
				}
				confirmLabel={t("deleteDialog.confirm")}
				cancelLabel={t("actions.cancel")}
				confirmVariant="destructive"
				loading={deleteSingleMutation.isPending}
				onConfirm={() => {
					if (deleteTarget) {
						deleteSingleMutation.mutate(deleteTarget);
					}
				}}
			/>

			<ConfirmActionDialog
				open={bulkDeleteOpen}
				onOpenChange={setBulkDeleteOpen}
				title={t("deleteDialog.bulkTitle")}
				description={t("deleteDialog.bulkDescription").replace(
					"{count}",
					String(selectedIds.length),
				)}
				confirmLabel={t("deleteDialog.confirm")}
				cancelLabel={t("actions.cancel")}
				confirmVariant="destructive"
				loading={deleteBulkMutation.isPending}
				onConfirm={() => {
					deleteBulkMutation.mutate(selectedIds);
				}}
			/>
		</div>
	);
}
