import { createFileRoute } from "@tanstack/react-router";
import { EmployeeForm } from "#/features/employees/components/employee-form";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/employees/new")({
	component: NewEmployeePage,
});

function NewEmployeePage() {
	const t = useTranslations("employees");

	return (
		<div className="space-y-6 p-6">
			<h1 className="text-2xl font-semibold tracking-tight">
				{t("addEmployee")}
			</h1>
			<EmployeeForm mode="create" />
		</div>
	);
}
