import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
	Circle,
	CircleCheck,
	CircleX,
	Eye,
	EyeOff,
	Loader2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import { consumeLoginOnboardingPassword } from "#/features/authentication/onboarding-handoff";
import {
	createResetPasswordSchema,
	type ResetPasswordInput,
} from "#/features/authentication/schemas";
import {
	completeInitialPasswordChangeFn,
	getSessionFn,
} from "#/features/authentication/server";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_auth/change-password")({
	beforeLoad: async () => {
		const session = await getSessionFn();

		if (!session) {
			throw redirect({ to: "/login" });
		}

		if (!session.user.mustChangePassword) {
			throw redirect({
				to: session.user.twoFactorEnabled ? "/dashboard" : "/setup-2fa",
			});
		}

		return { user: session.user };
	},
	component: ChangeTemporaryPasswordPage,
});

function ChangeTemporaryPasswordPage() {
	const navigate = useNavigate();
	const t = useTranslations("auth");

	const [showNew, setShowNew] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);

	const schema = useMemo(() => createResetPasswordSchema(t), [t]);

	const form = useForm<ResetPasswordInput>({
		resolver: zodResolver(schema),
		mode: "onChange",
		defaultValues: { newPassword: "", confirmPassword: "" },
	});

	const newPasswordValue = form.watch("newPassword");
	const confirmPasswordValue = form.watch("confirmPassword");
	const hasStartedNewPassword = newPasswordValue.length > 0;

	const passwordCriteria = [
		{
			id: "minLength",
			label: t("resetPassword.criteria.minLength"),
			met: newPasswordValue.length >= 12,
			touched: hasStartedNewPassword,
		},
		{
			id: "uppercase",
			label: t("resetPassword.criteria.uppercase"),
			met: /[A-Z]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "lowercase",
			label: t("resetPassword.criteria.lowercase"),
			met: /[a-z]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "number",
			label: t("resetPassword.criteria.number"),
			met: /\d/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
		{
			id: "special",
			label: t("resetPassword.criteria.special"),
			met: /[^A-Za-z0-9]/.test(newPasswordValue),
			touched: hasStartedNewPassword,
		},
	];

	const passwordsMatch =
		confirmPasswordValue.length > 0 &&
		newPasswordValue === confirmPasswordValue;

	const canSubmit =
		passwordCriteria.every((item) => item.met) &&
		passwordsMatch &&
		!form.formState.isSubmitting;

	async function onSubmit(values: ResetPasswordInput) {
		try {
			await completeInitialPasswordChangeFn({
				data: { newPassword: values.newPassword },
			});
			consumeLoginOnboardingPassword();
			await authClient.signOut().catch(() => undefined);
			toast.success(t("changePassword.successToast"));
			await navigate({ to: "/login", replace: true });
		} catch {
			toast.error(t("changePassword.errors.generic"));
		}
	}

	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<h1 className="text-2xl font-semibold text-foreground">
					{t("changePassword.title")}
				</h1>
				<p className="text-sm text-muted-foreground">
					{t("changePassword.description")}
				</p>
			</div>

			<Form {...form}>
				<form
					onSubmit={form.handleSubmit(onSubmit)}
					className="space-y-4"
					noValidate
				>
					<FormField
						control={form.control}
						name="newPassword"
						render={({ field }) => (
							<FormItem>
								<FormLabel>{t("resetPassword.newPassword")}</FormLabel>
								<FormControl>
									<div className="relative">
										<Input
											type={showNew ? "text" : "password"}
											autoComplete="new-password"
											className="pr-10"
											disabled={form.formState.isSubmitting}
											{...field}
										/>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
											onClick={() => setShowNew((prev) => !prev)}
											aria-label={
												showNew
													? t("login.hidePassword")
													: t("login.showPassword")
											}
										>
											{showNew ? (
												<EyeOff className="size-4" aria-hidden="true" />
											) : (
												<Eye className="size-4" aria-hidden="true" />
											)}
										</Button>
									</div>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>

					<FormField
						control={form.control}
						name="confirmPassword"
						render={({ field }) => (
							<FormItem>
								<FormLabel>{t("resetPassword.confirmPassword")}</FormLabel>
								<FormControl>
									<div className="relative">
										<Input
											type={showConfirm ? "text" : "password"}
											autoComplete="new-password"
											className="pr-10"
											disabled={form.formState.isSubmitting}
											{...field}
										/>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
											onClick={() => setShowConfirm((prev) => !prev)}
											aria-label={
												showConfirm
													? t("login.hidePassword")
													: t("login.showPassword")
											}
										>
											{showConfirm ? (
												<EyeOff className="size-4" aria-hidden="true" />
											) : (
												<Eye className="size-4" aria-hidden="true" />
											)}
										</Button>
									</div>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>

					<div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
						<p className="text-xs font-medium text-muted-foreground">
							{t("resetPassword.criteriaHeading")}
						</p>
						<ul className="space-y-1.5 text-xs">
							{passwordCriteria.map((item) => (
								<li key={item.id} className="flex items-center gap-2">
									{item.met ? (
										<CircleCheck
											className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
											aria-hidden="true"
										/>
									) : item.touched ? (
										<CircleX
											className="size-3.5 shrink-0 text-destructive"
											aria-hidden="true"
										/>
									) : (
										<Circle
											className="size-3.5 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									)}
									<span
										className={
											item.met
												? "text-emerald-700 dark:text-emerald-400"
												: item.touched
													? "text-destructive"
													: "text-muted-foreground"
										}
									>
										{item.label}
									</span>
								</li>
							))}
							<li className="flex items-center gap-2">
								{passwordsMatch ? (
									<CircleCheck
										className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
										aria-hidden="true"
									/>
								) : confirmPasswordValue.length > 0 ? (
									<CircleX
										className="size-3.5 shrink-0 text-destructive"
										aria-hidden="true"
									/>
								) : (
									<Circle
										className="size-3.5 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
								)}
								<span
									className={
										passwordsMatch
											? "text-emerald-700 dark:text-emerald-400"
											: confirmPasswordValue.length > 0
												? "text-destructive"
												: "text-muted-foreground"
									}
								>
									{t("resetPassword.criteria.match")}
								</span>
							</li>
						</ul>
					</div>

					<Button type="submit" className="w-full" disabled={!canSubmit}>
						{form.formState.isSubmitting ? (
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						) : null}
						{t("changePassword.submit")}
					</Button>
				</form>
			</Form>
		</div>
	);
}
