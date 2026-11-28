import { Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";

interface ConfirmActionDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: string;
	note?: string;
	confirmLabel: string;
	cancelLabel: string;
	confirmVariant?: "default" | "destructive";
	loading?: boolean;
	confirmDisabled?: boolean;
	errorMessage?: string | null;
	expectedText?: string;
	inputLabel?: string;
	inputPlaceholder?: string;
	children?: ReactNode;
	onConfirm: () => void | Promise<void>;
}

export function ConfirmActionDialog({
	open,
	onOpenChange,
	title,
	description,
	note,
	confirmLabel,
	cancelLabel,
	confirmVariant = "default",
	loading = false,
	confirmDisabled = false,
	errorMessage = null,
	expectedText,
	inputLabel,
	inputPlaceholder,
	children,
	onConfirm,
}: ConfirmActionDialogProps) {
	const inputId = useId();
	const [typedText, setTypedText] = useState("");

	useEffect(() => {
		if (!open) {
			setTypedText("");
		}
	}, [open]);

	const textRequirementMet = expectedText
		? typedText.trim().toLowerCase() === expectedText.trim().toLowerCase()
		: true;

	const isConfirmDisabled = loading || confirmDisabled || !textRequirementMet;

	function handleOpenChange(nextOpen: boolean) {
		if (loading && !nextOpen) return;
		onOpenChange(nextOpen);
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent showCloseButton={!loading}>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
					{note ? <p className="pt-1 text-sm text-foreground">{note}</p> : null}
				</DialogHeader>

				<div className="space-y-4">
					{errorMessage ? (
						<p role="alert" className="text-sm text-destructive">
							{errorMessage}
						</p>
					) : null}

					{expectedText ? (
						<div className="space-y-2">
							{inputLabel ? (
								<Label htmlFor={inputId}>{inputLabel}</Label>
							) : null}
							<Input
								id={inputId}
								value={typedText}
								onChange={(event) => setTypedText(event.target.value)}
								placeholder={inputPlaceholder ?? expectedText}
								autoComplete="off"
								spellCheck={false}
								disabled={loading}
							/>
						</div>
					) : null}

					{children}
				</div>

				<DialogFooter className="gap-2 sm:justify-end">
					<Button
						type="button"
						variant={confirmVariant}
						disabled={isConfirmDisabled}
						onClick={onConfirm}
					>
						{loading ? (
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						) : null}
						{confirmLabel}
					</Button>
					<Button
						type="button"
						variant="outline"
						disabled={loading}
						onClick={() => handleOpenChange(false)}
					>
						{cancelLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
