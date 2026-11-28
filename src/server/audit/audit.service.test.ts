import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
	class MockAuthError extends Error {
		readonly status: 401 | 403;
		constructor(message: string, status: 401 | 403) {
			super(message);
			this.name = "AuthError";
			this.status = status;
		}
	}
	return {
		MockAuthError,
		requireAuth: vi.fn(),
		requirePermission: vi.fn(),
		insertValues: vi.fn(),
		findAuditActorSnapshot: vi.fn(),
		hasRecentPageView: vi.fn(),
		queryAuditLogs: vi.fn(),
		queryAuditLogsForExport: vi.fn(),
		listAuditActorOptions: vi.fn(),
		listAuditFilterOptions: vi.fn(),
		getRequestHeaders: vi.fn(() => new Headers()),
	};
});

vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeaders: mocks.getRequestHeaders,
}));

vi.mock("#/db/index", () => ({
	db: {
		insert: () => ({
			values: mocks.insertValues,
		}),
	},
}));

vi.mock("#/server/auth/guards", () => ({
	AuthError: mocks.MockAuthError,
	requireAuth: mocks.requireAuth,
	requirePermission: mocks.requirePermission,
}));

vi.mock("#/server/repositories/audit.repository", () => ({
	findAuditActorSnapshot: mocks.findAuditActorSnapshot,
	hasRecentPageView: mocks.hasRecentPageView,
	queryAuditLogs: mocks.queryAuditLogs,
	queryAuditLogsForExport: mocks.queryAuditLogsForExport,
	listAuditActorOptions: mocks.listAuditActorOptions,
	listAuditFilterOptions: mocks.listAuditFilterOptions,
}));

import {
	exportAuditLogs,
	getAuditLogFilterActors,
	getAuditLogFilterOptions,
	listAuditLogs,
	normalizeAuditPathname,
	recordAuditLog,
	recordPageView,
} from "#/server/audit/audit.service";

