import { zodResolver } from "@hookform/resolvers/zod";
import { useLocation } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Textarea } from "#/components/ui/textarea";
import {
	SUPPORT_MESSAGE_MAX_LENGTH,
	SUPPORT_MESSAGE_MIN_LENGTH,
	SUPPORT_REQUEST_TYPES,
	SUPPORT_SUBJECT_MAX_LENGTH,
	SUPPORT_SUBJECT_MIN_LENGTH,
	type SupportRequestType,
} from "#/features/support/schemas";
import { submitSupportRequestFn } from "#/features/support/server";
import { useTranslations } from "#/i18n";

interface SupportDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

interface SupportFormValues {
	type: SupportRequestType | "";
	subject: string;
	message: string;
}

export function SupportDialog({ open, onOpenChange }: SupportDialogProps) {
	const t = useTranslations("dashboard");
	const pathname = useLocation({ select: (location) => location.pathname });

	const formSchema = useMemo(
		() =>
			z.object({
				type: z.enum(SUPPORT_REQUEST_TYPES, {
					error: t("support.validation.typeRequired"),
				}),
				subject: z
					.string()
					.trim()
					.min(SUPPORT_SUBJECT_MIN_LENGTH, {
						error: t("support.validation.subjectRequired"),
					})
					.max(SUPPORT_SUBJECT_MAX_LENGTH, {
						error: t("support.validation.subjectTooLong"),
					}),
				message: z
					.string()
					.trim()
					.min(SUPPORT_MESSAGE_MIN_LENGTH, {
						error: t("support.validation.messageRequired"),
					})
					.max(SUPPORT_MESSAGE_MAX_LENGTH, {
						error: t("support.validation.messageTooLong"),
					}),
			}),
		[t],
	);

	const {
		control,
		register,
		handleSubmit,
		watch,
		reset,
		formState: { errors, isSubmitting },
	} = useForm<SupportFormValues>({
		resolver: zodResolver(formSchema) as never,
		defaultValues: {
			type: "",
			subject: "",
			message: "",
		},
	});

	const messageValue = watch("message") ?? "";
	const messageLength = messageValue.length;
	const isNearLimit = messageLength >= SUPPORT_MESSAGE_MAX_LENGTH - 50;

	useEffect(() => {
		if (!open) {
			reset({ type: "", subject: "", message: "" });
		}
	}, [open, reset]);

	const handleOpenChange = (nextOpen: boolean) => {
		if (isSubmitting && !nextOpen) {
			return;
		}
		onOpenChange(nextOpen);
	};

	const onSubmit = handleSubmit(async (values) => {
		if (!values.type) {
			return;
		}

		try {
			await submitSupportRequestFn({
				data: {
					type: values.type,
					subject: values.subject,
					message: values.message,
					currentPath: pathname,
				},
			});
			toast.success(t("support.toast.success"));
			reset({ type: "", subject: "", message: "" });
			onOpenChange(false);
		} catch (error) {
			const message =
				error instanceof Error && error.message
					? error.message
					: t("support.toast.error");
			toast.error(message);
		}
	});

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("support.title")}</DialogTitle>
					<DialogDescription>{t("support.description")}</DialogDescription>
				</DialogHeader>

				<form onSubmit={onSubmit} className="space-y-4" noValidate>
					<div className="space-y-2">
						<Label htmlFor="support-type">
							{t("support.fields.typeLabel")}
						</Label>
						<Controller
							name="type"
							control={control}
							render={({ field }) => (
								<Select
									value={field.value}
									onValueChange={field.onChange}
									disabled={isSubmitting}
								>
									<SelectTrigger
										id="support-type"
										className="w-full"
										aria-invalid={Boolean(errors.type)}
									>
										<SelectValue
											placeholder={t("support.fields.typePlaceholder")}
										/>
									</SelectTrigger>
									<SelectContent>
										{SUPPORT_REQUEST_TYPES.map((typeOption) => (
											<SelectItem key={typeOption} value={typeOption}>
												{t(`support.types.${typeOption}`)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						/>
						{errors.type?.message && (
							<p className="text-xs text-destructive" role="alert">
								{errors.type.message}
							</p>
						)}
					</div>

					<div className="space-y-2">
						<Label htmlFor="support-subject">
							{t("support.fields.subjectLabel")}
						</Label>
						<Input
							id="support-subject"
							maxLength={SUPPORT_SUBJECT_MAX_LENGTH}
							placeholder={t("support.fields.subjectPlaceholder")}
							disabled={isSubmitting}
							aria-invalid={Boolean(errors.subject)}
							{...register("subject")}
						/>
						{errors.subject?.message && (
							<p className="text-xs text-destructive" role="alert">
								{errors.subject.message}
							</p>
						)}
					</div>

					<div className="space-y-2">
						<div className="flex items-center justify-between gap-2">
							<Label htmlFor="support-message">
								{t("support.fields.messageLabel")}
							</Label>
							<span
								className={`text-xs tabular-nums ${
									isNearLimit ? "text-destructive" : "text-muted-foreground"
								}`}
							>
								{t("support.fields.charCount", {
									count: messageLength,
									max: SUPPORT_MESSAGE_MAX_LENGTH,
								})}
							</span>
						</div>
						<Textarea
							id="support-message"
							rows={5}
							maxLength={SUPPORT_MESSAGE_MAX_LENGTH}
							placeholder={t("support.fields.messagePlaceholder")}
							disabled={isSubmitting}
							aria-invalid={Boolean(errors.message)}
							className="min-h-28 resize-y"
							{...register("message")}
						/>
						{errors.message?.message && (
							<p className="text-xs text-destructive" role="alert">
								{errors.message.message}
							</p>
						)}
					</div>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => handleOpenChange(false)}
							disabled={isSubmitting}
						>
							{t("support.actions.cancel")}
						</Button>
						<Button type="submit" disabled={isSubmitting}>
							{isSubmitting && (
								<Loader2 className="size-4 animate-spin" aria-hidden="true" />
							)}
							{isSubmitting
								? t("support.actions.submitting")
								: t("support.actions.submit")}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
