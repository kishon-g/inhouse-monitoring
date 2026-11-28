import { Font } from "@react-pdf/renderer";

let fontsRegistered = false;

export const PDF_FONT_FAMILY = "NotoSans" as const;

function resolveFontOrigin(): string {
	if (typeof window !== "undefined" && window.location?.origin) {
		return window.location.origin;
	}
	return "";
}

/**
 * Registers static English Noto Sans TTF fonts once for PDF rendering.
 * Exported PDFs are currently English-only (ADR-012 §4.5).
 */
export function ensurePdfFontsRegistered(): void {
	if (fontsRegistered) return;
	fontsRegistered = true;

	const origin = resolveFontOrigin();

	Font.register({
		family: PDF_FONT_FAMILY,
		fonts: [
			{ src: `${origin}/fonts/NotoSans-Regular.ttf`, fontWeight: "normal" },
			{ src: `${origin}/fonts/NotoSans-Bold.ttf`, fontWeight: "bold" },
		],
	});

	Font.registerHyphenationCallback((word) => {
		// Keep normal words, dates, NICs, and phone numbers intact; split only
		// excessively long unbroken strings so they never overflow adjacent PDF cells.
		if (word.length <= 14) {
			return [word];
		}
		const chunks: string[] = [];
		for (let i = 0; i < word.length; i += 10) {
			chunks.push(word.slice(i, i + 10));
		}
		return chunks;
	});
}

export function getPdfFontFamily(_locale?: string): string {
	return PDF_FONT_FAMILY;
}
