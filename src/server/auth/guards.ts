import { getRequestHeaders } from "@tanstack/react-start/server";
import type { UserRole } from "#/db/schema";
import type { FeatureKey } from "#/features/permissions/registry";
import { type AuthSession, auth } from "#/lib/auth";
import { hasRolePermission } from "#/server/permissions/rbac";

export class AuthError extends Error {
	readonly status: 401 | 403;

	constructor(message: string, status: 401 | 403) {
		super(message);
		this.name = "AuthError";
		this.status = status;
	}
}

export async function getServerSession(): Promise<AuthSession | null> {
	const headers = getRequestHeaders();
	const session = await auth.api.getSession({ headers });
	if (!session || session.user.status === "SUSPENDED") {
		return null;
	}
	return session;
}

export interface RequireAuthOptions {
	allowPasswordChangePending?: boolean;
}

export async function requireAuth(
	options?: RequireAuthOptions,
): Promise<AuthSession> {
	const headers = getRequestHeaders();
	const session = await auth.api.getSession({ headers });

	if (!session) {
		throw new AuthError("Authentication required", 401);
	}

	if (session.user.status === "SUSPENDED") {
		throw new AuthError("Account is suspended", 403);
	}

	if (!session.user.twoFactorEnabled) {
		throw new AuthError("TWO_FACTOR_REQUIRED", 403);
	}

	if (session.user.mustChangePassword && !options?.allowPasswordChangePending) {
		throw new AuthError("PASSWORD_CHANGE_REQUIRED", 403);
	}

	return session;
}

export async function requireRole(
	allowedRoles: UserRole | readonly UserRole[],
): Promise<AuthSession> {
	const session = await requireAuth();
	const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

	if (!roles.includes(session.user.role)) {
		throw new AuthError("Insufficient permissions", 403);
	}

	return session;
}

export async function requirePermission(
	featureKey: FeatureKey,
): Promise<AuthSession> {
	const session = await requireAuth();
	const allowed = await hasRolePermission(session.user.role, featureKey);

	if (!allowed) {
		throw new AuthError("FORBIDDEN_PERMISSION", 403);
	}

	return session;
}

export interface OrganizationScope {
	session: AuthSession;
	organizationId: string | null;
	isSuperAdmin: boolean;
}

/**
 * Enforces strict multi-organization tenant isolation (ADR-007).
 * - SUPER_ADMIN may operate across all organizations (organizationId = targetOrganizationId ?? null).
 * - ADMIN and USER are unconditionally locked to session.user.organizationId; passing a
 *   mismatched targetOrganizationId throws 403 Forbidden.
 */
export async function requireOrgScope(
	targetOrganizationId?: string | null,
	featureKey?: FeatureKey,
): Promise<OrganizationScope> {
	const session = featureKey
		? await requirePermission(featureKey)
		: await requireAuth();

	const requestedOrgId = targetOrganizationId?.trim() || null;

	if (session.user.role === "SUPER_ADMIN") {
		return {
			session,
			organizationId: requestedOrgId,
			isSuperAdmin: true,
		};
	}

	const userOrgId =
		typeof session.user.organizationId === "string" &&
		session.user.organizationId.trim().length > 0
			? session.user.organizationId.trim()
			: null;

	if (!userOrgId) {
		throw new AuthError("ORGANIZATION_REQUIRED", 403);
	}

	if (requestedOrgId && requestedOrgId !== userOrgId) {
		throw new AuthError("FORBIDDEN_ORGANIZATION_SCOPE", 403);
	}

	return {
		session,
		organizationId: userOrgId,
		isSuperAdmin: false,
	};
}

/**
 * Strict variant of `requireOrgScope` that always resolves a concrete `organizationId`
 * (requiring `SUPER_ADMIN` to explicitly specify `targetOrganizationId`).
 */
export async function requireConcreteOrgScope(
	targetOrganizationId?: string | null,
	featureKey?: FeatureKey,
): Promise<{
	session: AuthSession;
	organizationId: string;
	isSuperAdmin: boolean;
}> {
	const scope = await requireOrgScope(targetOrganizationId, featureKey);
	if (!scope.organizationId) {
		throw new AuthError("ORGANIZATION_REQUIRED", 403);
	}
	return {
		session: scope.session,
		organizationId: scope.organizationId,
		isSuperAdmin: scope.isSuperAdmin,
	};
}
