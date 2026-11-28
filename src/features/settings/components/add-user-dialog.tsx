import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import type { UserRole } from "#/db/schema";
import {
	type AddUserInput,
	createAddUserSchema,
} from "#/features/settings/schemas";
import { createManagedUserFn } from "#/features/settings/server";
import { useTranslations } from "#/i18n";

interface AddUserDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	actorRole: UserRole;
	onUserCreated?: (created: {
		id: string;
		email: string;
		emailSent: boolean;
	}) => void;
}

export function AddUserDialog({
	open,
	onOpenChange,
	actorRole,
	onUserCreated,
}: AddUserDialogProps) {
	const queryClient = useQueryClient();
	const t = useTranslations("settings");
	const tDash = useTranslations("dashboard");

	const [errorMessage, setErrorMessage] = useState<string | null>(null);

	const creatableRoles: Array<"SUPER_ADMIN" | "ADMIN" | "USER"> =
		actorRole === "SUPER_ADMIN" ? ["SUPER_ADMIN", "ADMIN", "USER"] : ["USER"];

	const schema = useMemo(() => createAddUserSchema(t), [t]);

	const form = useForm<AddUserInput>({
		resolver: zodResolver(schema),
		mode: "onChange",
		defaultValues: {
			firstName: "",
			lastName: "",
			email: "",
			confirmEmail: "",
			role: "USER",
		},
	});

	useEffect(() => {
		if (!open) {
			form.reset();
			setErrorMessage(null);
		}
	}, [open, form]);

	async function onSubmit(values: AddUserInput) {
		setErrorMessage(null);
		try {
			const created = await createManagedUserFn({
				data: {
					firstName: values.firstName,
					lastName: values.lastName,
					email: values.email,
					role: values.role,
				},
			});
			onUserCreated?.({
				id: created.id,
				email: created.email,
				emailSent: created.emailSent,
			});
			await queryClient.invalidateQueries({ queryKey: ["settings", "users"] });
			if (created.emailSent) {
				toast.success(t("users.toasts.invited"));
			} else {
				toast.error(t("users.toasts.inviteEmailFailed"));
			}
			onOpenChange(false);
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("EMAIL_ALREADY_IN_USE")) {
				const err = t("errors.emailInUse");
				setErrorMessage(err);
				toast.error(err);
			} else if (message.includes("FORBIDDEN_ROLE")) {
				const err = t("errors.forbiddenRole");
				setErrorMessage(err);
				toast.error(err);
			} else {
				const err = t("errors.generic");
				setErrorMessage(err);
				toast.error(err);
			}
		}
	}

	const isSubmitting = form.formState.isSubmitting;

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (isSubmitting && !nextOpen) return;
				onOpenChange(nextOpen);
			}}
		>
			<DialogContent showCloseButton={!isSubmitting}>
				<DialogHeader>
					<DialogTitle>{t("users.addTitle")}</DialogTitle>
				</DialogHeader>

				{errorMessage ? (
					<p role="alert" className="text-sm text-destructive">
						{errorMessage}
					</p>
				) : null}

				<Form {...form}>
					<form
						onSubmit={form.handleSubmit(onSubmit)}
						className="space-y-4"
						noValidate
					>
						<div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
							<FormField
								control={form.control}
								name="firstName"
								render={({ field }) => (
									<FormItem>
										<FormLabel>{t("users.form.firstName")}</FormLabel>
										<FormControl>
											<Input
												maxLength={50}
												disabled={isSubmitting}
												{...field}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="lastName"
								render={({ field }) => (
									<FormItem>
										<FormLabel>{t("users.form.lastName")}</FormLabel>
										<FormControl>
											<Input
												maxLength={50}
												disabled={isSubmitting}
												{...field}
											/>
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
						</div>

						<FormField
							control={form.control}
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("users.form.email")}</FormLabel>
									<FormControl>
										<Input
											type="email"
											autoCapitalize="none"
											maxLength={254}
											spellCheck={false}
											disabled={isSubmitting}
											{...field}
										/>
									</FormControl>
									<FormDescription>
										{t("users.form.emailInviteHint")}
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>

						<FormField
							control={form.control}
							name="confirmEmail"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("users.form.confirmEmail")}</FormLabel>
									<FormControl>
										<Input
											type="email"
											autoCapitalize="none"
											maxLength={254}
											spellCheck={false}
											disabled={isSubmitting}
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>

						<FormField
							control={form.control}
							name="role"
							render={({ field }) => (
								<FormItem>
									<FormLabel>{t("users.form.role")}</FormLabel>
									<Select
										value={field.value}
										onValueChange={field.onChange}
										disabled={isSubmitting}
									>
										<FormControl>
											<SelectTrigger className="w-full">
												<SelectValue />
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											{creatableRoles.map((roleOption) => (
												<SelectItem key={roleOption} value={roleOption}>
													{roleOption === "SUPER_ADMIN"
														? tDash("roles.SUPER_ADMIN")
														: roleOption === "ADMIN"
															? tDash("roles.ADMIN")
															: tDash("roles.USER")}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									<FormMessage />
								</FormItem>
							)}
						/>

						<DialogFooter className="gap-2 pt-2 sm:justify-end">
							<Button
								type="submit"
								disabled={isSubmitting || !form.formState.isValid}
							>
								{isSubmitting ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("users.form.submit")}
							</Button>
							<Button
								type="button"
								variant="outline"
								disabled={isSubmitting}
								onClick={() => onOpenChange(false)}
							>
								{t("users.confirm.cancel")}
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
