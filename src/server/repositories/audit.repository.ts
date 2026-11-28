import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNotNull,
	lte,
	ne,
	not,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "#/db/index";
import { auditLog, user } from "#/db/schema";

export type AuditLogCategory =
	| "all"
	| "actions_only"
	| "page_views"
	| "auth_security"
	| "users_rbac";

export const AUDIT_LOG_DEVICES = [
	"Windows",
	"macOS",
	"Linux",
	"Android",
	"iOS",
	"ChromeOS",
] as const;

export type AuditLogDevice = (typeof AUDIT_LOG_DEVICES)[number];

export interface AuditLogQueryInput {
	page: number;
	pageSize: number;
	actorId?: string;
	category: AuditLogCategory;
	action?: string;
	pagePath?: string;
	ipAddress?: string;
	device?: AuditLogDevice;
	search?: string;
	from?: Date;
	to?: Date;
}

export interface AuditLogFilterOptions {
	actions: string[];
	pages: string[];
	ipAddresses: string[];
}

export type AuditLogMetadataValue =
	| string
	| number
	| boolean
	| null
	| AuditLogMetadataValue[]
	| { [key: string]: AuditLogMetadataValue };

export interface AuditLogListItem {
	id: string;
	actorId: string | null;
	actorName: string | null;
	actorEmail: string | null;
	actorRole: string | null;
	isDeletedActor: boolean;
	action: string;
	resource: string;
	resourceId: string | null;
	metadata: Record<string, AuditLogMetadataValue> | null;
	ipAddress: string | null;
	userAgent: string | null;
	createdAt: string;
}

export interface AuditLogActorOption {
	id: string;
	name: string;
	email: string;
	role: string;
}

function buildDeviceCondition(device: AuditLogDevice): SQL {
	const isIos = or(
		ilike(auditLog.userAgent, "%iphone%"),
		ilike(auditLog.userAgent, "%ipad%"),
		ilike(auditLog.userAgent, "%ipod%"),
	) as SQL;

	switch (device) {
		case "iOS":
			return isIos;
		case "Android":
			return and(ilike(auditLog.userAgent, "%android%"), not(isIos)) as SQL;
		case "Windows":
			return ilike(auditLog.userAgent, "%windows%");
		case "macOS":
			return and(
				or(
					ilike(auditLog.userAgent, "%mac os x%"),
					ilike(auditLog.userAgent, "%macintosh%"),
				) as SQL,
				not(isIos),
			) as SQL;
		case "ChromeOS":
			return ilike(auditLog.userAgent, "%cros%");
		case "Linux":
			return and(
				ilike(auditLog.userAgent, "%linux%"),
				not(ilike(auditLog.userAgent, "%android%")),
				not(ilike(auditLog.userAgent, "%cros%")),
			) as SQL;
	}
}

function buildAuditWhereConditions(input: {
	actorId?: string;
	category: AuditLogCategory;
	action?: string;
	pagePath?: string;
	ipAddress?: string;
	device?: AuditLogDevice;
	search?: string;
	from?: Date;
	to?: Date;
}): SQL[] {
	const conditions: SQL[] = [];

	if (input.actorId) {
		conditions.push(eq(auditLog.actorId, input.actorId));
	}

	switch (input.category) {
		case "actions_only":
			conditions.push(ne(auditLog.action, "page.viewed"));
			break;
		case "page_views":
			conditions.push(eq(auditLog.action, "page.viewed"));
			break;
		case "auth_security":
			conditions.push(
				or(
					ilike(auditLog.action, "auth.%"),
					ilike(auditLog.action, "user.password.%"),
					ilike(auditLog.action, "user.two_factor.%"),
					ilike(auditLog.action, "user.session%"),
					ilike(auditLog.action, "user.email.%"),
				) as SQL,
			);
			break;
		case "users_rbac":
			conditions.push(
				or(
					inArray(auditLog.resource, ["user", "role_permission", "audit_log"]),
					ilike(auditLog.action, "rbac.%"),
				) as SQL,
			);
			break;
		case "all":
			break;
	}

	if (input.from) {
		conditions.push(gte(auditLog.createdAt, input.from));
	}

	if (input.to) {
		conditions.push(lte(auditLog.createdAt, input.to));
	}

	const action = input.action?.trim();
	if (action) {
		conditions.push(eq(auditLog.action, action));
	}

	const pagePath = input.pagePath?.trim();
	if (pagePath) {
		conditions.push(
			and(
				eq(auditLog.resource, "page"),
				eq(auditLog.resourceId, pagePath),
			) as SQL,
		);
	}

	const ipAddress = input.ipAddress?.trim();
	if (ipAddress) {
		conditions.push(eq(auditLog.ipAddress, ipAddress));
	}

	if (input.device) {
		conditions.push(buildDeviceCondition(input.device));
	}

	const search = input.search?.trim();
	if (search) {
		const pattern = `%${search}%`;
		conditions.push(
			or(
				ilike(auditLog.action, pattern),
				ilike(auditLog.resource, pattern),
				ilike(auditLog.resourceId, pattern),
				ilike(auditLog.actorEmail, pattern),
				ilike(auditLog.ipAddress, pattern),
				ilike(user.name, pattern),
				ilike(user.email, pattern),
				sql`CAST(${auditLog.metadata} AS TEXT) ILIKE ${pattern}`,
			) as SQL,
		);
	}

	return conditions;
}

