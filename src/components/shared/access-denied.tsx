import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty";
import { useTranslations } from "#/i18n";

interface AccessDeniedProps {
	backTo?: "/dashboard" | "/settings/profile";
}

export function AccessDenied({
	backTo = "/settings/profile",
}: AccessDeniedProps) {
	const t = useTranslations("settings");

	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<Empty>
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<ShieldAlert className="size-5" aria-hidden="true" />
					</EmptyMedia>
					<EmptyTitle>{t("accessControl.accessDenied.title")}</EmptyTitle>
					<EmptyDescription>
						{t("accessControl.accessDenied.description")}
					</EmptyDescription>
				</EmptyHeader>
				<EmptyContent>
					<Button asChild variant="outline" size="sm">
						<Link to={backTo}>
							{backTo === "/dashboard"
								? t("accessControl.accessDenied.backToDashboard")
								: t("accessControl.accessDenied.backToProfile")}
						</Link>
					</Button>
				</EmptyContent>
			</Empty>
		</div>
	);
}
