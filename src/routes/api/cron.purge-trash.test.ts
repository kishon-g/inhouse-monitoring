import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "#/routes/api/cron.purge-trash";

const mockPurgeExpiredTrash = vi.fn();

vi.mock("#/server/services/trash.service", () => ({
	purgeExpiredTrash: (...args: unknown[]) => mockPurgeExpiredTrash(...args),
}));

describe("/api/cron/purge-trash", () => {
	const originalSecret = process.env.CRON_SECRET;

	beforeEach(() => {
		vi.clearAllMocks();
		delete process.env.CRON_SECRET;
	});

	afterEach(() => {
		if (originalSecret === undefined) {
			delete process.env.CRON_SECRET;
		} else {
			process.env.CRON_SECRET = originalSecret;
		}
	});

	const getHandlers = () =>
		Route.options.server?.handlers as Record<
			string,
			(ctx: { request: Request }) => Promise<Response>
		>;

	it("returns 503 when CRON_SECRET is not configured", async () => {
		const handler = getHandlers().GET;
		const res = await handler({
			request: new Request("http://localhost/api/cron/purge-trash"),
		});
		expect(res.status).toBe(503);
	});

	it("returns 401 when Authorization header is missing or invalid", async () => {
		process.env.CRON_SECRET = "super-secret-cron-token";
		const handler = getHandlers().POST;
		const res = await handler({
			request: new Request("http://localhost/api/cron/purge-trash", {
				method: "POST",
				headers: { authorization: "Bearer wrong-token" },
			}),
		});
		expect(res.status).toBe(401);
		expect(mockPurgeExpiredTrash).not.toHaveBeenCalled();
	});

	it("returns 200 and invokes purgeExpiredTrash(30) when authorized", async () => {
		process.env.CRON_SECRET = "super-secret-cron-token";
		mockPurgeExpiredTrash.mockResolvedValueOnce({
			retentionDays: 30,
			purgedCountsByEntity: {
				timesheet_entry: 0,
				timesheet: 0,
				project: 0,
				employee: 0,
				employee_role: 0,
				organization: 0,
			},
			deletedStorageObjectCount: 0,
		});

		const handler = getHandlers().GET;
		const res = await handler({
			request: new Request("http://localhost/api/cron/purge-trash", {
				headers: { authorization: "Bearer super-secret-cron-token" },
			}),
		});
		expect(res.status).toBe(200);
		expect(mockPurgeExpiredTrash).toHaveBeenCalledWith(30);
	});
});
