import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ArrowLeft,
	Circle,
	CircleCheck,
	CircleX,
	Eye,
	EyeOff,
	Link2Off,
	Loader2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
import {
	createResetPasswordSchema,
	type ResetPasswordInput,
} from "#/features/authentication/schemas";
import {
	completePasswordResetFn,
	validatePasswordResetTokenFn,
} from "#/features/authentication/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_auth/reset-password")({
	validateSearch: (search: Record<string, unknown>): { token?: string } => ({
		token: typeof search.token === "string" ? search.token : undefined,
	}),
	component: ResetPasswordPage,
});

function ResetPasswordPage() {
	const { token: initialToken } = Route.useSearch();
	const navigate = useNavigate();
	const t = useTranslations("auth");

	const [token] = useState(() => initialToken?.trim() ?? "");
	const [status, setStatus] = useState<"checking" | "valid" | "invalid">(
		token ? "checking" : "invalid",
	);
	const [showNew, setShowNew] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);

	useEffect(() => {
		// Scrub raw token from browser history and Referer headers
		if (typeof window !== "undefined" && window.location.search) {
			window.history.replaceState(null, "", window.location.pathname);
		}
	}, []);

	useEffect(() => {
		if (!token) {
			setStatus("invalid");
			return;
		}
		let active = true;
		validatePasswordResetTokenFn({ data: { token } })
			.then((res) => {
				if (!active) return;
				setStatus(res.valid ? "valid" : "invalid");
			})
			.catch(() => {
				if (!active) return;
				setStatus("invalid");
			});
		return () => {
			active = false;
		};
	}, [token]);

	const resetSchema = useMemo(() => createResetPasswordSchema(t), [t]);

	const form = useForm<ResetPasswordInput>({
		resolver: zodResolver(resetSchema),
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
			await completePasswordResetFn({
				data: { token, newPassword: values.newPassword },
			});
			toast.success(t("resetPassword.successToast"));
			await navigate({ to: "/login" });
		} catch (error) {
			const msg = error instanceof Error ? error.message : "";
			if (msg.includes("TOKEN_INVALID_OR_EXPIRED")) {
				setStatus("invalid");
				toast.error(t("resetPassword.errors.tokenExpired"));
			} else {
				toast.error(t("resetPassword.errors.generic"));
			}
		}
	}

	if (status === "checking") {
		return (
			<div className="flex flex-col items-center gap-3 py-8 text-center">
				<Loader2
					className="size-5 animate-spin text-muted-foreground"
					aria-hidden="true"
				/>
				<p className="text-sm text-muted-foreground">
					{t("resetPassword.checking")}
				</p>
			</div>
		);
	}

	if (status === "invalid") {
		return (
			<div className="space-y-6">
				<div className="space-y-2">
					<Link
						to="/login"
						className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
					>
						<ArrowLeft className="size-3.5" aria-hidden="true" />
						{t("resetPassword.backToSignIn")}
					</Link>
					<div className="space-y-2">
						<div className="inline-flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
							<Link2Off className="size-5" aria-hidden="true" />
						</div>
						<h1 className="text-2xl font-semibold text-foreground">
							{t("resetPassword.invalidTitle")}
						</h1>
						<p className="text-sm text-muted-foreground">
							{t("resetPassword.invalidDescription")}
						</p>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<Link
					to="/login"
					className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
				>
					<ArrowLeft className="size-3.5" aria-hidden="true" />
					{t("resetPassword.backToSignIn")}
				</Link>
				<h1 className="text-2xl font-semibold text-foreground">
					{t("resetPassword.title")}
				</h1>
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
						{t("resetPassword.submit")}
					</Button>
				</form>
			</Form>
		</div>
	);
}
