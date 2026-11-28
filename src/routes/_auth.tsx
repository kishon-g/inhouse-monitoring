import {
	createFileRoute,
	Outlet,
	redirect,
	useMatches,
} from "@tanstack/react-router";
import { useState } from "react";
import { LanguageSwitcher } from "#/components/shared/language-switcher";
import { Logo } from "#/components/shared/logo";
import { ThemeToggle } from "#/components/shared/theme-toggle";
import { AuthLayoutWidthContext } from "#/features/authentication/auth-layout-context";
import { getSessionFn } from "#/features/authentication/server";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/_auth")({
	beforeLoad: async ({ location }) => {
		const session = await getSessionFn();

		if (session?.user.mustChangePassword) {
			if (location.pathname !== "/change-password") {
				throw redirect({ to: "/change-password" });
			}
			return;
		}

		if (session?.user.twoFactorEnabled && location.pathname !== "/setup-2fa") {
			throw redirect({ to: "/dashboard" });
		}

		if (
			session &&
			!session.user.twoFactorEnabled &&
			location.pathname !== "/setup-2fa"
		) {
			throw redirect({ to: "/setup-2fa" });
		}
	},
	component: AuthLayout,
});

function AuthLayout() {
	const [overrideWide, setOverrideWide] = useState(false);
	const isChallengeRoute = useMatches({
		select: (matches) =>
			matches.some((match) => match.routeId === "/_auth/auth/challenge/"),
	});
	const isWideAuthView = isChallengeRoute || overrideWide;

	return (
		<AuthLayoutWidthContext.Provider value={setOverrideWide}>
			<div className="flex min-h-svh flex-col bg-background">
				<header className="flex w-full items-center justify-end gap-1 px-4 py-4 sm:gap-1.5 sm:px-6">
					<LanguageSwitcher />
					<ThemeToggle />
				</header>
				<main className="flex flex-1 flex-col items-center justify-center px-6 pb-16 pt-4">
					<div
						className={cn(
							"w-full space-y-8",
							isWideAuthView ? "max-w-2xl" : "max-w-sm",
						)}
					>
						<Logo />
						<Outlet />
					</div>
				</main>
			</div>
		</AuthLayoutWidthContext.Provider>
	);
}
