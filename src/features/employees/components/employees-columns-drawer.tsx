import { GripVertical } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "#/components/ui/drawer";
import { Switch } from "#/components/ui/switch";
import {
	EMPLOYEE_COLUMN_CONFIGS,
	type EmployeeColumnId,
	type EmployeeColumnPreferences,
	getDefaultColumnPreferences,
} from "#/features/employees/components/employee-columns";
import { useTranslations } from "#/i18n";

interface EmployeesColumnsDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	isSuperAdmin: boolean;
	value: EmployeeColumnPreferences;
	onApply: (next: EmployeeColumnPreferences) => void;
}

export function EmployeesColumnsDrawer({
	open,
	onOpenChange,
	isSuperAdmin,
	value,
	onApply,
}: EmployeesColumnsDrawerProps) {
	const t = useTranslations("employees");
	const [draft, setDraft] = useState<EmployeeColumnPreferences>(value);
	const [draggedId, setDraggedId] = useState<EmployeeColumnId | null>(null);

	useEffect(() => {
		if (open) {
			setDraft(value);
			setDraggedId(null);
		}
	}, [open, value]);

	const configMap = new Map(EMPLOYEE_COLUMN_CONFIGS.map((c) => [c.id, c]));
	const dataColumns = draft.order.filter((id) => id !== "actions");
	const visibleDataColumns = dataColumns.filter(
		(id) => !draft.hidden.includes(id),
	);
	const hasAtLeastOneVisible = visibleDataColumns.length > 0;

	function handleToggle(id: EmployeeColumnId, checked: boolean) {
		if (id === "actions") return;
		setDraft((prev) => ({
			...prev,
			hidden: checked
				? prev.hidden.filter((h) => h !== id)
				: [...prev.hidden, id],
		}));
	}

	function handleDrop(targetId: EmployeeColumnId) {
		if (!draggedId || draggedId === targetId || targetId === "actions") return;
		const sourceId = draggedId;
		if (sourceId === "actions") return;
		setDraft((prev) => {
			const rest = prev.order.filter((id) => id !== "actions");
			const fromIdx = rest.indexOf(sourceId);
			const toIdx = rest.indexOf(targetId);
			if (fromIdx === -1 || toIdx === -1) return prev;
			const next = [...rest];
			const [moved] = next.splice(fromIdx, 1);
			next.splice(toIdx, 0, moved);
			return { ...prev, order: ["actions", ...next] };
		});
		setDraggedId(null);
	}

	return (
		<Drawer direction="right" open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="flex h-full flex-col sm:max-w-md">
				<DrawerHeader className="border-b">
					<DrawerTitle>{t("customColumns.title")}</DrawerTitle>
					<DrawerDescription>
						{t("customColumns.description")}
					</DrawerDescription>
				</DrawerHeader>

				<ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-4">
					{draft.order.map((id) => {
						const cfg = configMap.get(id);
						if (!cfg) return null;
						const isLocked = Boolean(cfg.locked);
						const isVisible = !draft.hidden.includes(id);

						return (
							<li
								key={id}
								draggable={!isLocked}
								onDragStart={() => {
									if (!isLocked) setDraggedId(id);
								}}
								onDragOver={(e) => {
									if (!isLocked) e.preventDefault();
								}}
								onDrop={() => handleDrop(id)}
								onDragEnd={() => setDraggedId(null)}
								className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
									isLocked ? "bg-muted/40" : "bg-background"
								}`}
							>
								<div className="flex items-center gap-2.5">
									<GripVertical
										className={`size-4 ${
											isLocked
												? "text-muted-foreground/40"
												: "cursor-grab text-muted-foreground"
										}`}
									/>
									<span>{t(cfg.labelKey as Parameters<typeof t>[0])}</span>
								</div>
								<Switch
									checked={isLocked ? true : isVisible}
									disabled={isLocked}
									onCheckedChange={(checked) => handleToggle(id, checked)}
									aria-label={t(cfg.labelKey as Parameters<typeof t>[0])}
								/>
							</li>
						);
					})}

					{!hasAtLeastOneVisible ? (
						<p role="alert" className="pt-2 text-xs text-destructive">
							{t("customColumns.minOneWarning")}
						</p>
					) : null}
				</ul>

				<DrawerFooter className="flex-row items-center justify-between border-t">
					<Button
						type="button"
						variant="ghost"
						onClick={() => setDraft(getDefaultColumnPreferences(isSuperAdmin))}
					>
						{t("customColumns.reset")}
					</Button>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
						>
							{t("actions.cancel")}
						</Button>
						<Button
							type="button"
							disabled={!hasAtLeastOneVisible}
							onClick={() => {
								onApply(draft);
								onOpenChange(false);
							}}
						>
							{t("customColumns.apply")}
						</Button>
					</div>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}
