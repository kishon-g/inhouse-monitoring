import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	register: vi.fn(),
	registerHyphenationCallback: vi.fn(),
}));

vi.mock("@react-pdf/renderer", () => ({
	Font: {
		register: mocks.register,
		registerHyphenationCallback: mocks.registerHyphenationCallback,
	},
}));

describe("ADR-012 PDF font registration & hyphenation", () => {
	const originalWindow = (globalThis as { window?: unknown }).window;

	beforeEach(() => {
		vi.resetModules();
		mocks.register.mockReset();
		mocks.registerHyphenationCallback.mockReset();
	});

	afterEach(() => {
		if (originalWindow === undefined) {
			delete (globalThis as { window?: unknown }).window;
		} else {
			(globalThis as { window?: unknown }).window = originalWindow;
		}
	});

	it("always returns NotoSans font family regardless of UI locale", async () => {
		const { getPdfFontFamily, PDF_FONT_FAMILY } = await import(
			"#/lib/export/pdf-fonts"
		);
		expect(PDF_FONT_FAMILY).toBe("NotoSans");
		expect(getPdfFontFamily("en")).toBe("NotoSans");
		expect(getPdfFontFamily("ta")).toBe("NotoSans");
		expect(getPdfFontFamily("si")).toBe("NotoSans");
		expect(getPdfFontFamily()).toBe("NotoSans");
	});

	it("registers NotoSans fonts once using window origin and chunks long unbroken words", async () => {
		(globalThis as { window?: unknown }).window = {
			location: { origin: "https://registry.example.com" },
		};
		const { ensurePdfFontsRegistered } = await import("#/lib/export/pdf-fonts");

		ensurePdfFontsRegistered();
		ensurePdfFontsRegistered(); // idempotent

		expect(mocks.register).toHaveBeenCalledTimes(1);
		expect(mocks.register).toHaveBeenCalledWith({
			family: "NotoSans",
			fonts: [
				{
					src: "https://registry.example.com/fonts/NotoSans-Regular.ttf",
					fontWeight: "normal",
				},
				{
					src: "https://registry.example.com/fonts/NotoSans-Bold.ttf",
					fontWeight: "bold",
				},
			],
		});

		const hyphenate = mocks.registerHyphenationCallback.mock.calls[0]?.[0] as (
			word: string,
		) => string[];
		expect(hyphenate("901234567V")).toEqual(["901234567V"]);
		expect(hyphenate("12345678901234")).toEqual(["12345678901234"]);
		expect(hyphenate("VeryLongUnbrokenHousingSchemeName")).toEqual([
			"VeryLongUn",
			"brokenHous",
			"ingSchemeN",
			"ame",
		]);
	});

	it("resolves empty origin prefix when window is undefined", async () => {
		delete (globalThis as { window?: unknown }).window;
		const { ensurePdfFontsRegistered } = await import("#/lib/export/pdf-fonts");

		ensurePdfFontsRegistered();
		expect(mocks.register).toHaveBeenCalledWith(
			expect.objectContaining({
				fonts: expect.arrayContaining([
					expect.objectContaining({ src: "/fonts/NotoSans-Regular.ttf" }),
				]),
			}),
		);
	});
});
