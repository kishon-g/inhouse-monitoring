import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSessionFn } from "#/features/authentication/server";

export const Route = createFileRoute("/")({
	beforeLoad: async () => {
		const session = await getSessionFn();

		if (!session) {
			throw redirect({ to: "/login" });
		}

		if (session.user.mustChangePassword) {
			throw redirect({ to: "/change-password" });
		}

		if (!session.user.twoFactorEnabled) {
			throw redirect({ to: "/setup-2fa" });
		}

		throw redirect({ to: "/dashboard" });
	},
	component: () => null,
});
