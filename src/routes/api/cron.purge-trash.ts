import crypto from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { purgeExpiredTrash } from "#/server/services/trash.service";

function isAuthorizedCronRequest(request: Request, secret: string): boolean {
	const authHeader = request.headers.get("authorization") ?? "";
	const expected = `Bearer ${secret}`;
	const a = crypto.createHash("sha256").update(authHeader).digest();
	const b = crypto.createHash("sha256").update(expected).digest();
	return crypto.timingSafeEqual(a, b);
}

async function handlePurgeTrash(request: Request): Promise<Response> {
	const secret = process.env.CRON_SECRET?.trim();
	if (!secret) {
		return Response.json(
			{ error: "CRON_SECRET is not configured" },
			{ status: 503 },
		);
	}

	if (!isAuthorizedCronRequest(request, secret)) {
		return Response.json({ error: "Unauthorized" }, { status: 401 });
	}

	const result = await purgeExpiredTrash(30);
	return Response.json(result, { status: 200 });
}

export const Route = createFileRoute("/api/cron/purge-trash")({
	server: {
		handlers: {
			GET: ({ request }) => handlePurgeTrash(request),
			POST: ({ request }) => handlePurgeTrash(request),
		},
	},
});
