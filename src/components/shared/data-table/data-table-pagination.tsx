import { useMemo } from "react";
import {
	Pagination,
	PaginationContent,
	PaginationEllipsis,
	PaginationItem,
	PaginationLink,
	PaginationNext,
	PaginationPrevious,
} from "#/components/ui/pagination";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";

type PaginationEntry =
	| { type: "page"; value: number; key: string }
	| { type: "ellipsis"; key: string };

function buildPageNumbers(
	currentPage: number,
	totalPages: number,
): PaginationEntry[] {
	if (totalPages <= 7) {
		return Array.from({ length: totalPages }, (_, i) => ({
			type: "page" as const,
			value: i + 1,
			key: `page-${i + 1}`,
		}));
	}
	const pages: PaginationEntry[] = [{ type: "page", value: 1, key: "page-1" }];
	const start = Math.max(2, currentPage - 1);
	const end = Math.min(totalPages - 1, currentPage + 1);

	if (start > 2) pages.push({ type: "ellipsis", key: "ellipsis-start" });
	for (let p = start; p <= end; p++) {
		pages.push({ type: "page", value: p, key: `page-${p}` });
	}
	if (end < totalPages - 1) {
		pages.push({ type: "ellipsis", key: "ellipsis-end" });
	}
	pages.push({
		type: "page",
		value: totalPages,
		key: `page-${totalPages}`,
	});
	return pages;
}

interface DataTablePaginationProps {
	page: number;
	totalPages: number;
	pageSize: number;
	pageSizes: readonly number[];
	onPageChange: (page: number) => void;
	onPageSizeChange: (pageSize: number) => void;
	labels: {
		rowsPerPage: string;
		totalRecords: string;
		pageOf: string;
	};
}

export function DataTablePagination({
	page,
	totalPages,
	pageSize,
	pageSizes,
	onPageChange,
	onPageSizeChange,
	labels,
}: DataTablePaginationProps) {
	const pageNumbers = useMemo(
		() => buildPageNumbers(page, totalPages),
		[page, totalPages],
	);

	return (
		<div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-border pt-3">
			<div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
				<div className="flex items-center gap-2">
					<span>{labels.rowsPerPage}</span>
					<Select
						value={String(pageSize)}
						onValueChange={(val) => onPageSizeChange(Number(val))}
					>
						<SelectTrigger className="h-9 w-[76px] text-sm">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{pageSizes.map((size) => (
								<SelectItem key={size} value={String(size)}>
									{size}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<span className="tabular-nums">{labels.totalRecords}</span>
			</div>

			<div className="flex flex-wrap items-center gap-4">
				<span className="text-sm text-muted-foreground tabular-nums">
					{labels.pageOf}
				</span>

				<Pagination className="mx-0 w-auto justify-end">
					<PaginationContent>
						<PaginationItem>
							<PaginationPrevious
								href="#previous-page"
								onClick={(e) => {
									e.preventDefault();
									if (page > 1) onPageChange(page - 1);
								}}
								aria-disabled={page <= 1}
								className={page <= 1 ? "pointer-events-none opacity-50" : ""}
							/>
						</PaginationItem>

						{pageNumbers.map((entry) => (
							<PaginationItem key={entry.key}>
								{entry.type === "ellipsis" ? (
									<PaginationEllipsis />
								) : (
									<PaginationLink
										href={`#page-${entry.value}`}
										isActive={entry.value === page}
										onClick={(e) => {
											e.preventDefault();
											onPageChange(entry.value);
										}}
										className="tabular-nums"
									>
										{entry.value}
									</PaginationLink>
								)}
							</PaginationItem>
						))}

						<PaginationItem>
							<PaginationNext
								href="#next-page"
								onClick={(e) => {
									e.preventDefault();
									if (page < totalPages) onPageChange(page + 1);
								}}
								aria-disabled={page >= totalPages}
								className={
									page >= totalPages ? "pointer-events-none opacity-50" : ""
								}
							/>
						</PaginationItem>
					</PaginationContent>
				</Pagination>
			</div>
		</div>
	);
}
