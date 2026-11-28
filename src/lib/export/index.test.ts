import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	exportToExcel: vi.fn(),
	exportToPdf: vi.fn(),
}));

vi.mock("#/lib/export/excel-engine", () => ({
	exportToExcel: mocks.exportToExcel,
}));

vi.mock("#/lib/export/pdf-engine", () => ({
	exportToPdf: mocks.exportToPdf,
}));

import { exportData } from "#/lib/export/index";

describe("ADR-012 unified exportData facade", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("routes 'xlsx' format to exportToExcel and 'pdf' format to exportToPdf", async () => {
		const config = {
			title: "Beneficiaries",
			fileName: "beneficiaries",
			locale: "en",
			columns: [],
			singleRecordSections: [],
			rows: [],
		};

		await exportData("xlsx", config);
		expect(mocks.exportToExcel).toHaveBeenCalledWith(config);
		expect(mocks.exportToPdf).not.toHaveBeenCalled();

		await exportData("pdf", config);
		expect(mocks.exportToPdf).toHaveBeenCalledWith(config);
	});
});
