import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DeleteWithTrashDialog } from "#/components/shared/delete-with-trash-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { usePermissions } from "#/features/permissions/context";
import { deleteProjectFn, listProjectsFn } from "#/features/projects/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/projects")({
	component: ProjectsPage,
});

function ProjectsPage() {
	const t = useTranslations("projects");
	const { can } = usePermissions();
	const canManage = can("projects.manage");
	const queryClient = useQueryClient();

	const { data: projects = [], isLoading } = useQuery({
		queryKey: ["projects"],
		queryFn: () => listProjectsFn({ data: {} }),
	});

	const [deleteTarget, setDeleteTarget] = useState<{
		id: string;
		name: string;
	} | null>(null);

	const deleteMutation = useMutation({
		mutationFn: (vars: { id: string; permanent: boolean }) =>
			deleteProjectFn({ data: vars }),
		onSuccess: () => {
			toast.success(t("toast.deleted"));
			setDeleteTarget(null);
			void queryClient.invalidateQueries({ queryKey: ["projects"] });
		},
		onError: () => toast.error(t("toast.error")),
	});

	return (
		<div className="space-y-6 p-6">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
				{canManage ? (
					<Button asChild>
						<Link to="/projects/new">
							<Plus className="mr-2 size-4" />
							{t("addProject")}
						</Link>
					</Button>
				) : null}
			</div>

			{isLoading ? null : projects.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
					<FolderKanban className="size-8" />
					<p className="text-sm">{t("empty")}</p>
				</div>
			) : (
				<div className="divide-y rounded-lg border">
					{projects.map((project) => (
						<div
							key={project.id}
							className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
						>
							<div className="space-y-1.5">
								<div className="flex flex-wrap items-center gap-2">
									<span className="font-mono text-xs text-muted-foreground">
										{project.projectCode}
									</span>
									<span className="font-medium">{project.name}</span>
									<Badge variant="outline">
										{t(`status.${project.status}`)}
									</Badge>
								</div>
								<p className="text-sm text-muted-foreground">
									{project.description}
								</p>
								<p className="text-xs text-muted-foreground tabular-nums">
									{project.startDate} → {project.endDate} ·{" "}
									{project.members.length} assignments
								</p>
								<div className="flex flex-wrap gap-1.5 pt-1">
									{project.members.map((m) => (
										<Badge key={m.id} variant="secondary" className="text-xs">
											{t(`roles.${m.projectRole}`)}: {m.firstName} {m.lastName}
										</Badge>
									))}
								</div>
							</div>
							{canManage ? (
								<Button
									variant="ghost"
									size="icon"
									aria-label={t("actions.delete")}
									onClick={() =>
										setDeleteTarget({ id: project.id, name: project.name })
									}
									disabled={deleteMutation.isPending}
								>
									<Trash2 className="size-4 text-destructive" />
								</Button>
							) : null}
						</div>
					))}
				</div>
			)}

			<DeleteWithTrashDialog
				open={Boolean(deleteTarget)}
				onOpenChange={(open) => {
					if (!open) setDeleteTarget(null);
				}}
				title={t("actions.delete")}
				itemLabel={deleteTarget?.name}
				loading={deleteMutation.isPending}
				onConfirm={(permanent) => {
					if (deleteTarget) {
						deleteMutation.mutate({ id: deleteTarget.id, permanent });
					}
				}}
			/>
		</div>
	);
}
