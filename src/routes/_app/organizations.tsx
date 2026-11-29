import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DeleteWithTrashDialog } from "#/components/shared/delete-with-trash-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	createOrganizationFn,
	deleteOrganizationFn,
	listOrganizationsFn,
} from "#/features/organizations/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/organizations")({
	component: OrganizationsPage,
});

function OrganizationsPage() {
	const t = useTranslations("organizations");
	const queryClient = useQueryClient();
	const [name, setName] = useState("");
	const [slug, setSlug] = useState("");
	const [industry, setIndustry] = useState("");
	const [timezone, setTimezone] = useState("Asia/Colombo");

	const { data: organizations = [], isLoading } = useQuery({
		queryKey: ["organizations"],
		queryFn: () => listOrganizationsFn(),
	});

	const createMutation = useMutation({
		mutationFn: () =>
			createOrganizationFn({
				data: {
					name,
					slug,
					industry: industry || undefined,
					contactEmail: undefined,
					contactPhone: undefined,
					website: undefined,
					address: undefined,
					timezone,
					status: "ACTIVE",
				},
			}),
		onSuccess: () => {
			toast.success(t("toast.created"));
			setName("");
			setSlug("");
			setIndustry("");
			void queryClient.invalidateQueries({ queryKey: ["organizations"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const [deleteTarget, setDeleteTarget] = useState<{
		id: string;
		name: string;
	} | null>(null);

	const deleteMutation = useMutation({
		mutationFn: (vars: { id: string; permanent: boolean }) =>
			deleteOrganizationFn({ data: vars }),
		onSuccess: () => {
			toast.success(t("toast.deleted"));
			setDeleteTarget(null);
			void queryClient.invalidateQueries({ queryKey: ["organizations"] });
		},
		onError: () => toast.error(t("toast.error")),
	});

	return (
		<div className="space-y-8 p-6">
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
			</div>

			<form
				onSubmit={(e) => {
					e.preventDefault();
					createMutation.mutate();
				}}
				className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-5"
			>
				<div className="space-y-1.5">
					<Label htmlFor="org-name">{t("fields.name")}</Label>
					<Input
						id="org-name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
						minLength={2}
						maxLength={150}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="org-slug">{t("fields.slug")}</Label>
					<Input
						id="org-slug"
						value={slug}
						onChange={(e) => setSlug(e.target.value.toLowerCase())}
						required
						pattern="[a-z0-9-]+"
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="org-industry">{t("fields.industry")}</Label>
					<Input
						id="org-industry"
						value={industry}
						onChange={(e) => setIndustry(e.target.value)}
						maxLength={100}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="org-tz">{t("fields.timezone")}</Label>
					<Input
						id="org-tz"
						value={timezone}
						onChange={(e) => setTimezone(e.target.value)}
						required
					/>
				</div>
				<div className="flex items-end">
					<Button
						type="submit"
						className="w-full"
						disabled={createMutation.isPending}
					>
						<Plus className="mr-2 size-4" />
						{t("actions.create")}
					</Button>
				</div>
			</form>

			{isLoading ? null : organizations.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
					<Building2 className="size-8" />
					<p className="text-sm">{t("empty")}</p>
				</div>
			) : (
				<div className="divide-y rounded-lg border">
					{organizations.map((org) => (
						<div
							key={org.id}
							className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
						>
							<div className="space-y-1">
								<div className="flex items-center gap-2">
									<span className="font-medium">{org.name}</span>
									<Badge variant="secondary">{org.slug}</Badge>
									<Badge variant="outline">{org.status}</Badge>
								</div>
								<p className="text-xs text-muted-foreground">
									{org.industry ? `${org.industry} · ` : ""}
									{org.timezone}
								</p>
							</div>
							<Button
								variant="ghost"
								size="icon"
								aria-label={t("actions.delete")}
								onClick={() => setDeleteTarget({ id: org.id, name: org.name })}
								disabled={deleteMutation.isPending}
							>
								<Trash2 className="size-4 text-destructive" />
							</Button>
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
