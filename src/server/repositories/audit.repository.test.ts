import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	findFirstUser: vi.fn(),
	recentPageViewRows: [] as Array<{ id: string }>,
	totalCount: 0,
	auditRows: [] as Array<Record<string, unknown>>,
	actorOptionRows: [] as Array<{
		id: string;
		name: string;
		email: string;
		role: string;
	}>,
	lastLimit: 0,
}));

vi.mock("#/db/index", () => ({
	db: {
		query: {
			user: {
				findFirst: mocks.findFirstUser,
			},
		},
		selectDistinct: (shape: Record<string, unknown>) => ({
			from: () => ({
				where: () => ({
					orderBy: async () => {
						if ("action" in shape) return [{ action: "page.viewed" }];
						if ("pagePath" in shape) return [{ pagePath: "/dashboard" }];
						if ("ipAddress" in shape) return [{ ipAddress: "127.0.0.1" }];
						return [];
					},
				}),
			}),
		}),
		select: (shape: Record<string, unknown>) => ({
			from: () => {
				if ("total" in shape) {
					return {
						leftJoin: () => ({
							where: async () => [{ total: mocks.totalCount }],
						}),
					};
				}
				if ("action" in shape) {
					return {
						leftJoin: () => ({
							where: () => ({
								orderBy: () => ({
									limit: (n: number) => {
										mocks.lastLimit = n;
										return {
											offset: async () => mocks.auditRows,
										};
									},
								}),
							}),
						}),
					};
				}
				if ("name" in shape) {
					return {
						orderBy: async () => mocks.actorOptionRows,
					};
				}
				return {
					where: () => ({
						limit: async () => mocks.recentPageViewRows,
					}),
				};
			},
		}),
	},
}));

import {
	AUDIT_LOG_DEVICES,
	type AuditLogCategory,
	findAuditActorSnapshot,
	hasRecentPageView,
	listAuditActorOptions,
	listAuditFilterOptions,
	queryAuditLogs,
	queryAuditLogsForExport,
} from "#/server/repositories/audit.repository";

describe("ADR-016 audit.repository", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.recentPageViewRows = [];
		mocks.totalCount = 2;
		mocks.lastLimit = 0;
		mocks.auditRows = [
			{
				id: "log-1",
				actorId: "u-1",
				actorEmailSnapshot: "old@example.com",
				actorRoleSnapshot: "ADMIN",
				userName: "Admin One",
				userEmail: "admin@example.com",
				userRole: "ADMIN",
				action: "beneficiary.created",
				resource: "beneficiary",
				resourceId: "ben-1",
				metadata: { district: "COLOMBO" },
				ipAddress: "127.0.0.1",
				userAgent: "Chrome",
				createdAt: new Date("2026-11-26T00:00:00.000Z"),
			},
			{
				id: "log-2",
				actorId: null,
				actorEmailSnapshot: "deleted@example.com",
				actorRoleSnapshot: "USER",
				userName: null,
				userEmail: null,
				userRole: null,
				action: "auth.login",
				resource: "session",
				resourceId: "sess-1",
				metadata: null,
				ipAddress: null,
				userAgent: null,
				createdAt: new Date("2026-11-25T00:00:00.000Z"),
			},
		];
		mocks.actorOptionRows = [
			{
				id: "u-1",
				name: "Admin One",
				email: "admin@example.com",
				role: "ADMIN",
			},
		];
	});

	it("findAuditActorSnapshot returns email/role or null", async () => {
		mocks.findFirstUser.mockResolvedValueOnce({
			email: "a@example.com",
			role: "ADMIN",
		});
		expect(await findAuditActorSnapshot("u-1")).toEqual({
			email: "a@example.com",
			role: "ADMIN",
		});

		mocks.findFirstUser.mockResolvedValueOnce(undefined);
		expect(await findAuditActorSnapshot("missing")).toBeNull();
	});

	it("hasRecentPageView returns boolean based on query match", async () => {
		mocks.recentPageViewRows = [];
		expect(
			await hasRecentPageView({
				actorId: "u-1",
				path: "/dashboard",
				since: new Date(),
			}),
		).toBe(false);

		mocks.recentPageViewRows = [{ id: "pv-1" }];
		expect(
			await hasRecentPageView({
				actorId: "u-1",
				path: "/dashboard",
				since: new Date(),
			}),
		).toBe(true);
	});

	it("queryAuditLogs handles all 5 categories, filters, search, and deleted-actor snapshots", async () => {
		const categories: AuditLogCategory[] = [
			"all",
			"actions_only",
			"page_views",
			"auth_security",
			"users_rbac",
		];

		for (const category of categories) {
			const res = await queryAuditLogs({
				page: 1,
				pageSize: 25,
				actorId: "u-1",
				category,
				search: "user",
				from: new Date("2026-11-01T00:00:00Z"),
				to: new Date("2026-11-30T23:59:59Z"),
			});
			expect(res.total).toBe(2);
			expect(res.items).toHaveLength(2);
			expect(res.items[0]?.isDeletedActor).toBe(false);
			expect(res.items[1]?.isDeletedActor).toBe(true);
			expect(res.items[1]?.actorEmail).toBe("deleted@example.com");
			expect(res.items[1]?.actorRole).toBe("USER");
		}
	});

	it("queryAuditLogsForExport caps limit at 1000 and listAuditActorOptions returns actors", async () => {
		const exported = await queryAuditLogsForExport({
			category: "all",
			limit: 5000,
		});
		expect(exported).toHaveLength(2);
		expect(mocks.lastLimit).toBe(1000);

		expect(await listAuditActorOptions()).toEqual(mocks.actorOptionRows);

		for (const device of AUDIT_LOG_DEVICES) {
			const res = await queryAuditLogs({
				page: 1,
				pageSize: 25,
				category: "all",
				action: "page.viewed",
				pagePath: "/dashboard",
				ipAddress: "127.0.0.1",
				device,
			});
			expect(res.total).toBe(2);
		}

		expect(await listAuditFilterOptions("u-1")).toEqual({
			actions: ["page.viewed"],
			pages: ["/dashboard"],
			ipAddresses: ["127.0.0.1"],
		});
	});
});
