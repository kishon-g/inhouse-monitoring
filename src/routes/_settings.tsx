import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppTopbar } from "#/components/layout/app-topbar";
import { SettingsSidebar } from "#/components/layout/settings-sidebar";
import { getSessionFn } from "#/features/authentication/server";
import { PermissionsProvider } from "#/features/permissions/context";
import { getMyPermissionsFn } from "#/features/permissions/server";
import { usePageViewAudit } from "#/hooks/use-page-view-audit";
import { RollbarUserSync } from "#/integrations/rollbar";

const SIDEBAR_STORAGE_KEY = "inhouse_monitoring_sidebar_collapsed";

export const Route = createFileRoute("/_settings")({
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

		const { permissions } = await getMyPermissionsFn();

		return {
			session,
			user: session.user,
			permissions,
		};
	},
	component: SettingsLayout,
});

function SettingsLayout() {
	const { user, permissions } = Route.useRouteContext();
	usePageViewAudit("settings");
	const [mobileNavOpen, setMobileNavOpen] = useState(false);
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

	useEffect(() => {
		try {
			if (localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true") {
				setSidebarCollapsed(true);
			}
		} catch {
			// Ignore storage errors
		}
	}, []);

	function handleToggleSidebar() {
		setSidebarCollapsed((prev) => {
			const next = !prev;
			try {
				localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
			} catch {
				// Ignore storage errors
			}
			return next;
		});
	}

	return (
		<PermissionsProvider role={user.role} initialPermissions={permissions}>
			<RollbarUserSync user={user} />
			<div className="fixed inset-0 flex flex-col overflow-hidden bg-background">
				<AppTopbar user={user} onOpenMobileNav={() => setMobileNavOpen(true)} />

				<div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
					<SettingsSidebar
						role={user.role}
						collapsed={sidebarCollapsed}
						onToggleCollapsed={handleToggleSidebar}
						mobileOpen={mobileNavOpen}
						onMobileOpenChange={setMobileNavOpen}
					/>

					<main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
						<Outlet />
					</main>
				</div>
			</div>
		</PermissionsProvider>
	);
}
