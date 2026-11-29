import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Textarea } from "#/components/ui/textarea";
import { listEmployeesFn } from "#/features/employees/server";
import { PROJECT_STATUSES } from "#/features/projects/schemas";
import { createProjectFn } from "#/features/projects/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/projects/new")({
	component: NewProjectPage,
});

function toggleId(list: string[], id: string): string[] {
	return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function NewProjectPage() {
	const t = useTranslations("projects");
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const today = new Date().toISOString().slice(0, 10);

	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [startDate, setStartDate] = useState(today);
	const [endDate, setEndDate] = useState(today);
	const [status, setStatus] =
		useState<(typeof PROJECT_STATUSES)[number]>("ACTIVE");
	const [pmIds, setPmIds] = useState<string[]>([]);
	const [techLeadIds, setTechLeadIds] = useState<string[]>([]);
	const [devIds, setDevIds] = useState<string[]>([]);
	const [designerIds, setDesignerIds] = useState<string[]>([]);
	const [qaIds, setQaIds] = useState<string[]>([]);

	const { data: employeesPage } = useQuery({
		queryKey: ["employees", "project-select"],
		queryFn: () => listEmployeesFn({ data: { page: 1, pageSize: 100 } }),
	});
	const employees = employeesPage?.items ?? [];

	const createMutation = useMutation({
		mutationFn: () =>
			createProjectFn({
				data: {
					name,
					description,
					startDate,
					endDate,
					status,
					pmIds,
					techLeadIds,
					devIds,
					designerIds,
					qaIds,
				},
			}),
		onSuccess: () => {
			toast.success(t("toast.created"));
			void queryClient.invalidateQueries({ queryKey: ["projects"] });
			void navigate({ to: "/projects" });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const rolePickers: Array<{
		id: string;
		label: string;
		selected: string[];
		onToggle: (empId: string) => void;
	}> = [
		{
			id: "pm",
			label: t("fields.pm"),
			selected: pmIds,
			onToggle: (id) => setPmIds((prev) => toggleId(prev, id)),
		},
		{
			id: "techLead",
			label: t("fields.techLead"),
			selected: techLeadIds,
			onToggle: (id) => setTechLeadIds((prev) => toggleId(prev, id)),
		},
		{
			id: "devs",
			label: t("fields.devs"),
			selected: devIds,
			onToggle: (id) => setDevIds((prev) => toggleId(prev, id)),
		},
		{
			id: "designers",
			label: t("fields.designers"),
			selected: designerIds,
			onToggle: (id) => setDesignerIds((prev) => toggleId(prev, id)),
		},
		{
			id: "qas",
			label: t("fields.qas"),
			selected: qaIds,
			onToggle: (id) => setQaIds((prev) => toggleId(prev, id)),
		},
	];

	return (
		<div className="space-y-6 p-6">
			<h1 className="text-2xl font-semibold tracking-tight">
				{t("addProject")}
			</h1>

			<form
				onSubmit={(e) => {
					e.preventDefault();
					createMutation.mutate();
				}}
				className="space-y-8"
			>
				<section className="space-y-4 rounded-lg border p-4">
					<h2 className="text-base font-medium">{t("sections.details")}</h2>
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5 sm:col-span-2">
							<Label htmlFor="prj-name">{t("fields.name")}</Label>
							<Input
								id="prj-name"
								value={name}
								onChange={(e) => setName(e.target.value)}
								required
								minLength={2}
								maxLength={150}
							/>
						</div>
						<div className="space-y-1.5 sm:col-span-2">
							<Label htmlFor="prj-desc">{t("fields.description")}</Label>
							<Textarea
								id="prj-desc"
								value={description}
								onChange={(e) => setDescription(e.target.value)}
								required
								minLength={2}
								maxLength={2000}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="prj-start">{t("fields.startDate")}</Label>
							<Input
								id="prj-start"
								type="date"
								value={startDate}
								onChange={(e) => setStartDate(e.target.value)}
								required
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="prj-end">{t("fields.endDate")}</Label>
							<Input
								id="prj-end"
								type="date"
								value={endDate}
								onChange={(e) => setEndDate(e.target.value)}
								required
							/>
						</div>
						<div className="space-y-1.5">
							<Label>{t("fields.status")}</Label>
							<Select
								value={status}
								onValueChange={(v) =>
									setStatus(v as (typeof PROJECT_STATUSES)[number])
								}
							>
								<SelectTrigger>
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{PROJECT_STATUSES.map((s) => (
										<SelectItem key={s} value={s}>
											{t(`status.${s}`)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
				</section>

				<section className="space-y-4 rounded-lg border p-4">
					<h2 className="text-base font-medium">{t("sections.team")}</h2>
					<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
						{rolePickers.map((picker) => (
							<div key={picker.id} className="space-y-2 rounded-md border p-3">
								<Label className="font-medium">{picker.label}</Label>
								<div className="max-h-44 space-y-2 overflow-y-auto pt-1">
									{employees.map((emp) => {
										const checkId = `${picker.id}-${emp.id}`;
										return (
											<div key={checkId} className="flex items-center gap-2">
												<Checkbox
													id={checkId}
													checked={picker.selected.includes(emp.id)}
													onCheckedChange={() => picker.onToggle(emp.id)}
												/>
												<Label
													htmlFor={checkId}
													className="text-sm font-normal"
												>
													{emp.firstName} {emp.lastName} ({emp.employeeCode})
												</Label>
											</div>
										);
									})}
								</div>
							</div>
						))}
					</div>
				</section>

				<div className="flex justify-end gap-2">
					<Button
						type="button"
						variant="outline"
						onClick={() => void navigate({ to: "/projects" })}
					>
						{t("actions.cancel")}
					</Button>
					<Button type="submit" disabled={createMutation.isPending}>
						{t("actions.create")}
					</Button>
				</div>
			</form>
		</div>
	);
}
