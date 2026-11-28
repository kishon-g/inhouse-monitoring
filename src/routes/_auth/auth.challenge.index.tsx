import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	ArrowLeft,
	ChevronRight,
	KeyRound,
	Mail,
	ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Separator } from "#/components/ui/separator";
import { cancelPendingTwoFactorChallengeFn } from "#/features/authentication/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_auth/auth/challenge/")({
	component: TwoFactorChallengeChooserPage,
});

function getInitials(name: string, email: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
	}
	if (parts.length === 1 && parts[0].length > 0) {
		return parts[0].slice(0, 2).toUpperCase();
	}
	return email.slice(0, 2).toUpperCase();
}

function TwoFactorChallengeChooserPage() {
	const { pendingUser } = Route.useRouteContext();
	const navigate = useNavigate();
	const t = useTranslations("auth");
	const [cancelling, setCancelling] = useState(false);

	const displayName =
		pendingUser.firstName.trim() ||
		pendingUser.name.trim() ||
		pendingUser.email;
	const initials = getInitials(pendingUser.name, pendingUser.email);

	async function handleBackToSignIn() {
		setCancelling(true);
		try {
			await cancelPendingTwoFactorChallengeFn();
		} finally {
			await navigate({ to: "/login", replace: true });
		}
	}

	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<button
					type="button"
					className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
					onClick={handleBackToSignIn}
					disabled={cancelling}
				>
					<ArrowLeft className="size-3.5" aria-hidden="true" />
					{t("verify2fa.backToSignIn")}
				</button>
				<h1 className="text-2xl font-semibold text-foreground">
					{t("verify2fa.title")}
				</h1>
			</div>

			<div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.25fr)] md:gap-10">
				<div className="flex flex-col items-start gap-4">
					<Avatar className="size-16 border border-border">
						{pendingUser.image ? (
							<AvatarImage src={pendingUser.image} alt={pendingUser.name} />
						) : null}
						<AvatarFallback className="text-lg font-semibold">
							{initials}
						</AvatarFallback>
					</Avatar>

					<div className="min-w-0 space-y-1">
						<h2 className="text-2xl font-semibold leading-snug text-foreground break-words">
							{t("verify2fa.greeting", { name: displayName })}
						</h2>
						<p className="text-sm text-muted-foreground break-all">
							{pendingUser.email}
						</p>
					</div>
				</div>

				<Separator
					orientation="vertical"
					className="hidden h-auto self-stretch md:block"
				/>
				<Separator orientation="horizontal" className="md:hidden" />

				<nav aria-label={t("verify2fa.methodsNavLabel")}>
					<ul className="space-y-3">
						<li>
							{pendingUser.hasAuthenticator ? (
								<Link
									to="/auth/challenge/authenticator"
									className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								>
									<span className="flex items-center gap-3">
										<ShieldCheck
											className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
											aria-hidden="true"
										/>
										<span className="text-sm font-medium text-foreground">
											{t("verify2fa.options.authenticator")}
										</span>
									</span>
									<ChevronRight
										className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
										aria-hidden="true"
									/>
								</Link>
							) : (
								<Link
									to="/auth/challenge/email"
									search={{ afterVerify: "setup-2fa" }}
									className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								>
									<span className="flex items-center gap-3">
										<ShieldCheck
											className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
											aria-hidden="true"
										/>
										<span className="flex flex-col">
											<span className="text-sm font-medium text-foreground">
												{t("verify2fa.options.authenticator")}
											</span>
											<span className="text-xs text-muted-foreground">
												{t("verify2fa.options.authenticatorNeedsSetup")}
											</span>
										</span>
									</span>
									<ChevronRight
										className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
										aria-hidden="true"
									/>
								</Link>
							)}
						</li>

						<li>
							<Link
								to="/auth/challenge/email"
								className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
							>
								<span className="flex items-center gap-3">
									<Mail
										className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
										aria-hidden="true"
									/>
									<span className="text-sm font-medium text-foreground">
										{t("verify2fa.options.emailOtp")}
									</span>
								</span>
								<ChevronRight
									className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
									aria-hidden="true"
								/>
							</Link>
						</li>

						{pendingUser.hasAuthenticator ? (
							<li>
								<Link
									to="/auth/challenge/backup-code"
									className="group flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								>
									<span className="flex items-center gap-3">
										<KeyRound
											className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
											aria-hidden="true"
										/>
										<span className="text-sm font-medium text-foreground">
											{t("verify2fa.options.backupCodes")}
										</span>
									</span>
									<ChevronRight
										className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
										aria-hidden="true"
									/>
								</Link>
							</li>
						) : null}
					</ul>
				</nav>
			</div>
		</div>
	);
}
