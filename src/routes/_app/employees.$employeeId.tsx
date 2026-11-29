import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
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
import { EmployeeForm } from "#/features/employees/components/employee-form";
import { getEmployeeDetailsFn } from "#/features/employees/server";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";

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
	const { can } = usePermissions();

	const effectiveMode =
		mode === "edit" && can("employees.edit") ? "edit" : "view";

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

				<Badge variant="outline" className="text-sm font-medium tabular-nums">
					{data.employeeCode}
				</Badge>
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
