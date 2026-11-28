import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { Checkbox } from "#/components/ui/checkbox";
import { ScrollArea, ScrollBar } from "#/components/ui/scroll-area";
import { Skeleton } from "#/components/ui/skeleton";
import {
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

const SKELETON_ROW_KEYS = [
	"s1",
	"s2",
	"s3",
	"s4",
	"s5",
	"s6",
	"s7",
	"s8",
	"s9",
	"s10",
] as const;

export interface DataTableColumn<T, TId extends string = string> {
	id: TId;
	label: string;
	sortable?: boolean;
	render: (item: T) => ReactNode;
}

export interface DataTableSelectionConfig<T> {
	show: boolean;
	selectedIds: readonly string[];
	allVisibleSelected: boolean;
	someVisibleSelected: boolean;
	onToggleAll: (checked: boolean) => void;
	onToggleRow: (id: string, checked: boolean) => void;
	selectAllLabel: string;
	getSelectRowLabel: (item: T) => string;
}

interface DataTableViewProps<T extends { id: string }, TId extends string> {
	captionId: string;
	caption: string;
	columns: readonly DataTableColumn<T, TId>[];
	rows: readonly T[];
	isLoading: boolean;
	isFetching?: boolean;
	emptyState: ReactNode;
	sortBy?: string;
	sortDir?: "asc" | "desc";
	onSort?: (columnId: TId, columnLabel: string) => void;
	selection?: DataTableSelectionConfig<T>;
	onRowClick?: (item: T) => void;
	showTopHorizontalScrollbar?: boolean;
}

export function TruncatedCell({
	value,
	maxWidthClass = "max-w-[200px]",
	centered = true,
}: {
	value: string | null | undefined;
	maxWidthClass?: string;
	centered?: boolean;
}) {
	if (!value || value.trim().length === 0) {
		return <span className="text-muted-foreground">—</span>;
	}

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span
					className={`block truncate ${maxWidthClass} ${centered ? "mx-auto text-center" : ""}`}
				>
					{value}
				</span>
			</TooltipTrigger>
			<TooltipContent
				side="top"
				className="max-w-sm break-words whitespace-normal"
			>
				{value}
			</TooltipContent>
		</Tooltip>
	);
}

export function DataTableView<
	T extends { id: string },
	TId extends string = string,
>({
	captionId,
	caption,
	columns,
	rows,
	isLoading,
	isFetching = false,
	emptyState,
	sortBy,
	sortDir,
	onSort,
	selection,
	onRowClick,
	showTopHorizontalScrollbar = true,
}: DataTableViewProps<T, TId>) {
	const showSelectionColumn = Boolean(selection?.show);
	const selectedSet = useMemo(
		() => new Set(selection?.selectedIds ?? []),
		[selection?.selectedIds],
	);

	return (
		<section
			// biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard-scrollable table region per WAI-ARIA responsive table guidance
			tabIndex={0}
			aria-labelledby={captionId}
			className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
		>
			{!isLoading && rows.length === 0 ? (
				emptyState
			) : (
				<ScrollArea className="h-full w-full">
					<table
						data-slot="table"
						className={`${showTopHorizontalScrollbar ? "mt-2.5 " : ""}w-max min-w-full caption-bottom text-sm`}
					>
						<caption className="sr-only">{caption}</caption>
						<TableHeader
							className={`sticky ${showTopHorizontalScrollbar ? "top-2.5" : "top-0"} z-10 bg-muted/95 backdrop-blur-sm`}
						>
							<TableRow>
								{showSelectionColumn && selection ? (
									<TableHead scope="col" className="w-12 px-4 text-center">
										<Checkbox
											checked={
												selection.allVisibleSelected
													? true
													: selection.someVisibleSelected
														? "indeterminate"
														: false
											}
											onCheckedChange={(checked) =>
												selection.onToggleAll(checked === true)
											}
											aria-label={selection.selectAllLabel}
											disabled={isLoading || rows.length === 0}
										/>
									</TableHead>
								) : null}
								{columns.map((col) => {
									const isSortable = Boolean(col.sortable && onSort);
									const isSorted = isSortable && sortBy === col.id;

									return (
										<TableHead
											key={col.id}
											scope="col"
											aria-sort={
												isSorted
													? sortDir === "asc"
														? "ascending"
														: "descending"
													: undefined
											}
											className={isSortable ? "p-0" : "px-5 text-center"}
										>
											{isSortable && onSort ? (
												<button
													type="button"
													onClick={() => onSort(col.id, col.label)}
													className="flex h-11 w-full items-center justify-between gap-2 px-5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
												>
													<span
														className="size-3.5 shrink-0"
														aria-hidden="true"
													/>
													<span className="flex-1 text-center">
														{col.label}
													</span>
													{isSorted ? (
														sortDir === "asc" ? (
															<ArrowUp
																className="size-3.5 shrink-0 text-foreground"
																aria-hidden="true"
															/>
														) : (
															<ArrowDown
																className="size-3.5 shrink-0 text-foreground"
																aria-hidden="true"
															/>
														)
													) : (
														<ArrowUpDown
															className="size-3.5 shrink-0 opacity-40"
															aria-hidden="true"
														/>
													)}
												</button>
											) : (
												<span className="block w-full text-center text-sm font-medium text-muted-foreground">
													{col.label}
												</span>
											)}
										</TableHead>
									);
								})}
							</TableRow>
						</TableHeader>
						<TableBody className={isFetching && !isLoading ? "opacity-60" : ""}>
							{isLoading
								? SKELETON_ROW_KEYS.map((rowKey) => (
										<TableRow key={rowKey}>
											{showSelectionColumn ? (
												<TableCell className="w-12 px-4 py-2.5 text-center">
													<Skeleton className="mx-auto size-4" />
												</TableCell>
											) : null}
											{columns.map((col) => (
												<TableCell
													key={`${rowKey}-${col.id}`}
													className="px-5 py-2.5 text-center"
												>
													<Skeleton className="mx-auto h-4 w-24" />
												</TableCell>
											))}
										</TableRow>
									))
								: rows.map((item) => {
										const isSelected = selectedSet.has(item.id);
										return (
											<TableRow
												key={item.id}
												data-state={isSelected ? "selected" : undefined}
												onClick={
													onRowClick ? () => onRowClick(item) : undefined
												}
												className={
													onRowClick
														? "cursor-pointer hover:bg-muted/50"
														: undefined
												}
											>
												{showSelectionColumn && selection ? (
													<TableCell
														className="w-12 px-4 py-2 text-center"
														onClick={(e) => e.stopPropagation()}
													>
														<Checkbox
															checked={isSelected}
															onCheckedChange={(checked) =>
																selection.onToggleRow(item.id, checked === true)
															}
															aria-label={selection.getSelectRowLabel(item)}
														/>
													</TableCell>
												) : null}
												{columns.map((col) => (
													<TableCell
														key={`${item.id}-${col.id}`}
														className="px-5 py-2 text-center text-sm"
													>
														{col.render(item)}
													</TableCell>
												))}
											</TableRow>
										);
									})}
						</TableBody>
					</table>
					{showTopHorizontalScrollbar ? (
						<ScrollBar
							orientation="horizontal"
							className="top-0! bottom-auto! z-20 border-t-0 border-b border-b-transparent bg-card/90"
						/>
					) : null}
				</ScrollArea>
			)}
		</section>
	);
}
