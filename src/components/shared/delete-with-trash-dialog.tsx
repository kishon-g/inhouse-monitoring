import { Loader2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import { Label } from "#/components/ui/label";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";

interface DeleteWithTrashDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	itemLabel?: string;
	count?: number;
	loading?: boolean;
	onConfirm: (permanent: boolean) => void | Promise<void>;
}

export function DeleteWithTrashDialog({
	open,
	onOpenChange,
	title,
	itemLabel,
	count = 1,
	loading = false,
	onConfirm,
}: DeleteWithTrashDialogProps) {
	const t = useTranslations("trash");
	const { permissions } = usePermissions();
	const canPermanentDelete = Boolean(permissions["trash.permanent_delete"]);
	const [permanent, setPermanent] = useState(false);
	const checkboxId = useId();

	useEffect(() => {
		if (!open) {
			setPermanent(false);
		}
	}, [open]);

	const description = permanent
		? count > 1
			? t("dialog.permanentDeleteWarningBulk", { count })
			: t("dialog.permanentDeleteWarning", {
					item: itemLabel ?? "",
				})
		: count > 1
			? t("dialog.softDeleteDescriptionBulk", { count })
			: t("dialog.softDeleteDescription", {
					item: itemLabel ?? "",
				});

	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				if (loading && !next) return;
				onOpenChange(next);
			}}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>

				{canPermanentDelete ? (
					<div className="flex items-start gap-2.5 rounded-md border border-border/70 bg-muted/30 p-3">
						<Checkbox
							id={checkboxId}
							checked={permanent}
							disabled={loading}
							onCheckedChange={(checked) => setPermanent(checked === true)}
						/>
						<Label
							htmlFor={checkboxId}
							className="cursor-pointer text-sm font-medium leading-snug"
						>
							{t("dialog.permanentCheckboxLabel")}
						</Label>
					</div>
				) : null}

				<AlertDialogFooter>
					<AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
					<Button
						type="button"
						variant="destructive"
						disabled={loading}
						onClick={() => onConfirm(permanent)}
					>
						{loading ? (
							<Loader2
								className="mr-1.5 size-4 animate-spin"
								aria-hidden="true"
							/>
						) : null}
						{permanent
							? t("dialog.deletePermanently")
							: t("dialog.moveToTrash")}
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
