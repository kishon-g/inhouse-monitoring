import {
	ChevronDown,
	Download,
	FileSpreadsheet,
	FileText,
	Loader2,
} from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import type { ExportFormat } from "#/lib/export/types";

export interface ExportMenuLabels {
	button: string;
	pdf: string;
	excel: string;
}

interface ExportDropdownButtonProps {
	labels: ExportMenuLabels;
	onExport: (format: ExportFormat) => void;
	disabled?: boolean;
	isExporting?: boolean;
	align?: "start" | "center" | "end";
	className?: string;
}

export function ExportDropdownButton({
	labels,
	onExport,
	disabled = false,
	isExporting = false,
	align = "end",
	className,
}: ExportDropdownButtonProps) {
	const isDisabled = disabled || isExporting;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isDisabled}
					className={className ? `shrink-0 ${className}` : "shrink-0"}
				>
					{isExporting ? (
						<Loader2 className="size-4 animate-spin" aria-hidden="true" />
					) : (
						<Download className="size-4" aria-hidden="true" />
					)}
					<span>{labels.button}</span>
					<ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} className="w-40">
				<DropdownMenuItem
					disabled={isExporting}
					onSelect={() => onExport("pdf")}
				>
					<FileText className="size-4" aria-hidden="true" />
					<span>{labels.pdf}</span>
				</DropdownMenuItem>
				<DropdownMenuItem
					disabled={isExporting}
					onSelect={() => onExport("xlsx")}
				>
					<FileSpreadsheet className="size-4" aria-hidden="true" />
					<span>{labels.excel}</span>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

interface ExportSubMenuProps {
	labels: ExportMenuLabels;
	onExport: (format: ExportFormat) => void;
	disabled?: boolean;
}

export function ExportSubMenu({
	labels,
	onExport,
	disabled = false,
}: ExportSubMenuProps) {
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger disabled={disabled}>
				<Download className="size-3.5" aria-hidden="true" />
				<span>{labels.button}</span>
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent className="w-36">
				<DropdownMenuItem disabled={disabled} onSelect={() => onExport("pdf")}>
					<FileText className="size-3.5" aria-hidden="true" />
					<span>{labels.pdf}</span>
				</DropdownMenuItem>
				<DropdownMenuItem disabled={disabled} onSelect={() => onExport("xlsx")}>
					<FileSpreadsheet className="size-3.5" aria-hidden="true" />
					<span>{labels.excel}</span>
				</DropdownMenuItem>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}
