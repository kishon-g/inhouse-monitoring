import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	authHandler: vi.fn(),
	createFileRoute: vi.fn(
		(path: string) => (options: Record<string, unknown>) => ({
			path,
			options,
		}),
	),
}));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: mocks.createFileRoute,
}));

vi.mock("#/lib/auth", () => ({
	auth: {
		handler: mocks.authHandler,
	},
}));

import { Route } from "#/routes/api/auth/$";

type CapturedRoute = {
	path: string;
	options: {
		server: {
			handlers: {
				GET: (ctx: { request: Request }) => Promise<Response>;
				POST: (ctx: { request: Request }) => Promise<Response>;
			};
		};
	};
};

const captured = Route as unknown as CapturedRoute;

describe("Better Auth catch-all API route (/api/auth/$)", () => {
	beforeEach(() => {
		mocks.authHandler.mockReset();
	});

	it("registers the /api/auth/$ catch-all route", () => {
		expect(captured.path).toBe("/api/auth/$");
	});

	it("forwards GET requests to auth.handler", async () => {
		const request = new Request("http://localhost:3000/api/auth/get-session", {
			method: "GET",
		});
		const expectedResponse = new Response(JSON.stringify({ session: null }), {
			status: 200,
		});
		mocks.authHandler.mockResolvedValueOnce(expectedResponse);

		const response = await captured.options.server.handlers.GET({ request });

		expect(mocks.authHandler).toHaveBeenCalledWith(request);
		expect(response).toBe(expectedResponse);
	});

	it("forwards POST requests to auth.handler", async () => {
		const request = new Request(
			"http://localhost:3000/api/auth/sign-in/email",
			{
				method: "POST",
				body: JSON.stringify({
					email: "admin@example.com",
					password: "secret",
				}),
			},
		);
		const expectedResponse = new Response(JSON.stringify({ ok: true }), {
			status: 200,
		});
		mocks.authHandler.mockResolvedValueOnce(expectedResponse);

		const response = await captured.options.server.handlers.POST({ request });

		expect(mocks.authHandler).toHaveBeenCalledWith(request);
		expect(response).toBe(expectedResponse);
	});
});
