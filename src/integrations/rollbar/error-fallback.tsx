import { useRollbar } from "@rollbar/react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { useTranslations } from "#/i18n";

export interface ErrorFallbackProps {
	error: Error | null;
	resetError: () => void;
}

export function ErrorFallback({ error, resetError }: ErrorFallbackProps) {
	const tCommon = useTranslations("common");
	const isDev = import.meta.env.DEV;

	return (
		<div className="flex min-h-[60vh] w-full items-center justify-center p-4">
			<Card className="w-full max-w-md">
				<CardHeader>
					<div className="flex items-center gap-2 text-destructive">
						<AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
						<CardTitle>{tCommon("errors.boundary.title")}</CardTitle>
					</div>
					<CardDescription>
						{tCommon("errors.boundary.description")}
					</CardDescription>
				</CardHeader>

				{isDev && error?.message ? (
					<CardContent>
						<pre className="max-h-40 overflow-auto rounded-md border bg-muted p-3 font-mono text-xs text-muted-foreground whitespace-pre-wrap break-words">
							{error.message}
						</pre>
					</CardContent>
				) : null}

				<CardFooter className="flex flex-wrap justify-end gap-2">
					<Button type="button" variant="outline" onClick={resetError}>
						<RotateCcw className="size-4" aria-hidden="true" />
						{tCommon("errors.boundary.tryAgain")}
					</Button>
					<Button
						type="button"
						onClick={() => {
							if (typeof window !== "undefined") {
								window.location.reload();
							}
						}}
					>
						<RefreshCw className="size-4" aria-hidden="true" />
						{tCommon("errors.boundary.reload")}
					</Button>
				</CardFooter>
			</Card>
		</div>
	);
}

/**
 * TanStack Router root `errorComponent` that forwards caught route/loader errors
 * to Rollbar and renders the shared localized fallback UI.
 */
export function RouteErrorFallback({ error, reset }: ErrorComponentProps) {
	const rollbar = useRollbar();
	const reportedErrorRef = useRef<unknown>(null);

	useEffect(() => {
		if (!error || reportedErrorRef.current === error) {
			return;
		}
		reportedErrorRef.current = error;
		if (error instanceof Error) {
			rollbar.error(error);
		} else {
			rollbar.error(new Error(String(error)), { rawError: error });
		}
	}, [error, rollbar]);

	return (
		<ErrorFallback
			error={error instanceof Error ? error : null}
			resetError={reset}
		/>
	);
}
