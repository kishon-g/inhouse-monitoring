import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "#/i18n";

const mocks = vi.hoisted(() => ({
	useRollbarPerson: vi.fn(),
	rollbarError: vi.fn(),
	providerProps: null as Record<string, unknown> | null,
	boundaryProps: null as Record<string, unknown> | null,
	buttonClicks: [] as Array<() => void>,
}));

vi.mock("#/components/ui/button", () => ({
	Button: ({
		children,
		onClick,
	}: {
		children?: ReactNode;
		onClick?: () => void;
	}) => {
		if (onClick) mocks.buttonClicks.push(onClick);
		return <button type="button">{children}</button>;
	},
}));

vi.mock("@rollbar/react", () => ({
	Provider: ({
		children,
		...props
	}: {
		children?: ReactNode;
		[key: string]: unknown;
	}) => {
		mocks.providerProps = props;
		return <div data-testid="rollbar-provider">{children}</div>;
	},
	ErrorBoundary: ({
		children,
		...props
	}: {
		children?: ReactNode;
		[key: string]: unknown;
	}) => {
		mocks.boundaryProps = props;
		return <div data-testid="rollbar-boundary">{children}</div>;
	},
	useRollbarPerson: mocks.useRollbarPerson,
	useRollbar: () => ({ error: mocks.rollbarError }),
}));

import {
	ErrorFallback,
	RollbarAppProvider,
	RollbarUserSync,
	RouteErrorFallback,
} from "#/integrations/rollbar";

describe("ADR-014 RollbarAppProvider, RollbarUserSync & ErrorFallback", () => {
	const originalWindow = (globalThis as { window?: unknown }).window;

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.providerProps = null;
		mocks.boundaryProps = null;
		mocks.buttonClicks = [];
	});

	afterEach(() => {
		if (originalWindow === undefined) {
			delete (globalThis as { window?: unknown }).window;
		} else {
			(globalThis as { window?: unknown }).window = originalWindow;
		}
	});

	it("RollbarAppProvider wraps children with SSR-safe Provider config and ErrorBoundary", () => {
		const html = renderToStaticMarkup(
			<I18nProvider initialLocale="en">
				<RollbarAppProvider>
					<span>App Content</span>
				</RollbarAppProvider>
			</I18nProvider>,
		);

		expect(html).toContain("App Content");
		expect(mocks.providerProps?.config).toMatchObject({
			enabled: false,
			captureUncaught: false,
			captureUnhandledRejections: false,
		});
		expect(mocks.boundaryProps?.fallbackUI).toBe(ErrorFallback);
	});

	it("RollbarUserSync attaches staff id and optional email to Rollbar person context", () => {
		renderToStaticMarkup(
			<RollbarUserSync user={{ id: "staff-1", email: "admin@example.com" }} />,
		);
		expect(mocks.useRollbarPerson).toHaveBeenCalledWith({
			id: "staff-1",
			email: "admin@example.com",
		});

		renderToStaticMarkup(
			<RollbarUserSync user={{ id: "staff-2", email: null }} />,
		);
		expect(mocks.useRollbarPerson).toHaveBeenLastCalledWith({ id: "staff-2" });
	});

	it("ErrorFallback renders localized UI, dev error details, and wires Try again & Reload actions", () => {
		const resetError = vi.fn();
		const html = renderToStaticMarkup(
			<I18nProvider initialLocale="en">
				<ErrorFallback
					error={new Error("Unexpected render crash")}
					resetError={resetError}
				/>
			</I18nProvider>,
		);

		expect(html).toContain("Something went wrong");
		expect(html).toContain("Try again");
		expect(html).toContain("Reload page");
		expect(html).toContain("Unexpected render crash");

		// Without error message
		const htmlNoErr = renderToStaticMarkup(
			<I18nProvider initialLocale="en">
				<ErrorFallback error={null} resetError={resetError} />
			</I18nProvider>,
		);
		expect(htmlNoErr).not.toContain("<pre");

		// Exercise Try again and Reload button click handlers
		const reload = vi.fn();
		(globalThis as { window?: unknown }).window = { location: { reload } };
		expect(mocks.buttonClicks.length).toBeGreaterThanOrEqual(2);
		mocks.buttonClicks[0]?.();
		expect(resetError).toHaveBeenCalledTimes(1);
		mocks.buttonClicks[1]?.();
		expect(reload).toHaveBeenCalledTimes(1);
	});

	it("RouteErrorFallback renders ErrorFallback for both Error and non-Error thrown values", () => {
		const reset = vi.fn();
		const htmlErr = renderToStaticMarkup(
			<I18nProvider initialLocale="en">
				<RouteErrorFallback
					error={new Error("Loader failed")}
					reset={reset}
					info={{ componentStack: "" }}
				/>
			</I18nProvider>,
		);
		expect(htmlErr).toContain("Loader failed");

		const htmlNonErr = renderToStaticMarkup(
			<I18nProvider initialLocale="en">
				<RouteErrorFallback
					error={"plain string error" as unknown as Error}
					reset={reset}
					info={{ componentStack: "" }}
				/>
			</I18nProvider>,
		);
		expect(htmlNonErr).toContain("Something went wrong");
		expect(htmlNonErr).not.toContain("<pre");
	});
});
