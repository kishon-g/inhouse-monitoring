import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Pie,
	PieChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import type { DashboardFilterInput } from "#/features/dashboard/schemas";
import {
	getEmployeeChartsFn,
	getEmployeeSummaryFn,
	getOrgAdminChartsFn,
	getOrgAdminSummaryFn,
	getSuperAdminChartsFn,
	getSuperAdminSummaryFn,
} from "#/features/dashboard/server";
import { useTranslations } from "#/i18n";
import type {
	HoursSeriesPoint,
	NamedCountPoint,
} from "#/server/repositories/dashboard.repository";

const CHART_COLORS = [
	"var(--chart-1)",
	"var(--chart-2)",
	"var(--chart-3)",
	"var(--chart-4)",
	"var(--chart-5)",
];

function KpiItem({
	label,
	value,
	subtext,
}: {
	label: string;
	value: string | number;
	subtext?: string;
}) {
	return (
		<div className="space-y-1">
			<p className="text-sm text-muted-foreground">{label}</p>
			<p className="text-2xl font-semibold tabular-nums">{value}</p>
			{subtext ? (
				<p className="text-xs text-muted-foreground tabular-nums">{subtext}</p>
			) : null}
		</div>
	);
}

function HoursTrendChart({
	title,
	data,
}: {
	title: string;
	data: HoursSeriesPoint[];
}) {
	return (
		<section className="space-y-3 lg:col-span-2" aria-label={title}>
			<h2 className="text-sm font-medium text-foreground">{title}</h2>
			<div className="h-64 w-full">
				<ResponsiveContainer width="100%" height="100%">
					<AreaChart data={data}>
						<CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
						<XAxis
							dataKey="period"
							tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
						/>
						<YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
						<Tooltip
							contentStyle={{
								backgroundColor: "var(--popover)",
								borderColor: "var(--border)",
								color: "var(--popover-foreground)",
							}}
						/>
						<Area
							type="monotone"
							dataKey="hours"
							stroke="var(--chart-1)"
							fill="var(--chart-1)"
							fillOpacity={0.2}
						/>
					</AreaChart>
				</ResponsiveContainer>
			</div>
		</section>
	);
}

function HorizontalBarWidget({
	title,
	data,
}: {
	title: string;
	data: NamedCountPoint[];
}) {
	return (
		<section className="space-y-3" aria-label={title}>
			<h2 className="text-sm font-medium text-foreground">{title}</h2>
			<div className="h-64 w-full">
				<ResponsiveContainer width="100%" height="100%">
					<BarChart data={data} layout="vertical" margin={{ left: 16 }}>
						<CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
						<XAxis
							type="number"
							tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
						/>
						<YAxis
							type="category"
							dataKey="label"
							width={120}
							tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
						/>
						<Tooltip
							contentStyle={{
								backgroundColor: "var(--popover)",
								borderColor: "var(--border)",
								color: "var(--popover-foreground)",
							}}
						/>
						<Bar dataKey="value" fill="var(--chart-2)" radius={[0, 4, 4, 0]} />
					</BarChart>
				</ResponsiveContainer>
			</div>
		</section>
	);
}

function DonutChartWidget({
	title,
	data,
}: {
	title: string;
	data: NamedCountPoint[];
}) {
	return (
		<section className="space-y-3" aria-label={title}>
			<h2 className="text-sm font-medium text-foreground">{title}</h2>
			<div className="h-64 w-full">
				<ResponsiveContainer width="100%" height="100%">
					<PieChart>
						<Pie
							data={data}
							dataKey="value"
							nameKey="label"
							innerRadius={56}
							outerRadius={88}
							paddingAngle={2}
						>
							{data.map((entry, idx) => (
								<Cell
									key={entry.label}
									fill={CHART_COLORS[idx % CHART_COLORS.length]}
								/>
							))}
						</Pie>
						<Tooltip
							contentStyle={{
								backgroundColor: "var(--popover)",
								borderColor: "var(--border)",
								color: "var(--popover-foreground)",
							}}
						/>
					</PieChart>
				</ResponsiveContainer>
			</div>
		</section>
	);
}

