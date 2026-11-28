import { describe, expect, it } from "vitest";
import {
	formatElapsedDuration,
	parseOsFromUserAgent,
} from "#/features/settings/utils";

describe("settings utilities (ADR-006)", () => {
	describe("parseOsFromUserAgent", () => {
		it("detects iOS, Android, Windows, macOS, ChromeOS, and Linux", () => {
			expect(
				parseOsFromUserAgent(
					"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
					"Unknown",
				),
			).toBe("iOS");
			expect(
				parseOsFromUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0)", "Unknown"),
			).toBe("iOS");
			expect(
				parseOsFromUserAgent(
					"Mozilla/5.0 (Linux; Android 14; Pixel 8)",
					"Unknown",
				),
			).toBe("Android");
			expect(
				parseOsFromUserAgent(
					"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
					"Unknown",
				),
			).toBe("Windows");
			expect(
				parseOsFromUserAgent(
					"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
					"Unknown",
				),
			).toBe("macOS");
			expect(
				parseOsFromUserAgent(
					"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)",
					"Unknown",
				),
			).toBe("ChromeOS");
			expect(
				parseOsFromUserAgent(
					"Mozilla/5.0 (X11; Ubuntu; Linux x86_64)",
					"Unknown",
				),
			).toBe("Linux");
		});

		it("returns the fallback when userAgent is missing or unrecognized", () => {
			expect(parseOsFromUserAgent(null, "Unknown device")).toBe(
				"Unknown device",
			);
			expect(parseOsFromUserAgent(undefined, "Unknown device")).toBe(
				"Unknown device",
			);
			expect(parseOsFromUserAgent("CustomBot/1.0", "Unknown device")).toBe(
				"Unknown device",
			);
		});
	});

	describe("formatElapsedDuration", () => {
		const base = "2026-11-26T00:00:00.000Z";

		it("formats sub-minute, negative, and minute-level durations", () => {
			expect(formatElapsedDuration(base, "2026-11-26T00:00:30.000Z")).toBe(
				"< 1m",
			);
			expect(formatElapsedDuration("2026-11-26T01:00:00.000Z", base)).toBe(
				"< 1m",
			);
			expect(formatElapsedDuration(base, "2026-11-26T00:45:00.000Z")).toBe(
				"45m",
			);
		});

		it("formats exact hours, hours + minutes, exact days, and days + hours", () => {
			expect(formatElapsedDuration(base, "2026-11-26T02:00:00.000Z")).toBe(
				"2h",
			);
			expect(formatElapsedDuration(base, "2026-11-26T02:15:00.000Z")).toBe(
				"2h 15m",
			);
			expect(formatElapsedDuration(base, "2026-11-28T00:00:00.000Z")).toBe(
				"2d",
			);
			expect(formatElapsedDuration(base, "2026-11-28T05:30:00.000Z")).toBe(
				"2d 5h",
			);
		});
	});
});
