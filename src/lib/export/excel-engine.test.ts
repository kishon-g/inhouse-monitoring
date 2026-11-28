import { describe, expect, it, vi } from "vitest";
import * as downloadMod from "#/lib/export/download";
import { buildExcelWorkbook, exportToExcel } from "#/lib/export/excel-engine";
import type { ExportDocumentConfig } from "#/lib/export/types";

interface SampleRow {
	code: string;
	name: string;
	nic: string;
	phone: string;
	members: Array<{ name: string; relation: string }>;
}

function createConfig(rows: SampleRow[]): ExportDocumentConfig<SampleRow> {
	return {
		title: "All Beneficiaries",
		fileName: "beneficiaries",
		locale: "en",
		columns: [
			{ id: "code", header: "ID", align: "center", getValue: (r) => r.code },
			{ id: "name", header: "Name", getValue: (r) => r.name },
			{
				id: "nic",
				header: "NIC Number",
				align: "center",
				getValue: (r) => r.nic,
			},
			{
				id: "phone",
				header: "Primary Mobile",
				align: "center",
				getValue: (r) => r.phone,
			},
			{
				id: "members",
				header: "Family Members",
				getValue: () => "",
				getSubRows: (r) =>
					r.members.map((m, idx) => ({
						lines: [`${idx + 1}. ${m.name} (${m.relation})`],
					})),
			},
		],
		singleRecordSections: [],
		rows,
	};
}

describe("excel-engine", () => {
	it("vertically merges non-family columns when a record has multiple family members", () => {
		const wb = buildExcelWorkbook(
			createConfig([
				{
					code: "BEN-00103",
					name: "Kishon Gnanaraj",
					nic: "200037123456",
					phone: "0771234567",
					members: [
						{ name: "Member One", relation: "Spouse" },
						{ name: "Member Two", relation: "Daughter" },
						{ name: "Member Three", relation: "Brother" },
						{ name: "Member Four", relation: "Other" },
					],
				},
			]),
		);

		const sheet = wb.worksheets[0];
		expect(sheet).toBeDefined();
		expect(sheet?.rowCount).toBe(5); // 1 header + 4 family member rows

		// Columns A, B, C, D merged vertically across rows 2..5; Column E (Family Members) NOT merged
		const merges = sheet?.model.merges ?? [];
		expect(merges).toContain("A2:A5");
		expect(merges).toContain("B2:B5");
		expect(merges).toContain("C2:C5");
		expect(merges).toContain("D2:D5");
		expect(merges).not.toContain("E2:E5");

		expect(sheet?.getCell("E2").value).toBe("1. Member One (Spouse)");
		expect(sheet?.getCell("E3").value).toBe("2. Member Two (Daughter)");
		expect(sheet?.getCell("E4").value).toBe("3. Member Three (Brother)");
		expect(sheet?.getCell("E5").value).toBe("4. Member Four (Other)");
	});

	it("does not merge cells when a record has 0 or 1 family members", () => {
		const wb = buildExcelWorkbook(
			createConfig([
				{
					code: "BEN-00001",
					name: "Kamal Perera",
					nic: "881234567V",
					phone: "0771234567",
					members: [{ name: "Nimali Perera", relation: "Spouse" }],
				},
				{
					code: "BEN-00002",
					name: "Sita Devi",
					nic: "200012345678",
					phone: "0719876543",
					members: [],
				},
			]),
		);

		const sheet = wb.worksheets[0];
		expect(sheet?.rowCount).toBe(3); // 1 header + 2 single rows
		expect(sheet?.model.merges ?? []).toHaveLength(0);
		expect(sheet?.getCell("E2").value).toBe("1. Nimali Perera (Spouse)");
		expect(sheet?.getCell("E3").value).toBe("—");
	});

	it("stores 12-digit NICs and leading-zero phone numbers as text (@) without scientific notation", () => {
		const wb = buildExcelWorkbook(
			createConfig([
				{
					code: "BEN-00103",
					name: "Kishon Gnanaraj",
					nic: "200037123456",
					phone: "0771234567",
					members: [],
				},
			]),
		);

		const sheet = wb.worksheets[0];
		expect(sheet?.getCell("C2").value).toBe("200037123456");
		expect(sheet?.getCell("C2").numFmt).toBe("@");
		expect(sheet?.getCell("D2").value).toBe("0771234567");
		expect(sheet?.getCell("D2").numFmt).toBe("@");
	});

	it("sanitizes worksheet name, supports spreadsheetText & empty placeholders, and triggers .xlsx download", async () => {
		const downloadSpy = vi
			.spyOn(downloadMod, "downloadBlob")
			.mockImplementation(() => {});

		const config: ExportDocumentConfig<SampleRow> = {
			...createConfig([
				{
					code: "BEN-00009",
					name: "   ",
					nic: "199012345678",
					phone: "0771234567",
					members: [{ name: "Child", relation: "Son" }],
				},
			]),
			title: "Beneficiaries [2026] / Export?*:LongTitleBeyond31Chars",
			fileName: "beneficiaries 2026",
			columns: [
				{ id: "code", header: "ID", getValue: (r) => r.code },
				{ id: "name", header: "Name", getValue: (r) => r.name },
				{
					id: "members",
					header: "Family Members",
					getValue: () => "",
					getSubRows: (r) =>
						r.members.map((m) => ({
							lines: [m.name],
							spreadsheetText: `Custom: ${m.name}`,
						})),
				},
			],
		};

		const wb = buildExcelWorkbook(config);
		expect(wb.worksheets[0]?.name.length).toBeLessThanOrEqual(31);
		expect(wb.worksheets[0]?.getCell("B2").value).toBe("—");
		expect(wb.worksheets[0]?.getCell("C2").value).toBe("Custom: Child");

		await exportToExcel(config);
		expect(downloadSpy).toHaveBeenCalledWith(
			expect.any(Blob),
			"beneficiaries-2026.xlsx",
		);
		downloadSpy.mockRestore();
	});
});
