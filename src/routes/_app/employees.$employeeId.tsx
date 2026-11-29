import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ExportDropdownButton } from "#/components/shared/export-menu";
import { Badge } from "#/components/ui/badge";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "#/components/ui/breadcrumb";
import { Skeleton } from "#/components/ui/skeleton";
import {
	getDefaultColumnPreferences,
	loadColumnPreferences,
} from "#/features/employees/components/employee-columns";
import { EmployeeForm } from "#/features/employees/components/employee-form";
import { buildEmployeeExportConfig } from "#/features/employees/export/employee-export-adapter";
import {
	getEmployeeDetailsFn,
	getEmployeesForExportFn,
} from "#/features/employees/server";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";
import { type ExportFormat, exportData } from "#/lib/export";

const searchSchema = z.object({
	mode: z.enum(["view", "edit"]).optional(),
});

export const Route = createFileRoute("/_app/employees/$employeeId")({
	validateSearch: searchSchema,
	component: EmployeeDetailsPage,
});

function EmployeeDetailsPage() {
	const { employeeId } = Route.useParams();
	const { mode = "view" } = Route.useSearch();
	const navigate = useNavigate();
	const t = useTranslations("employees");
	const { can, role } = usePermissions();
	const [isExporting, setIsExporting] = useState(false);

	const effectiveMode =
		mode === "edit" && can("employees.edit") ? "edit" : "view";
	const canExport = effectiveMode === "view" && can("employees.export");
	const isSuperAdmin = role === "SUPER_ADMIN";

	const { data, isLoading } = useQuery({
		queryKey: ["employee-details", employeeId],
		queryFn: () => getEmployeeDetailsFn({ data: { id: employeeId } }),
	});

	if (isLoading) {
		return (
			<div className="space-y-6 p-6">
				<Skeleton className="h-6 w-64" />
				<Skeleton className="h-96 w-full" />
			</div>
		);
	}

	if (!data) {
		return (
			<div className="p-6 text-sm text-muted-foreground">{t("empty")}</div>
		);
	}

	const fullName = `${data.firstName} ${data.lastName}`.trim();

	async function handleExport(format: ExportFormat) {
		if (!data || isExporting) return;
		setIsExporting(true);
		try {
			const res = await getEmployeesForExportFn({
				data: {
					ids: [data.id],
					format,
					source: "details",
					organizationId: data.organizationId,
				},
			});
			const prefs = loadColumnPreferences(isSuperAdmin);
			const defaults = getDefaultColumnPreferences(isSuperAdmin);
			const visibleCols = (
				prefs.order.length > 0 ? prefs.order : defaults.order
			).filter((id) => !prefs.hidden.includes(id));

			const config = buildEmployeeExportConfig({
				rows: res.items,
				visibleColumnIds: visibleCols,
				isSuperAdmin,
				generatedBy: res.exportedBy,
			});
			await exportData(format, config);
			toast.success(t("export.successToast"));
		} catch (err) {
			toast.error(err instanceof Error ? err.message : t("export.errorToast"));
		} finally {
			setIsExporting(false);
		}
	}

	return (
		<div className="space-y-6 p-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink asChild>
								<Link to="/employees">{t("title")}</Link>
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>{fullName}</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>

				<div className="flex items-center gap-2">
					{canExport ? (
						<ExportDropdownButton
							labels={{
								button: t("export.button"),
								pdf: t("export.pdf"),
								excel: t("export.excel"),
							}}
							isExporting={isExporting}
							onExport={(format) => void handleExport(format)}
						/>
					) : null}
					<Badge variant="outline" className="text-sm font-medium tabular-nums">
						{data.employeeCode}
					</Badge>
				</div>
			</div>

			<EmployeeForm
				key={`${data.id}-${effectiveMode}`}
				mode={effectiveMode}
				initialData={data}
				onSwitchToEdit={
					can("employees.edit")
						? () =>
								void navigate({
									to: "/employees/$employeeId",
									params: { employeeId: data.id },
									search: { mode: "edit" },
								})
						: undefined
				}
			/>
		</div>
	);
}
