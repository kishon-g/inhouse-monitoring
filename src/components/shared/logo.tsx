import { SquareActivity } from "lucide-react";
import { useTranslations } from "#/i18n";
import { cn } from "#/lib/utils";

export type LogoSize = "xs" | "sm" | "default" | "lg" | "xl" | number;

const LOGO_SIZE_STYLES: Record<
	Exclude<LogoSize, number>,
	{ container: string; icon: string; text: string }
> = {
	xs: { container: "gap-1.5", icon: "size-3.5", text: "text-xs" },
	sm: { container: "gap-1.5", icon: "size-4", text: "text-sm" },
	default: { container: "gap-2", icon: "size-4", text: "text-sm" },
	lg: { container: "gap-2.5", icon: "size-5", text: "text-base" },
	xl: { container: "gap-3", icon: "size-6", text: "text-lg" },
};

interface LogoProps {
	size?: LogoSize;
	className?: string;
	iconClassName?: string;
	textClassName?: string;
}

export function Logo({
	size = "default",
	className,
	iconClassName,
	textClassName,
}: LogoProps) {
	const tCommon = useTranslations("common");

	if (typeof size === "number") {
		const fontSize = Math.round(size * 0.875);
		const gap = Math.max(4, Math.round(size * 0.5));

		return (
			<div
				className={cn("flex items-center", className)}
				style={{ gap: `${gap}px` }}
			>
				<SquareActivity
					className={cn("shrink-0", iconClassName)}
					style={{ width: `${size}px`, height: `${size}px` }}
					aria-hidden="true"
				/>
				<p
					className={cn("font-semibold text-foreground", textClassName)}
					style={{ fontSize: `${fontSize}px`, lineHeight: 1.25 }}
				>
					{tCommon("brand")}
				</p>
			</div>
		);
	}

	const styles = LOGO_SIZE_STYLES[size];

	return (
		<div className={cn("flex items-center", styles.container, className)}>
			<SquareActivity
				className={cn("shrink-0", styles.icon, iconClassName)}
				aria-hidden="true"
			/>
			<p
				className={cn(
					"font-semibold text-foreground",
					styles.text,
					textClassName,
				)}
			>
				{tCommon("brand")}
			</p>
		</div>
	);
}
