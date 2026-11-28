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
