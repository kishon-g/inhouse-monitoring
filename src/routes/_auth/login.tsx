import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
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
import {
	consumeLoginOnboardingPassword,
	setLoginOnboardingPassword,
} from "#/features/authentication/onboarding-handoff";
import {
	createLoginSchema,
	type LoginInput,
} from "#/features/authentication/schemas";
import { getSessionFn } from "#/features/authentication/server";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

export const Route = createFileRoute("/_auth/login")({
	component: LoginPage,
});

function LoginPage() {
	const navigate = useNavigate();
	const t = useTranslations("auth");
	const [showPassword, setShowPassword] = useState(false);

	const loginSchema = useMemo(() => createLoginSchema(t), [t]);

	const form = useForm<LoginInput>({
		resolver: zodResolver(loginSchema),
		defaultValues: {
			email: "",
			password: "",
		},
	});

	const isSubmitting = form.formState.isSubmitting;

	async function onSubmit(values: LoginInput) {
		const { data, error } = await authClient.signIn.email({
			email: values.email.trim().toLowerCase(),
			password: values.password,
		});

		if (error) {
			toast.error(
				t(
					error.status === 429
						? "login.errors.rateLimited"
						: "login.errors.invalidCredentials",
				),
			);
			return;
		}

		if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
			setLoginOnboardingPassword(values.password);
			await navigate({ to: "/auth/challenge" });
			return;
		}

		const session = await getSessionFn();
		if (session?.user.mustChangePassword) {
			consumeLoginOnboardingPassword();
			await navigate({ to: "/change-password" });
			return;
		}

		setLoginOnboardingPassword(values.password);
		await navigate({ to: "/setup-2fa" });
	}

	return (
		<div className="space-y-6">
			<h1 className="text-2xl font-semibold text-foreground">
				{t("login.title")}
			</h1>

			<Form {...form}>
				<form
					onSubmit={form.handleSubmit(onSubmit)}
					className="space-y-4"
					noValidate
				>
					<FormField
						control={form.control}
						name="email"
						render={({ field }) => (
							<FormItem>
								<FormLabel>{t("login.email")}</FormLabel>
								<FormControl>
									<Input
										type="email"
										autoComplete="email"
										autoCapitalize="none"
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
						name="password"
						render={({ field }) => (
							<FormItem>
								<div className="flex items-center justify-between gap-2">
									<FormLabel>{t("login.password")}</FormLabel>
									<Link
										to="/forgot-password"
										className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
									>
										{t("login.forgotPassword")}
									</Link>
								</div>
								<FormControl>
									<div className="relative">
										<Input
											type={showPassword ? "text" : "password"}
											autoComplete="current-password"
											className="pr-10"
											disabled={isSubmitting}
											{...field}
										/>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="absolute top-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground"
											onClick={() => setShowPassword((prev) => !prev)}
											aria-label={
												showPassword
													? t("login.hidePassword")
													: t("login.showPassword")
											}
											disabled={isSubmitting}
										>
											{showPassword ? (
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

					<Button type="submit" className="w-full" disabled={isSubmitting}>
						{isSubmitting ? (
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						) : null}
						{t("login.submit")}
					</Button>
				</form>
			</Form>
		</div>
	);
}
