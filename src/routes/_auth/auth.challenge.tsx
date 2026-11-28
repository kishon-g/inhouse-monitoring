import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getPendingTwoFactorChallengeFn } from "#/features/authentication/server";

export const Route = createFileRoute("/_auth/auth/challenge")({
	beforeLoad: async () => {
		const pendingUser = await getPendingTwoFactorChallengeFn();

		if (!pendingUser) {
			throw redirect({ to: "/login", replace: true });
		}

		return { pendingUser };
	},
	component: TwoFactorChallengeLayout,
});

function TwoFactorChallengeLayout() {
	return <Outlet />;
}
