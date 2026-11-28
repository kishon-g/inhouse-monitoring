import { Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";

interface DataTableToolbarProps {
	searchValue: string;
	onSearchChange: (value: string) => void;
	onSearchClear?: () => void;
	searchPlaceholder: string;
	searchLabel: string;
	clearSearchLabel: string;
	leftSlot?: ReactNode;
	rightSlot?: ReactNode;
}

export function DataTableToolbar({
	searchValue,
	onSearchChange,
	onSearchClear,
	searchPlaceholder,
	searchLabel,
	clearSearchLabel,
	leftSlot,
	rightSlot,
}: DataTableToolbarProps) {
	return (
		<div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
			<div className="flex min-w-0 flex-1 items-center gap-2">
				<search className="relative w-full max-w-sm">
					<Search
						className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden="true"
					/>
					<Input
						type="search"
						value={searchValue}
						onChange={(e) => onSearchChange(e.target.value)}
						placeholder={searchPlaceholder}
						aria-label={searchLabel}
						className="pr-8 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
					/>
					{searchValue.length > 0 ? (
						<Button
							type="button"
							variant="ghost"
							size="icon"
							onClick={() => {
								if (onSearchClear) {
									onSearchClear();
								} else {
									onSearchChange("");
								}
							}}
							aria-label={clearSearchLabel}
							className="absolute top-1/2 right-1 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
						>
							<X className="size-3.5" aria-hidden="true" />
						</Button>
					) : null}
				</search>
				{leftSlot}
			</div>

			{rightSlot ? (
				<div className="flex shrink-0 flex-wrap items-center gap-2">
					{rightSlot}
				</div>
			) : null}
		</div>
	);
}
