import { Link } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import type { UserRole } from "#/db/schema";
import { getNavItemsForRole } from "#/features/dashboard/navigation";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";
import { APP_NAME, APP_VERSION } from "#/lib/app-info";

interface AppSidebarProps {
	role: UserRole;
	collapsed: boolean;
	onToggleCollapsed: () => void;
	mobileOpen: boolean;
	onMobileOpenChange: (open: boolean) => void;
}

function SidebarNavList({
	role,
	collapsed = false,
	onNavigate,
}: {
	role: UserRole;
	collapsed?: boolean;
	onNavigate?: () => void;
}) {
	const t = useTranslations("dashboard");
	const { permissions } = usePermissions();
	const items = getNavItemsForRole(role, permissions);

	return (
		<nav
			aria-label="Main navigation"
			className={`flex flex-col gap-1 ${collapsed ? "items-center p-2" : "p-3"}`}
		>
			{items.map((item) => {
				const Icon = item.icon;
				const label = t(item.labelKey);
				const linkElement = (
					<Link
						key={item.id}
						to={item.to}
						activeOptions={item.exact ? { exact: true } : undefined}
						onClick={onNavigate}
						aria-label={collapsed ? label : undefined}
						activeProps={{
							className: "bg-muted text-foreground font-medium",
						}}
						inactiveProps={{
							className:
								"text-muted-foreground hover:bg-muted/60 hover:text-foreground",
						}}
						className={
							collapsed
								? "flex size-9 items-center justify-center rounded-md transition-colors"
								: "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm leading-snug transition-colors"
						}
					>
						<Icon className="size-4 shrink-0" aria-hidden="true" />
						{collapsed ? null : <span className="break-words">{label}</span>}
					</Link>
				);

				if (!collapsed) {
					return linkElement;
				}

				return (
					<Tooltip key={item.id}>
						<TooltipTrigger asChild>{linkElement}</TooltipTrigger>
						<TooltipContent side="right">{label}</TooltipContent>
					</Tooltip>
				);
			})}
		</nav>
	);
}

export function AppSidebar({
	role,
	collapsed,
	onToggleCollapsed,
	mobileOpen,
	onMobileOpenChange,
}: AppSidebarProps) {
	const t = useTranslations("dashboard");
	const toggleLabel = collapsed
		? t("nav.expandSidebar")
		: t("nav.collapseSidebar");

	return (
		<>
			<aside
				className={`hidden shrink-0 flex-col border-r bg-background transition-[width] duration-200 dark:border-sidebar-border dark:bg-sidebar md:flex ${collapsed ? "w-14" : "w-60"}`}
			>
				<SidebarNavList role={role} collapsed={collapsed} />

				<div className="mt-auto flex flex-col pb-3">
					<div
						className={`flex items-center ${collapsed ? "justify-center px-2" : "justify-end px-3"}`}
					>
						<Tooltip>
							<TooltipTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="size-8 text-muted-foreground hover:text-foreground"
									onClick={onToggleCollapsed}
									aria-label={toggleLabel}
									aria-expanded={!collapsed}
								>
									{collapsed ? (
										<PanelLeftOpen className="size-4" aria-hidden="true" />
									) : (
										<PanelLeftClose className="size-4" aria-hidden="true" />
									)}
								</Button>
							</TooltipTrigger>
							<TooltipContent side="right">{toggleLabel}</TooltipContent>
						</Tooltip>
					</div>
				</div>
			</aside>

			<Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
				<SheetContent
					side="left"
					className="flex w-64 flex-col p-0 dark:bg-sidebar"
				>
					<SheetHeader className="border-b px-4 py-3 text-left">
						<SheetTitle className="flex items-baseline gap-1.5 text-sm font-semibold">
							<span>{APP_NAME}</span>
							<span className="text-xs font-normal text-muted-foreground">
								{APP_VERSION}
							</span>
						</SheetTitle>
					</SheetHeader>
					<SidebarNavList
						role={role}
						onNavigate={() => onMobileOpenChange(false)}
					/>
				</SheetContent>
			</Sheet>
		</>
	);
}