export function SuperAdminDashboard({
	filters,
}: {
	filters: DashboardFilterInput;
}) {
	const t = useTranslations("dashboard");

	const summaryQuery = useQuery({
		queryKey: ["dashboard", "super-admin", "summary", filters],
		queryFn: () => getSuperAdminSummaryFn({ data: filters }),
	});

	const chartsQuery = useQuery({
		queryKey: ["dashboard", "super-admin", "charts", filters],
		queryFn: () => getSuperAdminChartsFn({ data: filters }),
	});

	if (summaryQuery.isLoading) {
		return (
			<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
			</div>
		);
	}

	const s = summaryQuery.data;
	const c = chartsQuery.data;

	return (
		<div className="space-y-10">
			{s ? (
				<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
					<KpiItem
						label={t("overview.kpi.totalOrganizations")}
						value={s.totalOrganizations}
						subtext={`${s.activeOrganizations} active`}
					/>
					<KpiItem
						label={t("overview.kpi.totalEmployees")}
						value={s.totalEmployees}
					/>
					<KpiItem
						label={t("overview.kpi.totalHoursLogged")}
						value={`${s.totalHoursLogged}h`}
					/>
					<KpiItem
						label={t("overview.kpi.approvalRate")}
						value={`${s.approvalRatePercent}%`}
						subtext={`${s.pendingTimesheets} pending`}
					/>
				</div>
			) : null}

			{chartsQuery.isLoading ? (
				<Skeleton className="h-64 w-full" />
			) : c ? (
				<div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
					<HoursTrendChart
						title={t("overview.charts.hoursTrend")}
						data={c.hoursTrend}
					/>
					<HorizontalBarWidget
						title={t("overview.charts.employeesByOrg")}
						data={c.employeesByOrg}
					/>
					<HorizontalBarWidget
						title={t("overview.charts.hoursByOrg")}
						data={c.hoursByOrg}
					/>
					<DonutChartWidget
						title={t("overview.charts.workTypeBreakdown")}
						data={c.workTypeBreakdown}
					/>
					<DonutChartWidget
						title={t("overview.charts.timesheetStatus")}
						data={c.timesheetStatusBreakdown}
					/>
				</div>
			) : null}
		</div>
	);
}

export function OrgAdminDashboard({
	filters,
}: {
	filters: DashboardFilterInput;
}) {
	const t = useTranslations("dashboard");
	const [groupTab, setGroupTab] = useState<"dept" | "role">("dept");

	const summaryQuery = useQuery({
		queryKey: ["dashboard", "org-admin", "summary", filters],
		queryFn: () => getOrgAdminSummaryFn({ data: filters }),
	});

	const chartsQuery = useQuery({
		queryKey: ["dashboard", "org-admin", "charts", filters],
		queryFn: () => getOrgAdminChartsFn({ data: filters }),
	});

	if (summaryQuery.isLoading) {
		return (
			<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
			</div>
		);
	}

	const s = summaryQuery.data;
	const c = chartsQuery.data;

	return (
		<div className="space-y-10">
			{s ? (
				<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
					<KpiItem
						label={t("overview.kpi.totalEmployees")}
						value={s.totalEmployees}
						subtext={`${s.activeEmployees} active`}
					/>
					<KpiItem
						label={t("overview.kpi.totalHoursLogged")}
						value={`${s.totalHoursLogged}h`}
					/>
					<KpiItem
						label={t("overview.kpi.pendingApprovals")}
						value={s.pendingApprovals}
					/>
					<KpiItem
						label={t("overview.kpi.activeProjects")}
						value={s.activeProjects}
					/>
				</div>
			) : null}

			{chartsQuery.isLoading ? (
				<Skeleton className="h-64 w-full" />
			) : c ? (
				<div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
					<HoursTrendChart
						title={t("overview.charts.hoursTrend")}
						data={c.hoursTrend}
					/>
					<HorizontalBarWidget
						title={t("overview.charts.hoursByProject")}
						data={c.hoursByProject}
					/>
					<DonutChartWidget
						title={t("overview.charts.workTypeBreakdown")}
						data={c.workTypeBreakdown}
					/>
					<section className="space-y-3">
						<div className="flex items-center justify-between">
							<h2 className="text-sm font-medium text-foreground">
								{groupTab === "dept"
									? t("overview.charts.employeesByDepartment")
									: t("overview.charts.employeesByRole")}
							</h2>
							<Tabs
								value={groupTab}
								onValueChange={(v) => setGroupTab(v as "dept" | "role")}
							>
								<TabsList>
									<TabsTrigger value="dept">
										{t("overview.charts.departmentTab")}
									</TabsTrigger>
									<TabsTrigger value="role">
										{t("overview.charts.roleTab")}
									</TabsTrigger>
								</TabsList>
							</Tabs>
						</div>
						<HorizontalBarWidget
							title=""
							data={
								groupTab === "dept"
									? c.employeesByDepartment
									: c.employeesByRole
							}
						/>
					</section>
					<DonutChartWidget
						title={t("overview.charts.timesheetStatus")}
						data={c.timesheetStatusBreakdown}
					/>
				</div>
			) : null}
		</div>
	);
}

