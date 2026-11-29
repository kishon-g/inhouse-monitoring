import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Plus, Send, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DeleteWithTrashDialog } from "#/components/shared/delete-with-trash-dialog";
import { ExportDropdownButton } from "#/components/shared/export-menu";
import { Badge } from "#/components/ui/badge";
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
import { usePermissions } from "#/features/permissions/context";
import { buildTimesheetExportConfig } from "#/features/timesheets/export/timesheet-export-adapter";
import {
	computeDurationMinutes,
	TIMESHEET_WORK_TYPES,
	type TimesheetEntryInput,
} from "#/features/timesheets/schemas";
import {
	deleteTimesheetFn,
	getTimesheetsForExportFn,
	listMyAssignedProjectsFn,
	listMyTimesheetsFn,
	listReviewQueueTimesheetsFn,
	reviewTimesheetFn,
	saveTimesheetDraftFn,
	submitTimesheetFn,
} from "#/features/timesheets/server";
import { useTranslations } from "#/i18n";
import { type ExportFormat, exportData } from "#/lib/export";

export const Route = createFileRoute("/_app/timesheets")({
	component: TimesheetsPage,
});

function formatMinutes(minutes: number): string {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return `${h}h ${String(m).padStart(2, "0")}m`;
}

type DraftEntryRow = TimesheetEntryInput & { rowId: string };

