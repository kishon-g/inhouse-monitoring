import { createFileRoute } from "@tanstack/react-router";
import { AccessDenied } from "#/components/shared/access-denied";
import { EmployeesDataTable } from "#/features/employees/components/employees-data-table";
import { usePermissions } from "#/features/permissions/context";

export const Route = createFileRoute("/_app/employees/")({
	component: EmployeesIndexPage,
});

function EmployeesIndexPage() {
	const { user } = Route.useRouteContext();
	const { can } = usePermissions();

	if (!can("employees.list.view")) {
		return <AccessDenied backTo="/dashboard" />;
	}

	return <EmployeesDataTable isSuperAdmin={user.role === "SUPER_ADMIN"} />;
}
