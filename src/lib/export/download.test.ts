import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadBlob, sanitizeExportFileName } from "#/lib/export/download";

describe("ADR-012 export download utilities", () => {
	const originalWindow = (globalThis as { window?: unknown }).window;
	const originalDocument = (globalThis as { document?: unknown }).document;

	afterEach(() => {
		if (originalWindow === undefined) {
			delete (globalThis as { window?: unknown }).window;
		} else {
			(globalThis as { window?: unknown }).window = originalWindow;
		}
		if (originalDocument === undefined) {
			delete (globalThis as { document?: unknown }).document;
		} else {
			(globalThis as { document?: unknown }).document = originalDocument;
		}
		vi.restoreAllMocks();
	});

	it("sanitizes filenames by removing control/unsafe chars, collapsing hyphens, and capping length", () => {
		expect(
			sanitizeExportFileName('  beneficiary: "BEN/00001"\x07  report*  '),
		).toBe("beneficiary-BEN-00001-report");
		expect(sanitizeExportFileName("   ---   ")).toBe("export");
		expect(sanitizeExportFileName("a".repeat(200))).toHaveLength(120);
	});

	it("throws when downloadBlob is called outside the browser", () => {
		delete (globalThis as { window?: unknown }).window;
		delete (globalThis as { document?: unknown }).document;

		expect(() => downloadBlob(new Blob(["hi"]), "test.pdf")).toThrow(
			/only supported in the browser/i,
		);
	});

	it("creates an object URL, clicks a hidden anchor, cleans up DOM, and revokes URL", () => {
		vi.useFakeTimers();
		const createObjectURL = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:mock-url");
		const revokeObjectURL = vi
			.spyOn(URL, "revokeObjectURL")
			.mockImplementation(() => {});

		const click = vi.fn();
		const appendChild = vi.fn();
		const removeChild = vi.fn();
		const fakeLink = {
			href: "",
			download: "",
			rel: "",
			style: { display: "" },
			click,
		};

		(globalThis as { window?: unknown }).window = {
			setTimeout: globalThis.setTimeout.bind(globalThis),
		};
		(globalThis as { document?: unknown }).document = {
			createElement: vi.fn(() => fakeLink),
			body: { appendChild, removeChild },
		};

		const blob = new Blob(["pdf-bytes"], { type: "application/pdf" });
		downloadBlob(blob, "beneficiary-BEN-00001.pdf");

		expect(createObjectURL).toHaveBeenCalledWith(blob);
		expect(fakeLink.href).toBe("blob:mock-url");
		expect(fakeLink.download).toBe("beneficiary-BEN-00001.pdf");
		expect(fakeLink.rel).toBe("noopener");
		expect(fakeLink.style.display).toBe("none");
		expect(appendChild).toHaveBeenCalledWith(fakeLink);
		expect(click).toHaveBeenCalledTimes(1);
		expect(removeChild).toHaveBeenCalledWith(fakeLink);

		vi.advanceTimersByTime(1000);
		expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
		vi.useRealTimers();
	});
});
