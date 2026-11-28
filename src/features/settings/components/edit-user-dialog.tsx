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
	createEditUserSchema,
	type EditUserInput,
} from "#/features/settings/schemas";
import { updateManagedUserFn } from "#/features/settings/server";
import { useTranslations } from "#/i18n";

export interface EditableManagedUser {
	id: string;
	firstName: string | null;
	lastName: string | null;
	name: string;
	email: string;
	role: UserRole;
}

interface EditUserDialogProps {
	user: EditableManagedUser | null;
	onOpenChange: (open: boolean) => void;
	actorRole: UserRole;
}

function splitFallbackName(target: EditableManagedUser): {
	firstName: string;
	lastName: string;
} {
	if (target.firstName || target.lastName) {
		return {
			firstName: target.firstName ?? "",
			lastName: target.lastName ?? "",
		};
	}
	const parts = target.name.trim().split(/\s+/);
	return {
		firstName: parts[0] ?? "",
		lastName: parts.slice(1).join(" "),
	};
}

export function EditUserDialog({
	user,
	onOpenChange,
	actorRole,
}: EditUserDialogProps) {
	const queryClient = useQueryClient();
	const t = useTranslations("settings");
	const tDash = useTranslations("dashboard");

	const [errorMessage, setErrorMessage] = useState<string | null>(null);

	const canChangeRole = actorRole === "SUPER_ADMIN";
	const assignableRoles: Array<"SUPER_ADMIN" | "ADMIN" | "USER"> = canChangeRole
		? ["SUPER_ADMIN", "ADMIN", "USER"]
		: ["USER"];

	const schema = useMemo(() => createEditUserSchema(t), [t]);

	const form = useForm<EditUserInput>({
		resolver: zodResolver(schema),
		mode: "onChange",
		defaultValues: {
			firstName: "",
			lastName: "",
			email: "",
			role: "USER",
		},
	});

	useEffect(() => {
		if (user) {
			const { firstName, lastName } = splitFallbackName(user);
			form.reset({
				firstName,
				lastName,
				email: user.email,
				role: user.role,
			});
			setErrorMessage(null);
		}
	}, [user, form]);

	async function onSubmit(values: EditUserInput) {
		if (!user) return;
		setErrorMessage(null);
		try {
			await updateManagedUserFn({
				data: {
					targetUserId: user.id,
					firstName: values.firstName,
					lastName: values.lastName,
					email: values.email,
					role: canChangeRole ? values.role : user.role,
				},
			});
			toast.success(t("users.toasts.updated"));
			await queryClient.invalidateQueries({ queryKey: ["settings", "users"] });
			onOpenChange(false);
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("EMAIL_ALREADY_IN_USE")) {
				setErrorMessage(t("errors.emailInUse"));
			} else if (message.includes("LAST_SUPER_ADMIN")) {
				setErrorMessage(t("errors.lastSuperAdmin"));
			} else if (message.includes("FORBIDDEN_ROLE")) {
				setErrorMessage(t("errors.forbiddenRole"));
			} else {
				setErrorMessage(t("errors.generic"));
			}
		}
	}

	const isSubmitting = form.formState.isSubmitting;
	const watchedRole = form.watch("role");
	const watchedEmail = form.watch("email");
	const willRevokeSessions =
		Boolean(user) &&
		(watchedRole !== user?.role ||
			watchedEmail.trim().toLowerCase() !== user?.email.toLowerCase());

	return (
		<Dialog
			open={Boolean(user)}
			onOpenChange={(nextOpen) => {
				if (isSubmitting && !nextOpen) return;
				onOpenChange(nextOpen);
			}}
		>
			<DialogContent showCloseButton={!isSubmitting}>
				<DialogHeader>
					<DialogTitle>{t("users.editTitle")}</DialogTitle>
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
										disabled={isSubmitting || !canChangeRole}
									>
										<FormControl>
											<SelectTrigger className="w-full">
												<SelectValue />
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											{assignableRoles.map((roleOption) => (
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
									{!canChangeRole ? (
										<FormDescription>
											{t("users.form.roleLockedHint")}
										</FormDescription>
									) : null}
									<FormMessage />
								</FormItem>
							)}
						/>

						{willRevokeSessions ? (
							<p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
								{t("users.form.sessionRevokeNotice")}
							</p>
						) : null}

						<DialogFooter className="gap-2 pt-2 sm:justify-end">
							<Button
								type="submit"
								disabled={
									isSubmitting ||
									!form.formState.isDirty ||
									!form.formState.isValid
								}
							>
								{isSubmitting ? (
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
								) : null}
								{t("users.form.saveChanges")}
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
