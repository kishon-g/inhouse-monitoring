import { AnimatedThemeToggler } from "#/components/ui/animated-theme-toggler";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { useTranslations } from "#/i18n";
import { cn } from "#/lib/utils";

interface ThemeToggleProps {
	className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
	const tDashboard = useTranslations("dashboard");
	const label = tDashboard("topbar.toggleTheme");

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span className="inline-flex">
					<AnimatedThemeToggler
						aria-label={label}
						className={cn(
							"inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-4",
							className,
						)}
					/>
				</span>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}
