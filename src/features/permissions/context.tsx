import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { UserRole } from "#/db/schema";
import type {
	FeatureKey,
	ResolvedPermissionsMap,
} from "#/features/permissions/registry";
import { getMyPermissionsFn } from "#/features/permissions/server";

export const MY_PERMISSIONS_QUERY_KEY = ["permissions", "me"] as const;
export const RBAC_MATRIX_QUERY_KEY = ["permissions", "matrix"] as const;

interface PermissionsContextValue {
	role: UserRole;
	permissions: ResolvedPermissionsMap;
	can: (key: FeatureKey) => boolean;
	canAny: (keys: readonly FeatureKey[]) => boolean;
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export function PermissionsProvider({
	role,
	initialPermissions,
	children,
}: {
	role: UserRole;
	initialPermissions: ResolvedPermissionsMap;
	children: ReactNode;
}) {
	const { data } = useQuery({
		queryKey: MY_PERMISSIONS_QUERY_KEY,
		queryFn: () => getMyPermissionsFn(),
		initialData: { role, permissions: initialPermissions },
		staleTime: 30_000,
		refetchOnWindowFocus: true,
	});

	const value = useMemo<PermissionsContextValue>(() => {
		const activePermissions = data?.permissions ?? initialPermissions;
		const activeRole = data?.role ?? role;
		return {
			role: activeRole,
			permissions: activePermissions,
			can: (key: FeatureKey) => Boolean(activePermissions[key]),
			canAny: (keys: readonly FeatureKey[]) =>
				keys.some((key) => Boolean(activePermissions[key])),
		};
	}, [data, initialPermissions, role]);

	return (
		<PermissionsContext.Provider value={value}>
			{children}
		</PermissionsContext.Provider>
	);
}

export function usePermissions(): PermissionsContextValue {
	const ctx = useContext(PermissionsContext);
	if (!ctx) {
		throw new Error("usePermissions must be used within a PermissionsProvider");
	}
	return ctx;
}
