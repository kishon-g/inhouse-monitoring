import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { recordPageViewFn } from "#/features/settings/server";

export function usePageViewAudit(routeGroup: "app" | "settings") {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const search = useRouterState({
		select: (s) => s.location.search as Record<string, unknown>,
	});
	const mode = search?.mode === "edit" ? "edit" : undefined;

	const lastTrackedRef = useRef<string | null>(null);

	useEffect(() => {
		const trackingKey = `${pathname}|${mode ?? ""}`;
		if (lastTrackedRef.current === trackingKey) {
			return;
		}
		lastTrackedRef.current = trackingKey;

		void recordPageViewFn({
			data: {
				pathname,
				routeGroup,
				...(mode ? { mode } : {}),
			},
		}).catch(() => {
			// Fail open: never interrupt user navigation on audit write errors
		});
	}, [pathname, mode, routeGroup]);
}
