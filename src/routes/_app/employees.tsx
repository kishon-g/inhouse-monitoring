import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	createEmployeeRoleFn,
	listEmployeeRolesFn,
	listEmployeesFn,
} from "#/features/employees/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/employees")({
	component: EmployeesPage,
});

function EmployeesPage() {
	const t = useTranslations("employees");
	const queryClient = useQueryClient();
	const [roleName, setRoleName] = useState("");
	const [hierarchyLevel, setHierarchyLevel] = useState("1");
	const [canApprove, setCanApprove] = useState(false);

	const { data: employees = [], isLoading } = useQuery({
		queryKey: ["employees"],
		queryFn: () => listEmployeesFn({ data: {} }),
	});

	const { data: roles = [] } = useQuery({
		queryKey: ["employee-roles"],
		queryFn: () => listEmployeeRolesFn({ data: {} }),
	});

	const createRoleMutation = useMutation({
		mutationFn: () =>
			createEmployeeRoleFn({
				data: {
					name: roleName,
					code: null,
					parentRoleId: null,
					hierarchyLevel: Number(hierarchyLevel) || 1,
					canApproveTimesheets: canApprove,
					description: null,
				},
			}),
		onSuccess: () => {
			toast.success(t("toast.roleCreated"));
			setRoleName("");
			void queryClient.invalidateQueries({ queryKey: ["employee-roles"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	return (
		<div className="space-y-8 p-6">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
				<Button asChild>
					<Link to="/employees/new">
						<Plus className="mr-2 size-4" />
						{t("addEmployee")}
					</Link>
				</Button>
			</div>

			<section className="space-y-4">
				<h2 className="text-base font-medium">{t("rolesTitle")}</h2>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						createRoleMutation.mutate();
					}}
					className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4"
				>
					<div className="space-y-1.5">
						<Label htmlFor="role-name">{t("fields.roleName")}</Label>
						<Input
							id="role-name"
							value={roleName}
							onChange={(e) => setRoleName(e.target.value)}
							required
							minLength={2}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="role-level">{t("fields.hierarchyLevel")}</Label>
						<Input
							id="role-level"
							type="number"
							min={1}
							max={100}
							value={hierarchyLevel}
							onChange={(e) => setHierarchyLevel(e.target.value)}
							required
						/>
					</div>
					<div className="flex items-center gap-2 pt-6">
						<Checkbox
							id="role-approve"
							checked={canApprove}
							onCheckedChange={(v) => setCanApprove(Boolean(v))}
						/>
						<Label htmlFor="role-approve">
							{t("fields.canApproveTimesheets")}
						</Label>
					</div>
					<div className="flex items-end">
						<Button
							type="submit"
							className="w-full"
							disabled={createRoleMutation.isPending}
						>
							{t("actions.createRole")}
						</Button>
					</div>
				</form>

				{roles.length > 0 ? (
					<div className="flex flex-wrap gap-2">
						{roles.map((r) => (
							<Badge
								key={r.id}
								variant="secondary"
								className="gap-1.5 py-1 text-xs"
							>
								<span>
									L{r.hierarchyLevel} · {r.name}
								</span>
								{r.canApproveTimesheets ? (
									<ShieldCheck className="size-3.5 text-emerald-600" />
								) : null}
							</Badge>
						))}
					</div>
				) : null}
			</section>

			{isLoading ? null : employees.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
					<Users className="size-8" />
					<p className="text-sm">{t("empty")}</p>
				</div>
			) : (
				<div className="divide-y rounded-lg border">
					{employees.map((emp) => (
						<div
							key={emp.id}
							className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
						>
							<div>
								<div className="flex items-center gap-2">
									<span className="font-mono text-xs text-muted-foreground">
										{emp.employeeCode}
									</span>
									<span className="font-medium">
										{emp.firstName} {emp.lastName}
									</span>
									<Badge variant="outline">{emp.employmentStatus}</Badge>
								</div>
								<p className="text-xs text-muted-foreground">
									{emp.jobTitle} · {emp.workEmail}
								</p>
							</div>
							<span className="text-xs text-muted-foreground tabular-nums">
								{emp.weeklyHoursTarget}h/wk · {emp.workMode}
							</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
