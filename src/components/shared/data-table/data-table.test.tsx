import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DataTableHeader } from "#/components/shared/data-table/data-table-header";
import { DataTablePagination } from "#/components/shared/data-table/data-table-pagination";
import { DataTableToolbar } from "#/components/shared/data-table/data-table-toolbar";

const TEST_PAGE_SIZES = [10, 20, 50, 100] as const;

function collectElements(
	node: ReactNode,
	acc: ReactElement<Record<string, unknown>>[] = [],
): ReactElement<Record<string, unknown>>[] {
	if (!node) return acc;
	if (Array.isArray(node)) {
		for (const child of node) collectElements(child, acc);
		return acc;
	}
	if (isValidElement<Record<string, unknown>>(node)) {
		acc.push(node);
		collectElements(node.props.children as ReactNode, acc);
	}
	return acc;
}

describe("ADR-008 DataTable components", () => {
	it("renders DataTableHeader with title, optional subtitle, icon, and actions", () => {
		const html = renderToStaticMarkup(
			<DataTableHeader
				title="All Beneficiaries"
				subtitle="Manage registered households"
				captionId="beneficiaries-heading"
				icon={<span data-testid="icon" />}
				actions={<button type="button">Add New</button>}
			/>,
		);

		expect(html).toContain('id="beneficiaries-heading"');
		expect(html).toContain("All Beneficiaries");
		expect(html).toContain("Manage registered households");
		expect(html).toContain("Add New");

		const minimalHtml = renderToStaticMarkup(
			<DataTableHeader title="Minimal" />,
		);
		expect(minimalHtml).toContain("Minimal");
		expect(minimalHtml).not.toContain("<p");
	});

	it("renders DataTableToolbar with search input, slots, and conditional clear button", () => {
		const emptyHtml = renderToStaticMarkup(
			<DataTableToolbar
				searchValue=""
				onSearchChange={vi.fn()}
				searchPlaceholder="Search beneficiaries..."
				searchLabel="Search"
				clearSearchLabel="Clear search"
				leftSlot={<button type="button">Filters</button>}
				rightSlot={<button type="button">Custom Columns</button>}
			/>,
		);

		expect(emptyHtml).toContain('placeholder="Search beneficiaries..."');
		expect(emptyHtml).toContain("Filters");
		expect(emptyHtml).toContain("Custom Columns");
		expect(emptyHtml).not.toContain('aria-label="Clear search"');

		const filledHtml = renderToStaticMarkup(
			<DataTableToolbar
				searchValue="BEN-00001"
				onSearchChange={vi.fn()}
				searchPlaceholder="Search beneficiaries..."
				searchLabel="Search"
				clearSearchLabel="Clear search"
			/>,
		);

		expect(filledHtml).toContain('value="BEN-00001"');
		expect(filledHtml).toContain('aria-label="Clear search"');

		// Exercise onChange and onClick clear handlers (both with and without custom onSearchClear)
		const onSearchChange = vi.fn();
		const onSearchClear = vi.fn();
		const treeWithClear = DataTableToolbar({
			searchValue: "BEN-00001",
			onSearchChange,
			onSearchClear,
			searchPlaceholder: "Search...",
			searchLabel: "Search",
			clearSearchLabel: "Clear search",
		});
		const elements = collectElements(treeWithClear);
		const inputEl = elements.find((el) => el.props.type === "search");
		(inputEl?.props.onChange as (e: { target: { value: string } }) => void)({
			target: { value: "Colombo" },
		});
		expect(onSearchChange).toHaveBeenCalledWith("Colombo");

		const clearBtn = elements.find(
			(el) => el.props["aria-label"] === "Clear search",
		);
		(clearBtn?.props.onClick as () => void)();
		expect(onSearchClear).toHaveBeenCalledTimes(1);

		const treeWithoutCustomClear = DataTableToolbar({
			searchValue: "BEN-00001",
			onSearchChange,
			searchPlaceholder: "Search...",
			searchLabel: "Search",
			clearSearchLabel: "Clear search",
		});
		const fallbackClearBtn = collectElements(treeWithoutCustomClear).find(
			(el) => el.props["aria-label"] === "Clear search",
		);
		(fallbackClearBtn?.props.onClick as () => void)();
		expect(onSearchChange).toHaveBeenCalledWith("");
	});

	it("renders DataTablePagination with direct pages (<=7) and ellipsis (>7) plus disabled nav states", () => {
		const smallHtml = renderToStaticMarkup(
			<DataTablePagination
				page={1}
				totalPages={5}
				pageSize={20}
				pageSizes={TEST_PAGE_SIZES}
				onPageChange={vi.fn()}
				onPageSizeChange={vi.fn()}
				labels={{
					rowsPerPage: "Rows per page",
					totalRecords: "1 - 20 of 99 rows",
					pageOf: "Page 1 of 5",
				}}
			/>,
		);

		expect(smallHtml).toContain("1 - 20 of 99 rows");
		expect(smallHtml).toContain("Page 1 of 5");
		expect(smallHtml).toContain('aria-disabled="true"');
		expect(smallHtml).toContain("#page-5");

		const largeMiddleHtml = renderToStaticMarkup(
			<DataTablePagination
				page={5}
				totalPages={12}
				pageSize={20}
				pageSizes={TEST_PAGE_SIZES}
				onPageChange={vi.fn()}
				onPageSizeChange={vi.fn()}
				labels={{
					rowsPerPage: "Rows per page",
					totalRecords: "81 - 100 of 240 rows",
					pageOf: "Page 5 of 12",
				}}
			/>,
		);

		expect(largeMiddleHtml).toContain("Page 5 of 12");
		expect(largeMiddleHtml).toContain("#page-1");
		expect(largeMiddleHtml).toContain("#page-4");
		expect(largeMiddleHtml).toContain("#page-5");
		expect(largeMiddleHtml).toContain("#page-6");
		expect(largeMiddleHtml).toContain("#page-12");
		expect(largeMiddleHtml).toContain("More pages");
	});
});