describe("audit.service", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("strips query parameters and fragments when normalizing page view paths (zero PII)", () => {
		expect(
			normalizeAuditPathname("/beneficiaries?search=881234567V&page=2#top"),
		).toBe("/beneficiaries");
		expect(normalizeAuditPathname("/dashboard/")).toBe("/dashboard");
		expect(normalizeAuditPathname("/")).toBe("/");
	});

	it("deduplicates repeated page views within 30 seconds and snapshots actor email/role", async () => {
		mocks.requireAuth.mockResolvedValue({
			user: {
				id: "u-1",
				email: "admin@example.com",
				role: "ADMIN",
			},
		});

		mocks.hasRecentPageView.mockResolvedValueOnce(true);
		expect(
			await recordPageView({
				pathname: "/beneficiaries?search=secret",
				routeGroup: "app",
			}),
		).toEqual({ recorded: false });
		expect(mocks.insertValues).not.toHaveBeenCalled();

		mocks.hasRecentPageView.mockResolvedValueOnce(false);
		expect(
			await recordPageView({
				pathname: "/beneficiaries?search=secret",
				routeGroup: "app",
			}),
		).toEqual({ recorded: true });
		expect(mocks.insertValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "u-1",
				actorEmail: "admin@example.com",
				actorRole: "ADMIN",
				action: "page.viewed",
				resource: "page",
				resourceId: "/beneficiaries",
				metadata: { path: "/beneficiaries", routeGroup: "app" },
			}),
		);
	});

	it("allows SUPER_ADMIN to view all logs and filter by any specific actorId", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN", email: "sa@example.com" },
		});
		mocks.queryAuditLogs.mockResolvedValue({
			items: [],
			total: 0,
			page: 1,
			pageSize: 25,
			totalPages: 1,
		});

		await listAuditLogs({ category: "actions_only" });
		expect(mocks.queryAuditLogs).toHaveBeenLastCalledWith(
			expect.objectContaining({
				actorId: undefined,
				category: "actions_only",
			}),
		);

		await listAuditLogs({ actorId: "user-99", category: "all" });
		expect(mocks.queryAuditLogs).toHaveBeenLastCalledWith(
			expect.objectContaining({
				actorId: "user-99",
			}),
		);
	});

	it("unconditionally restricts ADMIN to their own actorId even if another actorId is passed", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "admin-1", role: "ADMIN", email: "admin@example.com" },
		});
		mocks.queryAuditLogs.mockResolvedValue({
			items: [],
			total: 0,
			page: 1,
			pageSize: 25,
			totalPages: 1,
		});

		await listAuditLogs({ actorId: "other-user-id", category: "all" });
		expect(mocks.queryAuditLogs).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "admin-1",
			}),
		);

		expect(await getAuditLogFilterActors()).toEqual([]);
		expect(mocks.listAuditActorOptions).not.toHaveBeenCalled();
	});

	it("rejects USER role with 403 on list and export", async () => {
		mocks.requirePermission.mockResolvedValue({
			user: { id: "user-1", role: "USER", email: "user@example.com" },
		});

		await expect(listAuditLogs({})).rejects.toMatchObject({ status: 403 });
		await expect(exportAuditLogs({ format: "xlsx" })).rejects.toMatchObject({
			status: 403,
		});
		await expect(getAuditLogFilterOptions()).rejects.toMatchObject({
			status: 403,
		});
	});

	it("forwards action, pagePath, ipAddress, and device filters and scopes filter options by role", async () => {
		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "sa-1", role: "SUPER_ADMIN", email: "sa@example.com" },
		});
		mocks.queryAuditLogs.mockResolvedValueOnce({
			items: [],
			total: 0,
			page: 1,
			pageSize: 25,
			totalPages: 1,
		});

		await listAuditLogs({
			action: "page.viewed",
			pagePath: "/dashboard",
			ipAddress: "127.0.0.1",
			device: "Windows",
		});

		expect(mocks.queryAuditLogs).toHaveBeenLastCalledWith(
			expect.objectContaining({
				action: "page.viewed",
				pagePath: "/dashboard",
				ipAddress: "127.0.0.1",
				device: "Windows",
			}),
		);

		mocks.requirePermission.mockResolvedValueOnce({
			user: { id: "admin-1", role: "ADMIN", email: "admin@example.com" },
		});
		mocks.listAuditFilterOptions.mockResolvedValueOnce({
			actions: ["page.viewed"],
			pages: ["/dashboard"],
			ipAddresses: ["127.0.0.1"],
		});

		const opts = await getAuditLogFilterOptions();
		expect(mocks.listAuditFilterOptions).toHaveBeenCalledWith("admin-1");
		expect(opts.actions).toEqual(["page.viewed"]);
	});

	it("exports role-scoped audit logs and records audit_log.exported", async () => {
		mocks.requirePermission.mockResolvedValueOnce({
			user: {
				id: "admin-1",
				name: "Admin One",
				email: "admin@example.com",
				role: "ADMIN",
			},
		});
		mocks.queryAuditLogsForExport.mockResolvedValueOnce([
			{
				id: "log-1",
				actorId: "admin-1",
				actorName: "Admin One",
				actorEmail: "admin@example.com",
				actorRole: "ADMIN",
				isDeletedActor: false,
				action: "beneficiary.created",
				resource: "beneficiary",
				resourceId: "ben-1",
				metadata: null,
				ipAddress: "127.0.0.1",
				userAgent: "Chrome",
				createdAt: "2026-11-24T08:00:00.000Z",
			},
		]);

		const result = await exportAuditLogs({
			format: "pdf",
			actorId: "someone-else",
			category: "actions_only",
		});

		expect(result.items).toHaveLength(1);
		expect(mocks.queryAuditLogsForExport).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "admin-1",
				category: "actions_only",
			}),
		);
		expect(mocks.insertValues).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "audit_log.exported",
				resource: "audit_log",
				resourceId: "admin-1",
			}),
		);
	});

	it("recordAuditLog extracts IP/UA from headers, backfills actor snapshot, and tolerates lookup failures", async () => {
		mocks.getRequestHeaders.mockReturnValueOnce(
			new Headers({
				"x-forwarded-for": "198.51.100.1, 10.0.0.1",
				"user-agent": "Mozilla/5.0",
			}),
		);
		mocks.findAuditActorSnapshot.mockResolvedValueOnce({
			email: "snap@example.com",
			role: "ADMIN",
		});

		await recordAuditLog({
			actorId: "u-snap",
			action: "beneficiary.updated",
			resource: "beneficiary",
			resourceId: "ben-1",
		});

		expect(mocks.insertValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorEmail: "snap@example.com",
				actorRole: "ADMIN",
				ipAddress: "198.51.100.1",
				userAgent: "Mozilla/5.0",
			}),
		);

		// Outside HTTP context + snapshot lookup failure never blocks audit write
		mocks.getRequestHeaders.mockImplementationOnce(() => {
			throw new Error("no request context");
		});
		mocks.findAuditActorSnapshot.mockRejectedValueOnce(new Error("db error"));

		await expect(
			recordAuditLog({
				actorId: "u-err",
				action: "auth.login",
				resource: "session",
			}),
		).resolves.toBeUndefined();
	});

	it("handles relative paths, mode metadata, date-range parsing, and SUPER_ADMIN actor options & export", async () => {
		expect(normalizeAuditPathname("dashboard")).toBe("/dashboard");

		mocks.requireAuth.mockResolvedValueOnce({
			user: { id: "u-1", email: "sa@example.com", role: "SUPER_ADMIN" },
		});
		mocks.hasRecentPageView.mockResolvedValueOnce(false);
		await recordPageView({
			pathname: "/beneficiaries/ben-1",
			routeGroup: "app",
			mode: "edit",
		});
		expect(mocks.insertValues).toHaveBeenCalledWith(
			expect.objectContaining({
				metadata: {
					path: "/beneficiaries/ben-1",
					routeGroup: "app",
					mode: "edit",
				},
			}),
		);

		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN", email: "sa@example.com" },
		});
		mocks.queryAuditLogs.mockResolvedValueOnce({
			items: [],
			total: 0,
			page: 1,
			pageSize: 25,
			totalPages: 1,
		});
		await listAuditLogs({
			from: "2026-11-01",
			to: "2026-11-26",
		});
		const lastCall = mocks.queryAuditLogs.mock.calls.at(-1)?.[0] as {
			from?: Date;
			to?: Date;
		};
		expect(lastCall.from).toBeInstanceOf(Date);
		expect(lastCall.to?.getUTCHours()).toBe(23);

		mocks.listAuditActorOptions.mockResolvedValueOnce([
			{
				id: "sa-1",
				name: "Super",
				email: "sa@example.com",
				role: "SUPER_ADMIN",
			},
		]);
		expect(await getAuditLogFilterActors()).toHaveLength(1);

		mocks.queryAuditLogsForExport.mockResolvedValueOnce([]);
		await exportAuditLogs({ format: "xlsx", from: "not-a-date" });
		expect(mocks.insertValues).toHaveBeenLastCalledWith(
			expect.objectContaining({
				action: "audit_log.exported",
				resourceId: "all",
			}),
		);
	});
});