export function EmployeeDashboard({
	filters,
}: {
	filters: DashboardFilterInput;
}) {
	const t = useTranslations("dashboard");

	const summaryQuery = useQuery({
		queryKey: ["dashboard", "employee", "summary", filters],
		queryFn: () => getEmployeeSummaryFn({ data: filters }),
	});

	const chartsQuery = useQuery({
		queryKey: ["dashboard", "employee", "charts", filters],
		queryFn: () => getEmployeeChartsFn({ data: filters }),
	});

	if (summaryQuery.isLoading) {
		return (
			<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
				<Skeleton className="h-20" />
			</div>
		);
	}

	const s = summaryQuery.data;
	const c = chartsQuery.data;

	return (
		<div className="space-y-10">
			{s ? (
				<div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
					<KpiItem
						label={t("overview.kpi.hoursWorked")}
						value={`${s.hoursWorked}h`}
						subtext={`of ${s.weeklyHoursTarget}h/wk target`}
					/>
					<KpiItem
						label={t("overview.kpi.projectsWorkedOn")}
						value={s.projectsWorkedOn}
					/>
					<KpiItem
						label={t("overview.kpi.averageDailyHours")}
						value={`${s.averageDailyHours}h`}
					/>
					<KpiItem
						label={t("overview.kpi.timesheetStatus")}
						value={s.latestTimesheetStatus ?? "—"}
						subtext={
							s.actionRequiredCount > 0
								? `${s.actionRequiredCount} action needed`
								: undefined
						}
					/>
				</div>
			) : null}

			{chartsQuery.isLoading ? (
				<Skeleton className="h-64 w-full" />
			) : c ? (
				<div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
					<HoursTrendChart
						title={t("overview.charts.hoursTrend")}
						data={c.hoursTrend}
					/>
					<HorizontalBarWidget
						title={t("overview.charts.hoursByProject")}
						data={c.hoursByProject}
					/>
					<DonutChartWidget
						title={t("overview.charts.workTypeBreakdown")}
						data={c.workTypeBreakdown}
					/>
					<section className="space-y-3">
						<div className="flex items-center justify-between">
							<h2 className="text-sm font-medium text-foreground">
								{t("overview.charts.recentTimesheets")}
							</h2>
							<Button asChild variant="outline" size="sm">
								<Link to="/timesheets">{t("overview.charts.logTime")}</Link>
							</Button>
						</div>
						<div className="divide-y rounded-lg border">
							{c.recentTimesheets.length === 0 ? (
								<p className="p-4 text-sm text-muted-foreground">
									{t("overview.empty.noDataTitle")}
								</p>
							) : (
								c.recentTimesheets.map((ts) => (
									<div
										key={ts.id}
										className="flex items-center justify-between p-3 text-sm"
									>
										<span className="tabular-nums">
											{ts.periodStart} → {ts.periodEnd}
										</span>
										<div className="flex items-center gap-2">
											<span className="tabular-nums text-muted-foreground">
												{ts.hours}h
											</span>
											<Badge variant="outline">{ts.status}</Badge>
										</div>
									</div>
								))
							)}
						</div>
					</section>
				</div>
			) : null}
		</div>
	);
}
