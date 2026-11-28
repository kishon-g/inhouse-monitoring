import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "#/i18n/config";

const mocks = vi.hoisted(() => ({
	locale: "en" as Locale,
	setLocale: vi.fn(),
	onSelectHandlers: new Map<string, () => void>(),
}));

vi.mock("#/i18n", async () => {
	const actual = await vi.importActual<typeof import("#/i18n")>("#/i18n");
	return {
		...actual,
		useI18n: () => ({
			locale: mocks.locale,
			setLocale: mocks.setLocale,
		}),
		useTranslations: (ns: "common") => actual.getTranslator(mocks.locale, ns),
	};
});

vi.mock("#/components/ui/dropdown-menu", () => ({
	DropdownMenu: ({ children }: { children: ReactNode }) => (
		<div data-testid="dropdown-menu">{children}</div>
	),
	DropdownMenuTrigger: ({ children }: { children: ReactNode }) => (
		<div data-testid="dropdown-trigger">{children}</div>
	),
	DropdownMenuContent: ({ children }: { children: ReactNode }) => (
		<div data-testid="dropdown-content">{children}</div>
	),
	DropdownMenuItem: ({
		children,
		onSelect,
	}: {
		children: ReactNode;
		onSelect?: () => void;
	}) => {
		const html = renderToStaticMarkup(children);
		const label = html.replace(/<[^>]+>/g, "").trim();
		if (onSelect) {
			mocks.onSelectHandlers.set(label, onSelect);
		}
		return (
			<div role="menuitem" tabIndex={-1}>
				{children}
			</div>
		);
	},
}));

import { LanguageSwitcher } from "#/components/shared/language-switcher";

describe("LanguageSwitcher component (ADR-004)", () => {
	beforeEach(() => {
		mocks.locale = "en";
		mocks.setLocale.mockReset();
		mocks.onSelectHandlers.clear();
	});

	it("renders all three native language labels and accessible aria-label", () => {
		const html = renderToStaticMarkup(<LanguageSwitcher />);

		expect(html).toContain('aria-label="Language"');
		expect(html).toContain("English");
		expect(html).toContain("தமிழ்");
		expect(html).toContain("සිංහල");
	});

	it("calls setLocale with the selected locale code when an item is chosen", () => {
		renderToStaticMarkup(<LanguageSwitcher />);

		mocks.onSelectHandlers.get("தமிழ்")?.();
		expect(mocks.setLocale).toHaveBeenCalledWith("ta");

		mocks.onSelectHandlers.get("සිංහල")?.();
		expect(mocks.setLocale).toHaveBeenCalledWith("si");

		mocks.onSelectHandlers.get("English")?.();
		expect(mocks.setLocale).toHaveBeenCalledWith("en");
	});

	it("displays the active locale native label on the trigger button", () => {
		mocks.locale = "ta";
		const html = renderToStaticMarkup(<LanguageSwitcher />);

		expect(html).toContain('data-testid="dropdown-trigger"');
		expect(html).toContain("தமிழ்");
	});
});
