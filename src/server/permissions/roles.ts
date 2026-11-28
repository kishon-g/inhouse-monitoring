import type { UserRole } from "#/db/schema";

export const ROLE_RANK: Record<UserRole, number> = {
	SUPER_ADMIN: 3,
	ADMIN: 2,
	USER: 1,
};

export function getCreatableRoles(actorRole: UserRole): UserRole[] {
	switch (actorRole) {
		case "SUPER_ADMIN":
			return ["SUPER_ADMIN", "ADMIN", "USER"];
		case "ADMIN":
			return ["USER"];
		case "USER":
			return [];
	}
}

export function getVisibleUserRoles(actorRole: UserRole): UserRole[] {
	switch (actorRole) {
		case "SUPER_ADMIN":
			return ["SUPER_ADMIN", "ADMIN", "USER"];
		case "ADMIN":
			return ["USER"];
		case "USER":
			return [];
	}
}

export function canCreateRole(
	actorRole: UserRole,
	targetRole: UserRole,
): boolean {
	return getCreatableRoles(actorRole).includes(targetRole);
}

export function canAssignRole(
	actorRole: UserRole,
	targetRole: UserRole,
): boolean {
	return getCreatableRoles(actorRole).includes(targetRole);
}

export function canManageUser(
	actorRole: UserRole,
	targetRole: UserRole,
): boolean {
	if (actorRole === "SUPER_ADMIN") {
		return (
			targetRole === "SUPER_ADMIN" ||
			targetRole === "ADMIN" ||
			targetRole === "USER"
		);
	}
	if (actorRole === "ADMIN") {
		return targetRole === "USER";
	}
	return false;
}

export function canAccessUserManagement(role: UserRole): boolean {
	return role === "SUPER_ADMIN" || role === "ADMIN";
}
