import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AccessDenied } from "#/components/shared/access-denied";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Skeleton } from "#/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import {
	EmployeeDashboard,
	OrgAdminDashboard,
	SuperAdminDashboard,
} from "#/features/dashboard/components/role-dashboards";
import { dashboardSearchSchema } from "#/features/dashboard/schemas";
import { getDashboardContextFn } from "#/features/dashboard/server";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/dashboard")({
	validateSearch: (search) => dashboardSearchSchema.parse(search),
	component: DashboardOverviewPage,
});

function DashboardOverviewPage() {
	const t = useTranslations("dashboard");
	const { can } = usePermissions();
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const canViewDashboard = can("dashboard.overview.view");

	const contextQuery = useQuery({
		queryKey: ["dashboard", "context"],
		queryFn: () => getDashboardContextFn(),
		enabled: canViewDashboard,
	});

	if (!canViewDashboard) {
		return <AccessDenied backTo="/settings/profile" />;
	}

	const filters = {
		organizationId: search.organizationId || undefined,
		dateFrom: search.dateFrom || undefined,
		dateTo: search.dateTo || undefined,
	};

	const hasActiveFilters = Boolean(
		filters.organizationId || filters.dateFrom || filters.dateTo,
	);

	const ctx = contextQuery.data;
	const activeView =
		ctx?.role === "ADMIN" &&
		ctx.hasEmployeeProfile &&
		search.view === "personal"
			? "personal"
			: "org";

	return (
		<div className="flex flex-1 flex-col gap-8 p-6">
			<div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div className="flex items-center gap-4">
					<h1 className="text-2xl font-semibold text-foreground">
						{t("overview.title")}
					</h1>
					{ctx?.role === "ADMIN" && ctx.hasEmployeeProfile ? (
						<Tabs
							value={activeView}
							onValueChange={(v) =>
								void navigate({
									search: (prev) => ({
										...prev,
										view: v as "org" | "personal",
									}),
								})
							}
						>
							<TabsList>
								<TabsTrigger value="org">
									{t("overview.filters.orgView")}
								</TabsTrigger>
								<TabsTrigger value="personal">
									{t("overview.filters.myWorkView")}
								</TabsTrigger>
							</TabsList>
						</Tabs>
					) : null}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Input
						type="date"
						aria-label={t("overview.filters.dateFrom")}
						className="w-36"
						value={search.dateFrom ?? ""}
						onChange={(e) =>
							void navigate({
								search: (prev) => ({
									...prev,
									dateFrom: e.target.value || undefined,
								}),
							})
						}
					/>
					<Input
						type="date"
						aria-label={t("overview.filters.dateTo")}
						className="w-36"
						value={search.dateTo ?? ""}
						onChange={(e) =>
							void navigate({
								search: (prev) => ({
									...prev,
									dateTo: e.target.value || undefined,
								}),
							})
						}
					/>
					{hasActiveFilters ? (
						<Button
							variant="ghost"
							size="sm"
							onClick={() =>
								void navigate({
									search: (prev) => ({ view: prev.view }),
								})
							}
						>
							{t("overview.filters.clear")}
						</Button>
					) : null}
				</div>
			</div>

			{contextQuery.isLoading ? (
				<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
					<Skeleton className="h-20" />
					<Skeleton className="h-20" />
					<Skeleton className="h-20" />
					<Skeleton className="h-20" />
				</div>
			) : ctx?.role === "SUPER_ADMIN" ? (
				<SuperAdminDashboard filters={filters} />
			) : ctx?.role === "ADMIN" && activeView === "org" ? (
				<OrgAdminDashboard filters={filters} />
			) : (
				<EmployeeDashboard filters={filters} />
			)}
		</div>
	);
}
