import { createFileRoute } from "@tanstack/react-router";
import { LayoutDashboard } from "lucide-react";
import { AccessDenied } from "#/components/shared/access-denied";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty";
import { usePermissions } from "#/features/permissions/context";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/dashboard")({
	component: DashboardOverviewPage,
});

function DashboardOverviewPage() {
	const t = useTranslations("dashboard");
	const { can } = usePermissions();
	const canViewDashboard = can("dashboard.overview.view");

	if (!canViewDashboard) {
		return <AccessDenied backTo="/settings/profile" />;
	}

	return (
		<div className="flex flex-1 flex-col gap-8">
			<h1 className="text-2xl font-semibold text-foreground">
				{t("overview.title")}
			</h1>
			<div className="flex flex-1 items-center justify-center">
				<Empty>
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<LayoutDashboard className="size-5" aria-hidden="true" />
						</EmptyMedia>
						<EmptyTitle>{t("overview.empty.noDataTitle")}</EmptyTitle>
						<EmptyDescription>
							{t("overview.empty.noDataDescription")}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			</div>
		</div>
	);
}