export async function findAuditActorSnapshot(actorId: string): Promise<{
	email: string;
	role: string;
} | null> {
	const found = await db.query.user.findFirst({
		where: eq(user.id, actorId),
		columns: {
			email: true,
			role: true,
		},
	});
	return found ? { email: found.email, role: found.role } : null;
}

export async function hasRecentPageView(params: {
	actorId: string;
	path: string;
	since: Date;
}): Promise<boolean> {
	const [existing] = await db
		.select({ id: auditLog.id })
		.from(auditLog)
		.where(
			and(
				eq(auditLog.actorId, params.actorId),
				eq(auditLog.action, "page.viewed"),
				eq(auditLog.resourceId, params.path),
				gte(auditLog.createdAt, params.since),
			),
		)
		.limit(1);

	return Boolean(existing);
}

export async function queryAuditLogs(input: AuditLogQueryInput): Promise<{
	items: AuditLogListItem[];
	total: number;
	page: number;
	pageSize: number;
	totalPages: number;
}> {
	const conditions = buildAuditWhereConditions(input);
	const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

	const [{ total }] = await db
		.select({ total: count() })
		.from(auditLog)
		.leftJoin(user, eq(auditLog.actorId, user.id))
		.where(whereClause);

	const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
	const safePage = Math.min(Math.max(1, input.page), totalPages);
	const offset = (safePage - 1) * input.pageSize;

	const rows = await db
		.select({
			id: auditLog.id,
			actorId: auditLog.actorId,
			actorEmailSnapshot: auditLog.actorEmail,
			actorRoleSnapshot: auditLog.actorRole,
			userName: user.name,
			userEmail: user.email,
			userRole: user.role,
			action: auditLog.action,
			resource: auditLog.resource,
			resourceId: auditLog.resourceId,
			metadata: auditLog.metadata,
			ipAddress: auditLog.ipAddress,
			userAgent: auditLog.userAgent,
			createdAt: auditLog.createdAt,
		})
		.from(auditLog)
		.leftJoin(user, eq(auditLog.actorId, user.id))
		.where(whereClause)
		.orderBy(desc(auditLog.createdAt))
		.limit(input.pageSize)
		.offset(offset);

	const items: AuditLogListItem[] = rows.map((row) => ({
		id: row.id,
		actorId: row.actorId,
		actorName: row.userName ?? null,
		actorEmail: row.userEmail ?? row.actorEmailSnapshot ?? null,
		actorRole: row.userRole ?? row.actorRoleSnapshot ?? null,
		isDeletedActor: row.actorId === null && Boolean(row.actorEmailSnapshot),
		action: row.action,
		resource: row.resource,
		resourceId: row.resourceId,
		metadata:
			(row.metadata as Record<string, AuditLogMetadataValue> | null) ?? null,
		ipAddress: row.ipAddress,
		userAgent: row.userAgent,
		createdAt: row.createdAt.toISOString(),
	}));

	return {
		items,
		total,
		page: safePage,
		pageSize: input.pageSize,
		totalPages,
	};
}

export async function queryAuditLogsForExport(
	input: Omit<AuditLogQueryInput, "page" | "pageSize"> & { limit?: number },
): Promise<AuditLogListItem[]> {
	const result = await queryAuditLogs({
		...input,
		page: 1,
		pageSize: Math.min(input.limit ?? 1000, 1000),
	});
	return result.items;
}

export async function listAuditActorOptions(): Promise<AuditLogActorOption[]> {
	const rows = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
		})
		.from(user)
		.orderBy(user.name);

	return rows;
}

export async function listAuditFilterOptions(
	actorId?: string,
): Promise<AuditLogFilterOptions> {
	const actorCond = actorId ? eq(auditLog.actorId, actorId) : undefined;

	const [actionRows, pageRows, ipRows] = await Promise.all([
		db
			.selectDistinct({ action: auditLog.action })
			.from(auditLog)
			.where(actorCond)
			.orderBy(asc(auditLog.action)),
		db
			.selectDistinct({ pagePath: auditLog.resourceId })
			.from(auditLog)
			.where(
				and(
					eq(auditLog.resource, "page"),
					isNotNull(auditLog.resourceId),
					actorCond,
				),
			)
			.orderBy(asc(auditLog.resourceId)),
		db
			.selectDistinct({ ipAddress: auditLog.ipAddress })
			.from(auditLog)
			.where(and(isNotNull(auditLog.ipAddress), actorCond))
			.orderBy(asc(auditLog.ipAddress)),
	]);

	return {
		actions: actionRows.map((r) => r.action).filter(Boolean),
		pages: pageRows
			.map((r) => r.pagePath)
			.filter((v): v is string => Boolean(v)),
		ipAddresses: ipRows
			.map((r) => r.ipAddress)
			.filter((v): v is string => Boolean(v)),
	};
}
