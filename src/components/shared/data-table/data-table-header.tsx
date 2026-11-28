import type { ReactNode } from "react";

interface DataTableHeaderProps {
	title: string;
	subtitle?: string;
	captionId?: string;
	icon?: ReactNode;
	actions?: ReactNode;
}

export function DataTableHeader({
	title,
	subtitle,
	captionId,
	icon,
	actions,
}: DataTableHeaderProps) {
	return (
		<div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					{icon}
					<h1 id={captionId} className="text-2xl font-semibold text-foreground">
						{title}
					</h1>
				</div>
				{subtitle ? (
					<p className="text-sm text-muted-foreground">{subtitle}</p>
				) : null}
			</div>
			{actions ? (
				<div className="flex shrink-0 items-center gap-2">{actions}</div>
			) : null}
		</div>
	);
}
