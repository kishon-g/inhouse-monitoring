import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "#/i18n/config";

const LOCALES_DIR = resolve(process.cwd(), "src/i18n/locales");

function collectLeafEntries(
	node: unknown,
	prefix = "",
): Array<[string, string]> {
	if (typeof node === "string") {
		return [[prefix, node]];
	}
	if (node && typeof node === "object" && !Array.isArray(node)) {
		const entries: Array<[string, string]> = [];
		for (const [key, value] of Object.entries(
			node as Record<string, unknown>,
		)) {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			entries.push(...collectLeafEntries(value, nextPrefix));
		}
		return entries;
	}
	throw new Error(`Unexpected non-object/non-string value at "${prefix}"`);
}

function extractPlaceholders(value: string): string[] {
	const matches = value.match(/\{\{(\w+)\}\}/g) ?? [];
	return [...new Set(matches)].sort();
}

function readLocaleSection(locale: Locale, filename: string): unknown {
	const filePath = resolve(LOCALES_DIR, locale, filename);
	return JSON.parse(readFileSync(filePath, "utf-8"));
}

describe("ADR-004 locale JSON parity, non-empty values, and script checks", () => {
	const enFiles = readdirSync(resolve(LOCALES_DIR, "en"))
		.filter((f) => f.endsWith(".json"))
		.sort();

	it("contains matching per-section JSON files across en, ta, and si", () => {
		expect(enFiles.length).toBeGreaterThan(0);
		expect(enFiles).toContain("common.json");
		expect(enFiles).toContain("auth.json");
		expect(enFiles).toContain("dashboard.json");

		for (const locale of LOCALES) {
			const localeFiles = readdirSync(resolve(LOCALES_DIR, locale))
				.filter((f) => f.endsWith(".json"))
				.sort();
			expect(localeFiles).toEqual(enFiles);
		}
	});

	it("maintains 100% key parity between en, ta, and si for every section", () => {
		for (const file of enFiles) {
			const enKeys = collectLeafEntries(readLocaleSection("en", file))
				.map(([key]) => key)
				.sort();

			for (const locale of ["ta", "si"] as const) {
				const targetKeys = collectLeafEntries(readLocaleSection(locale, file))
					.map(([key]) => key)
					.sort();

				expect(
					targetKeys,
					`Key mismatch in ${locale}/${file} compared to en/${file}`,
				).toEqual(enKeys);
			}
		}
	});

	it("has no empty or whitespace-only translation strings in any locale", () => {
		for (const locale of LOCALES) {
			for (const file of enFiles) {
				const entries = collectLeafEntries(readLocaleSection(locale, file));
				for (const [key, value] of entries) {
					expect(
						value.trim().length,
						`Empty translation for ${locale}/${file} -> "${key}"`,
					).toBeGreaterThan(0);
				}
			}
		}
	});

	it("preserves identical {{placeholder}} tokens across en, ta, and si", () => {
		for (const file of enFiles) {
			const enMap = new Map(collectLeafEntries(readLocaleSection("en", file)));

			for (const locale of ["ta", "si"] as const) {
				const targetEntries = collectLeafEntries(
					readLocaleSection(locale, file),
				);
				for (const [key, value] of targetEntries) {
					const expectedPlaceholders = extractPlaceholders(
						enMap.get(key) ?? "",
					);
					const actualPlaceholders = extractPlaceholders(value);
					expect(
						actualPlaceholders,
						`Placeholder mismatch in ${locale}/${file} -> "${key}"`,
					).toEqual(expectedPlaceholders);
				}
			}
		}
	});

	it("uses authentic Tamil and Sinhala Unicode scripts in ta and si bundles", () => {
		const tamilRegex = /[\u0B80-\u0BFF]/;
		const sinhalaRegex = /[\u0D80-\u0DFF]/;

		for (const file of enFiles) {
			const taText = collectLeafEntries(readLocaleSection("ta", file))
				.map(([, val]) => val)
				.join(" ");
			const siText = collectLeafEntries(readLocaleSection("si", file))
				.map(([, val]) => val)
				.join(" ");

			expect(
				tamilRegex.test(taText),
				`Expected Tamil script in ta/${file}`,
			).toBe(true);
			expect(
				sinhalaRegex.test(siText),
				`Expected Sinhala script in si/${file}`,
			).toBe(true);
		}
	});
});
