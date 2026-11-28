import { BookOpenText, Headset, HelpCircle, Menu } from "lucide-react";
import { useState } from "react";
import { UserAvatarMenu } from "#/components/layout/user-avatar-menu";
import { LanguageSwitcher } from "#/components/shared/language-switcher";
import { ThemeToggle } from "#/components/shared/theme-toggle";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import type { UserRole } from "#/db/schema";
import { SupportDialog } from "#/features/support/components/support-dialog";
import { useTranslations } from "#/i18n";
import { APP_NAME, APP_VERSION } from "#/lib/app-info";

interface AppTopbarProps {
	user: {
		name: string;
		email: string;
		image?: string | null;
		role: UserRole;
	};
	onOpenMobileNav: () => void;
}

export function AppTopbar({ user, onOpenMobileNav }: AppTopbarProps) {
	const t = useTranslations("dashboard");
	const [supportOpen, setSupportOpen] = useState(false);

	return (
		<header className="sticky top-0 z-30 border-b bg-background dark:border-sidebar-border dark:bg-sidebar">
			<div className="flex h-14 items-center justify-between gap-2 px-4 sm:px-6">
				{/* Left: Mobile drawer trigger + Application name with version */}
				<div className="flex min-w-0 items-center gap-2">
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-8 md:hidden"
						onClick={onOpenMobileNav}
						aria-label={t("nav.openMenu")}
					>
						<Menu className="size-4" aria-hidden="true" />
					</Button>

					<div className="flex items-baseline gap-1.5 truncate">
						<span className="text-sm font-semibold text-foreground">
							{APP_NAME}
						</span>
						<span className="text-xs text-muted-foreground">{APP_VERSION}</span>
					</div>
				</div>

				{/* Right: [Help] -> [Language] -> [Theme Toggle] -> [User Avatar] */}
				<div className="flex items-center gap-1 sm:gap-1.5">
					<DropdownMenu>
						<Tooltip>
							<TooltipTrigger asChild>
								<DropdownMenuTrigger asChild>
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="size-8 text-muted-foreground hover:text-foreground"
										aria-label={t("topbar.help")}
									>
										<HelpCircle className="size-4" aria-hidden="true" />
									</Button>
								</DropdownMenuTrigger>
							</TooltipTrigger>
							<TooltipContent>{t("topbar.help")}</TooltipContent>
						</Tooltip>
						<DropdownMenuContent align="end">
							<DropdownMenuItem asChild className="cursor-pointer">
								<a
									href="https://github.com/kishon-g/inhouse-monitoring"
									target="_blank"
									rel="noreferrer"
								>
									<BookOpenText className="size-4" aria-hidden="true" />
									{t("topbar.helpDocs")}
								</a>
							</DropdownMenuItem>
							<DropdownMenuItem
								className="cursor-pointer"
								onSelect={() => setSupportOpen(true)}
							>
								<Headset className="size-4" aria-hidden="true" />
								{t("topbar.helpSupport")}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>

					<SupportDialog open={supportOpen} onOpenChange={setSupportOpen} />

					<LanguageSwitcher />

					<ThemeToggle />

					<UserAvatarMenu user={user} />
				</div>
			</div>
		</header>
	);
}
