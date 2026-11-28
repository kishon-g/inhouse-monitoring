import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
	MY_PERMISSIONS_QUERY_KEY,
	PermissionsProvider,
	RBAC_MATRIX_QUERY_KEY,
	usePermissions,
} from "#/features/permissions/context";
import type { ResolvedPermissionsMap } from "#/features/permissions/registry";

vi.mock("#/features/permissions/server", () => ({
	getMyPermissionsFn: vi.fn(),
}));

describe("ADR-011 PermissionsProvider & usePermissions", () => {
	it("exposes canonical TanStack Query keys", () => {
		expect(MY_PERMISSIONS_QUERY_KEY).toEqual(["permissions", "me"]);
		expect(RBAC_MATRIX_QUERY_KEY).toEqual(["permissions", "matrix"]);
	});

	it("throws when usePermissions is called outside PermissionsProvider", () => {
		function Orphan() {
			usePermissions();
			return null;
		}

		expect(() => renderToStaticMarkup(<Orphan />)).toThrow(
			"usePermissions must be used within a PermissionsProvider",
		);
	});

	it("hydrates role, can(), and canAny() from initialPermissions", () => {
		const initialPermissions = {
			"dashboard.overview.view": true,
			"users.delete": false,
			"users.list.view": true,
		} as unknown as ResolvedPermissionsMap;

		function Consumer() {
			const { role, can, canAny } = usePermissions();
			return (
				<div
					data-role={role}
					data-can-dash={String(can("dashboard.overview.view"))}
					data-can-delete={String(can("users.delete"))}
					data-can-any-true={String(
						canAny(["users.delete", "users.list.view"]),
					)}
					data-can-any-false={String(canAny(["users.delete"]))}
				/>
			);
		}

		const queryClient = new QueryClient();
		const html = renderToStaticMarkup(
			<QueryClientProvider client={queryClient}>
				{/* biome-ignore lint/a11y/useValidAriaRole: UserRole prop on PermissionsProvider */}
				<PermissionsProvider
					role="ADMIN"
					initialPermissions={initialPermissions}
				>
					<Consumer />
				</PermissionsProvider>
			</QueryClientProvider>,
		);

		expect(html).toContain('data-role="ADMIN"');
		expect(html).toContain('data-can-dash="true"');
		expect(html).toContain('data-can-delete="false"');
		expect(html).toContain('data-can-any-true="true"');
		expect(html).toContain('data-can-any-false="false"');
	});
});
