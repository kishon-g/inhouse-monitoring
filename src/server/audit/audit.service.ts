import { getRequestHeaders } from "@tanstack/react-start/server";
import { generateRandomString } from "better-auth/crypto";
import { db } from "#/db/index";
import { auditLog } from "#/db/schema";
import {
	AuthError,
	requireAuth,
	requirePermission,
} from "#/server/auth/guards";
import {
	type AuditLogCategory,
	type AuditLogDevice,
	type AuditLogListItem,
	findAuditActorSnapshot,
	hasRecentPageView,
	listAuditActorOptions,
	listAuditFilterOptions,
	queryAuditLogs,
	queryAuditLogsForExport,
} from "#/server/repositories/audit.repository";

const PAGE_VIEW_DEDUPE_WINDOW_MS = 30_000;
const AUDIT_EXPORT_MAX_ROWS = 1000;

export interface RecordAuditLogInput {
	actorId: string | null;
	actorEmail?: string | null;
	actorRole?: string | null;
	action: string;
	resource: string;
	resourceId?: string | null;
	metadata?: Record<string, unknown>;
	ipAddress?: string | null;
	userAgent?: string | null;
}

export async function recordAuditLog(
	input: RecordAuditLogInput,
): Promise<void> {
	let ipAddress: string | null = input.ipAddress ?? null;
	let userAgent: string | null = input.userAgent ?? null;

	if (ipAddress === null || userAgent === null) {
		try {
			const headers = getRequestHeaders();
			if (ipAddress === null) {
				const forwarded = headers.get("x-forwarded-for");
				ipAddress = forwarded
					? forwarded.split(",")[0]?.trim() || null
					: headers.get("x-real-ip");
			}
			if (userAgent === null) {
				userAgent = headers.get("user-agent");
			}
		} catch {
			// Ignore when invoked outside an HTTP request context
		}
	}

	let actorEmail = input.actorEmail ?? null;
	let actorRole = input.actorRole ?? null;

	if (input.actorId && (actorEmail === null || actorRole === null)) {
		try {
			const snapshot = await findAuditActorSnapshot(input.actorId);
			if (snapshot) {
				actorEmail = actorEmail ?? snapshot.email;
				actorRole = actorRole ?? snapshot.role;
			}
		} catch {
			// Do not block audit write if actor snapshot lookup fails
		}
	}

	await db.insert(auditLog).values({
		id: generateRandomString(32),
		actorId: input.actorId,
		actorEmail,
		actorRole,
		action: input.action,
		resource: input.resource,
		resourceId: input.resourceId ?? null,
		metadata: input.metadata ?? null,
		ipAddress,
		userAgent,
	});
}

export function normalizeAuditPathname(rawPath: string): string {
	const trimmed = rawPath.trim();
	const withoutQuery = trimmed.split("?")[0]?.split("#")[0] ?? "/";
	if (!withoutQuery.startsWith("/")) {
		return `/${withoutQuery}`;
	}
	return withoutQuery.length > 1 ? withoutQuery.replace(/\/+$/, "") : "/";
}

export async function recordPageView(input: {
	pathname: string;
	routeGroup?: "app" | "settings";
	mode?: "view" | "edit";
}): Promise<{ recorded: boolean }> {
	const session = await requireAuth({ allowPasswordChangePending: true });
	const normalizedPath = normalizeAuditPathname(input.pathname);
	const since = new Date(Date.now() - PAGE_VIEW_DEDUPE_WINDOW_MS);

	const duplicate = await hasRecentPageView({
		actorId: session.user.id,
		path: normalizedPath,
		since,
	});
	if (duplicate) {
		return { recorded: false };
	}

	await recordAuditLog({
		actorId: session.user.id,
		actorEmail: session.user.email,
		actorRole: session.user.role,
		action: "page.viewed",
		resource: "page",
		resourceId: normalizedPath,
		metadata: {
			path: normalizedPath,
			...(input.routeGroup ? { routeGroup: input.routeGroup } : {}),
			...(input.mode ? { mode: input.mode } : {}),
		},
	});

	return { recorded: true };
}

export interface ListAuditLogsParams {
	page?: number;
	pageSize?: number;
	actorId?: string;
	category?: AuditLogCategory;
	action?: string;
	pagePath?: string;
	ipAddress?: string;
	device?: AuditLogDevice;
	search?: string;
	from?: string;
	to?: string;
}

function parseOptionalDate(value?: string, endOfDay = false): Date | undefined {
	if (!value || !value.trim()) return undefined;
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return undefined;
	if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
		parsed.setUTCHours(23, 59, 59, 999);
	}
	return parsed;
}

export async function listAuditLogs(params: ListAuditLogsParams) {
	const session = await requirePermission("settings.audit_logs.view");

	if (session.user.role === "USER") {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	// ADMIN is unconditionally restricted to their own audit logs
	const scopedActorId =
		session.user.role === "SUPER_ADMIN"
			? params.actorId?.trim() || undefined
			: session.user.id;

	return queryAuditLogs({
		page: params.page ?? 1,
		pageSize: params.pageSize ?? 25,
		actorId: scopedActorId,
		category: params.category ?? "all",
		action: params.action?.trim() || undefined,
		pagePath: params.pagePath?.trim() || undefined,
		ipAddress: params.ipAddress?.trim() || undefined,
		device: params.device,
		search: params.search,
		from: parseOptionalDate(params.from, false),
		to: parseOptionalDate(params.to, true),
	});
}

export async function getAuditLogFilterActors() {
	const session = await requirePermission("settings.audit_logs.view");

	if (session.user.role !== "SUPER_ADMIN") {
		return [];
	}

	return listAuditActorOptions();
}

export async function getAuditLogFilterOptions() {
	const session = await requirePermission("settings.audit_logs.view");

	if (session.user.role === "USER") {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	const scopedActorId =
		session.user.role === "SUPER_ADMIN" ? undefined : session.user.id;

	return listAuditFilterOptions(scopedActorId);
}

export async function exportAuditLogs(params: {
	format: "pdf" | "xlsx";
	actorId?: string;
	category?: AuditLogCategory;
	action?: string;
	pagePath?: string;
	ipAddress?: string;
	device?: AuditLogDevice;
	search?: string;
	from?: string;
	to?: string;
}): Promise<{
	items: AuditLogListItem[];
	exportedBy: string;
}> {
	const session = await requirePermission("settings.audit_logs.export");

	if (session.user.role === "USER") {
		throw new AuthError("FORBIDDEN_ROLE", 403);
	}

	const scopedActorId =
		session.user.role === "SUPER_ADMIN"
			? params.actorId?.trim() || undefined
			: session.user.id;

	const items = await queryAuditLogsForExport({
		actorId: scopedActorId,
		category: params.category ?? "all",
		action: params.action?.trim() || undefined,
		pagePath: params.pagePath?.trim() || undefined,
		ipAddress: params.ipAddress?.trim() || undefined,
		device: params.device,
		search: params.search,
		from: parseOptionalDate(params.from, false),
		to: parseOptionalDate(params.to, true),
		limit: AUDIT_EXPORT_MAX_ROWS,
	});

	await recordAuditLog({
		actorId: session.user.id,
		actorEmail: session.user.email,
		actorRole: session.user.role,
		action: "audit_log.exported",
		resource: "audit_log",
		resourceId: scopedActorId ?? "all",
		metadata: {
			format: params.format,
			count: items.length,
			category: params.category ?? "all",
		},
	});

	return {
		items,
		exportedBy: session.user.name || session.user.email,
	};
}
