import { Link } from "@tanstack/react-router";
import { ArrowLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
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
import { usePermissions } from "#/features/permissions/context";
import { getSettingsSectionsForRole } from "#/features/settings/navigation";
import { useTranslations } from "#/i18n";
import { APP_NAME, APP_VERSION } from "#/lib/app-info";

interface SettingsSidebarProps {
	role: UserRole;
	collapsed: boolean;
	onToggleCollapsed: () => void;
	mobileOpen: boolean;
	onMobileOpenChange: (open: boolean) => void;
}

function SettingsNavContent({
	role,
	collapsed = false,
	onNavigate,
}: {
	role: UserRole;
	collapsed?: boolean;
	onNavigate?: () => void;
}) {
	const t = useTranslations("settings");
	const { permissions } = usePermissions();
	const sections = getSettingsSectionsForRole(role, permissions);
	const backLabel = t("nav.backToDashboard");

	const backLink = (
		<Link
			to="/dashboard"
			onClick={onNavigate}
			aria-label={collapsed ? backLabel : undefined}
			className={
				collapsed
					? "flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
					: "flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
			}
		>
			<ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
			{collapsed ? null : <span>{backLabel}</span>}
		</Link>
	);

	return (
		<nav
			aria-label="Settings navigation"
			className={`flex flex-col ${collapsed ? "items-center gap-3 p-2" : "gap-5 p-3"}`}
		>
			{collapsed ? (
				<Tooltip>
					<TooltipTrigger asChild>{backLink}</TooltipTrigger>
					<TooltipContent side="right">{backLabel}</TooltipContent>
				</Tooltip>
			) : (
				backLink
			)}

			{sections.map((section) => (
				<div
					key={section.id}
					className={
						collapsed ? "flex flex-col items-center gap-1" : "space-y-1"
					}
				>
					{collapsed ? null : (
						<div className="px-3 pb-1 text-xs font-medium text-muted-foreground">
							{t(section.labelKey)}
						</div>
					)}

					<div
						className={
							collapsed
								? "flex flex-col items-center gap-1"
								: "flex flex-col gap-0.5 pl-2"
						}
					>
						{section.items.map((item) => {
							const Icon = item.icon;
							const label = t(item.labelKey);
							const linkElement = (
								<Link
									key={item.id}
									to={item.to}
									onClick={onNavigate}
									activeOptions={{ exact: true }}
									aria-label={collapsed ? label : undefined}
									activeProps={{
										className: item.destructive
											? "bg-destructive/10 text-destructive font-medium"
											: "bg-muted text-foreground font-medium",
									}}
									inactiveProps={{
										className: item.destructive
											? "text-destructive/80 hover:bg-destructive/10 hover:text-destructive"
											: "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
									}}
									className={
										collapsed
											? "flex size-9 items-center justify-center rounded-md transition-colors"
											: "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm leading-snug transition-colors"
									}
								>
									<Icon className="size-4 shrink-0" aria-hidden="true" />
									{collapsed ? null : (
										<span className="break-words">{label}</span>
									)}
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
					</div>
				</div>
			))}
		</nav>
	);
}

export function SettingsSidebar({
	role,
	collapsed,
	onToggleCollapsed,
	mobileOpen,
	onMobileOpenChange,
}: SettingsSidebarProps) {
	const tDash = useTranslations("dashboard");
	const toggleLabel = collapsed
		? tDash("nav.expandSidebar")
		: tDash("nav.collapseSidebar");

	return (
		<>
			<aside
				className={`hidden shrink-0 flex-col border-r bg-background transition-[width] duration-200 dark:border-sidebar-border dark:bg-sidebar md:flex ${collapsed ? "w-14" : "w-60"}`}
			>
				<SettingsNavContent role={role} collapsed={collapsed} />

				<div
					className={`mt-auto flex items-center pb-3 ${collapsed ? "justify-center px-2" : "justify-end px-3"}`}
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
			</aside>

			<Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
				<SheetContent side="left" className="w-64 p-0 dark:bg-sidebar">
					<SheetHeader className="border-b px-4 py-3 text-left">
						<SheetTitle className="flex items-baseline gap-1.5 text-sm font-semibold">
							<span>{APP_NAME}</span>
							<span className="text-xs font-normal text-muted-foreground">
								{APP_VERSION}
							</span>
						</SheetTitle>
					</SheetHeader>
					<SettingsNavContent
						role={role}
						onNavigate={() => onMobileOpenChange(false)}
					/>
				</SheetContent>
			</Sheet>
		</>
	);
}