function TimesheetsPage() {
	const t = useTranslations("timesheets");
	const { can } = usePermissions();
	const queryClient = useQueryClient();
	const today = new Date().toISOString().slice(0, 10);

	const canExportOwn = can("timesheets.export.own");
	const canExportOrg = can("timesheets.export.org");
	const [selectedMyIds, setSelectedMyIds] = useState<string[]>([]);
	const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);
	const [isExporting, setIsExporting] = useState(false);

	const [periodStart, setPeriodStart] = useState(today);
	const [periodEnd, setPeriodEnd] = useState(today);
	const [entries, setEntries] = useState<DraftEntryRow[]>([
		{
			rowId: "row-1",
			workDate: today,
			fromTime: "09:00",
			toTime: "12:00",
			projectId: "",
			workType: "DEVELOPMENT",
			description: "",
		},
	]);

	const { data: myTimesheets = [] } = useQuery({
		queryKey: ["timesheets", "mine"],
		queryFn: () => listMyTimesheetsFn({ data: {} }),
	});

	const { data: projects = [] } = useQuery({
		queryKey: ["timesheets", "assigned-projects"],
		queryFn: () => listMyAssignedProjectsFn({ data: {} }),
	});

	const { data: reviewQueue = [] } = useQuery({
		queryKey: ["timesheets", "review"],
		queryFn: () => listReviewQueueTimesheetsFn({ data: {} }).catch(() => []),
	});

	const saveMutation = useMutation({
		mutationFn: () =>
			saveTimesheetDraftFn({
				data: {
					periodStart,
					periodEnd,
					notes: null,
					entries,
				},
			}),
		onSuccess: () => {
			toast.success(t("toast.saved"));
			void queryClient.invalidateQueries({ queryKey: ["timesheets"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const [deleteTimesheetTarget, setDeleteTimesheetTarget] = useState<{
		id: string;
		label: string;
	} | null>(null);

	const deleteTimesheetMutation = useMutation({
		mutationFn: (vars: { id: string; permanent: boolean }) =>
			deleteTimesheetFn({ data: vars }),
		onSuccess: () => {
			toast.success(t("toast.deleted"));
			setDeleteTimesheetTarget(null);
			void queryClient.invalidateQueries({ queryKey: ["timesheets"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const submitMutation = useMutation({
		mutationFn: (timesheetId: string) =>
			submitTimesheetFn({ data: { timesheetId } }),
		onSuccess: () => {
			toast.success(t("toast.submitted"));
			void queryClient.invalidateQueries({ queryKey: ["timesheets"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const reviewMutation = useMutation({
		mutationFn: (params: {
			timesheetId: string;
			decision: "APPROVED" | "REJECTED";
			rejectionReason?: string;
		}) =>
			reviewTimesheetFn({
				data: {
					timesheetId: params.timesheetId,
					decision: params.decision,
					rejectionReason: params.rejectionReason ?? null,
				},
			}),
		onSuccess: (_, vars) => {
			toast.success(
				vars.decision === "APPROVED"
					? t("toast.approved")
					: t("toast.rejected"),
			);
			void queryClient.invalidateQueries({ queryKey: ["timesheets"] });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const totalMinutes = entries.reduce((sum, entry) => {
		try {
			const diff = computeDurationMinutes(entry.fromTime, entry.toTime);
			return sum + (diff > 0 ? diff : 0);
		} catch {
			return sum;
		}
	}, 0);

	async function handleExportTimesheets(
		timesheetIds: string[],
		format: ExportFormat,
		source: "my_table" | "review_queue",
	) {
		if (timesheetIds.length === 0 || isExporting) return;
		setIsExporting(true);
		try {
			const res = await getTimesheetsForExportFn({
				data: { timesheetIds, format, source },
			});
			const config = buildTimesheetExportConfig({
				timesheets: res.items,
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
		<div className="space-y-8 p-6">
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
				<span className="text-sm font-medium tabular-nums text-muted-foreground">
					{t("fields.totalHours")}: {formatMinutes(totalMinutes)}
				</span>
			</div>

			<form
				onSubmit={(e) => {
					e.preventDefault();
					saveMutation.mutate();
				}}
				className="space-y-4 rounded-lg border p-4"
			>
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="space-y-1.5">
						<Label htmlFor="ts-start">{t("fields.periodStart")}</Label>
						<Input
							id="ts-start"
							type="date"
							value={periodStart}
							onChange={(e) => setPeriodStart(e.target.value)}
							required
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="ts-end">{t("fields.periodEnd")}</Label>
						<Input
							id="ts-end"
							type="date"
							value={periodEnd}
							onChange={(e) => setPeriodEnd(e.target.value)}
							required
						/>
					</div>
				</div>

				<div className="space-y-3">
					{entries.map((entry, idx) => (
						<div
							key={entry.rowId}
							className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-6"
						>
							<div className="space-y-1">
								<Label>{t("fields.workDate")}</Label>
								<Input
									type="date"
									value={entry.workDate}
									onChange={(e) => {
										const next = [...entries];
										next[idx] = { ...entry, workDate: e.target.value };
										setEntries(next);
									}}
									required
								/>
							</div>
							<div className="space-y-1">
								<Label>{t("fields.fromTime")}</Label>
								<Input
									type="time"
									value={entry.fromTime}
									onChange={(e) => {
										const next = [...entries];
										next[idx] = { ...entry, fromTime: e.target.value };
										setEntries(next);
									}}
									required
								/>
							</div>
							<div className="space-y-1">
								<Label>{t("fields.toTime")}</Label>
								<Input
									type="time"
									value={entry.toTime}
									onChange={(e) => {
										const next = [...entries];
										next[idx] = { ...entry, toTime: e.target.value };
										setEntries(next);
									}}
									required
								/>
							</div>
							<div className="space-y-1">
								<Label>{t("fields.project")}</Label>
								<Select
									value={entry.projectId}
									onValueChange={(v) => {
										const next = [...entries];
										next[idx] = { ...entry, projectId: v };
										setEntries(next);
									}}
								>
									<SelectTrigger>
										<SelectValue placeholder={t("fields.project")} />
									</SelectTrigger>
									<SelectContent>
										{projects.map((p) => (
											<SelectItem key={p.id} value={p.id}>
												{p.projectCode} · {p.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<div className="space-y-1">
								<Label>{t("fields.workType")}</Label>
								<Select
									value={entry.workType}
									onValueChange={(v) => {
										const next = [...entries];
										next[idx] = {
											...entry,
											workType: v as (typeof TIMESHEET_WORK_TYPES)[number],
										};
										setEntries(next);
									}}
								>
									<SelectTrigger>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{TIMESHEET_WORK_TYPES.map((wt) => (
											<SelectItem key={wt} value={wt}>
												{t(`workTypes.${wt}`)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<div className="flex items-end gap-2">
								<div className="flex-1 space-y-1">
									<Label>{t("fields.description")}</Label>
									<Input
										value={entry.description}
										onChange={(e) => {
											const next = [...entries];
											next[idx] = { ...entry, description: e.target.value };
											setEntries(next);
										}}
										required
									/>
								</div>
								{entries.length > 1 ? (
									<Button
										type="button"
										variant="ghost"
										size="icon"
										onClick={() =>
											setEntries(entries.filter((_, i) => i !== idx))
										}
									>
										<Trash2 className="size-4 text-destructive" />
									</Button>
								) : null}
							</div>
						</div>
					))}
				</div>

				<div className="flex flex-wrap items-center justify-between gap-2">
					<Button
						type="button"
						variant="outline"
						onClick={() =>
							setEntries([
								...entries,
								{
									rowId: `row-${Date.now()}-${entries.length}`,
									workDate: periodStart,
									fromTime: "13:00",
									toTime: "17:00",
									projectId: projects[0]?.id ?? "",
									workType: "DEVELOPMENT",
									description: "",
								},
							])
						}
					>
						<Plus className="mr-2 size-4" />
						{t("actions.addEntry")}
					</Button>
					<Button type="submit" disabled={saveMutation.isPending}>
						{t("actions.saveDraft")}
					</Button>
				</div>
			</form>

			<section className="space-y-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="text-base font-medium">{t("myTimesheets")}</h2>
					{canExportOwn && myTimesheets.length > 0 ? (
						<ExportDropdownButton
							labels={{
								button:
									selectedMyIds.length > 0
										? t("export.buttonCount").replace(
												"{count}",
												String(selectedMyIds.length),
											)
										: t("export.button"),
								pdf: t("export.pdf"),
								excel: t("export.excel"),
							}}
							disabled={selectedMyIds.length === 0}
							isExporting={isExporting}
							onExport={(format) =>
								void handleExportTimesheets(selectedMyIds, format, "my_table")
							}
						/>
					) : null}
				</div>
				{myTimesheets.length === 0 ? (
					<p className="text-sm text-muted-foreground">{t("empty")}</p>
				) : (
					<div className="divide-y rounded-lg border">
						{myTimesheets.map((ts) => (
							<div
								key={ts.id}
								className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
							>
								<div className="flex items-start gap-3">
									{canExportOwn ? (
										<Checkbox
											checked={selectedMyIds.includes(ts.id)}
											onCheckedChange={() =>
												setSelectedMyIds((prev) =>
													prev.includes(ts.id)
														? prev.filter((id) => id !== ts.id)
														: [...prev, ts.id],
												)
											}
											aria-label={t("export.selectTimesheet")}
											className="mt-1"
										/>
									) : null}
									<div className="space-y-0.5">
										<div className="flex items-center gap-2">
											<span className="font-medium tabular-nums">
												{ts.periodStart} → {ts.periodEnd}
											</span>
											<Badge variant="outline">
												{t(`status.${ts.status}`)}
											</Badge>
										</div>
										<p className="text-xs text-muted-foreground tabular-nums">
											{formatMinutes(ts.totalMinutes)} · {ts.entries.length}{" "}
											entries
										</p>
									</div>
								</div>
								<div className="flex items-center gap-2">
									{canExportOwn ? (
										<ExportDropdownButton
											labels={{
												button: t("export.button"),
												pdf: t("export.pdf"),
												excel: t("export.excel"),
											}}
											isExporting={isExporting}
											onExport={(format) =>
												void handleExportTimesheets([ts.id], format, "my_table")
											}
										/>
									) : null}
									{ts.status === "DRAFT" || ts.status === "REJECTED" ? (
										<>
											<Button
												size="sm"
												onClick={() => submitMutation.mutate(ts.id)}
												disabled={submitMutation.isPending}
											>
												<Send className="mr-2 size-3.5" />
												{t("actions.submit")}
											</Button>
											<Button
												size="sm"
												variant="ghost"
												aria-label={t("actions.delete")}
												onClick={() =>
													setDeleteTimesheetTarget({
														id: ts.id,
														label: `${ts.periodStart} – ${ts.periodEnd}`,
													})
												}
												disabled={deleteTimesheetMutation.isPending}
											>
												<Trash2 className="size-4 text-destructive" />
											</Button>
										</>
									) : null}
								</div>
							</div>
						))}
					</div>
				)}
			</section>

			{reviewQueue.length > 0 ? (
				<section className="space-y-3">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<h2 className="text-base font-medium">{t("reviewQueue")}</h2>
						{canExportOrg ? (
							<ExportDropdownButton
								labels={{
									button:
										selectedReviewIds.length > 0
											? t("export.buttonCount").replace(
													"{count}",
													String(selectedReviewIds.length),
												)
											: t("export.button"),
									pdf: t("export.pdf"),
									excel: t("export.excel"),
								}}
								disabled={selectedReviewIds.length === 0}
								isExporting={isExporting}
								onExport={(format) =>
									void handleExportTimesheets(
										selectedReviewIds,
										format,
										"review_queue",
									)
								}
							/>
						) : null}
					</div>
					<div className="divide-y rounded-lg border">
						{reviewQueue.map((ts) => (
							<div
								key={ts.id}
								className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
							>
								<div className="flex items-start gap-3">
									{canExportOrg ? (
										<Checkbox
											checked={selectedReviewIds.includes(ts.id)}
											onCheckedChange={() =>
												setSelectedReviewIds((prev) =>
													prev.includes(ts.id)
														? prev.filter((id) => id !== ts.id)
														: [...prev, ts.id],
												)
											}
											aria-label={t("export.selectTimesheet")}
											className="mt-1"
										/>
									) : null}
									<div>
										<span className="font-medium tabular-nums">
											{ts.periodStart} → {ts.periodEnd}
										</span>
										<p className="text-xs text-muted-foreground tabular-nums">
											{formatMinutes(ts.totalMinutes)}
										</p>
									</div>
								</div>
								<div className="flex flex-wrap gap-2">
									{canExportOrg ? (
										<ExportDropdownButton
											labels={{
												button: t("export.button"),
												pdf: t("export.pdf"),
												excel: t("export.excel"),
											}}
											isExporting={isExporting}
											onExport={(format) =>
												void handleExportTimesheets(
													[ts.id],
													format,
													"review_queue",
												)
											}
										/>
									) : null}
									<Button
										size="sm"
										onClick={() =>
											reviewMutation.mutate({
												timesheetId: ts.id,
												decision: "APPROVED",
											})
										}
									>
										<Check className="mr-1.5 size-3.5" />
										{t("actions.approve")}
									</Button>
									<Button
										size="sm"
										variant="destructive"
										onClick={() =>
											reviewMutation.mutate({
												timesheetId: ts.id,
												decision: "REJECTED",
												rejectionReason: "Please revise entries and resubmit.",
											})
										}
									>
										<X className="mr-1.5 size-3.5" />
										{t("actions.reject")}
									</Button>
								</div>
							</div>
						))}
					</div>
				</section>
			) : null}
			<DeleteWithTrashDialog
				open={Boolean(deleteTimesheetTarget)}
				onOpenChange={(open) => {
					if (!open) setDeleteTimesheetTarget(null);
				}}
				title={t("actions.delete")}
				itemLabel={deleteTimesheetTarget?.label}
				loading={deleteTimesheetMutation.isPending}
				onConfirm={(permanent) => {
					if (deleteTimesheetTarget) {
						deleteTimesheetMutation.mutate({
							id: deleteTimesheetTarget.id,
							permanent,
						});
					}
				}}
			/>
		</div>
	);
}
