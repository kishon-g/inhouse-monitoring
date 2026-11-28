import { sql } from "drizzle-orm";
import { db } from "#/db/index";
import { rolePermission, type UserRole } from "#/db/schema";

export interface RolePermissionRecord {
	role: UserRole;
	featureKey: string;
	enabled: boolean;
	updatedBy: string | null;
	updatedAt: Date;
}

export async function listRolePermissionRows(): Promise<
	RolePermissionRecord[]
> {
	return db
		.select({
			role: rolePermission.role,
			featureKey: rolePermission.featureKey,
			enabled: rolePermission.enabled,
			updatedBy: rolePermission.updatedBy,
			updatedAt: rolePermission.updatedAt,
		})
		.from(rolePermission);
}

export async function upsertRolePermissionRow(input: {
	role: UserRole;
	featureKey: string;
	enabled: boolean;
	updatedBy: string;
}): Promise<RolePermissionRecord> {
	const [row] = await db
		.insert(rolePermission)
		.values({
			role: input.role,
			featureKey: input.featureKey,
			enabled: input.enabled,
			updatedBy: input.updatedBy,
			updatedAt: new Date(),
		})
		.onConflictDoUpdate({
			target: [rolePermission.role, rolePermission.featureKey],
			set: {
				enabled: input.enabled,
				updatedBy: input.updatedBy,
				updatedAt: new Date(),
			},
		})
		.returning({
			role: rolePermission.role,
			featureKey: rolePermission.featureKey,
			enabled: rolePermission.enabled,
			updatedBy: rolePermission.updatedBy,
			updatedAt: rolePermission.updatedAt,
		});

	return row;
}

export async function upsertManyRolePermissionRows(
	rows: readonly {
		role: UserRole;
		featureKey: string;
		enabled: boolean;
		updatedBy: string;
	}[],
): Promise<void> {
	if (rows.length === 0) return;

	const now = new Date();
	await db.transaction(async (tx) => {
		await tx
			.insert(rolePermission)
			.values(
				rows.map((row) => ({
					role: row.role,
					featureKey: row.featureKey,
					enabled: row.enabled,
					updatedBy: row.updatedBy,
					updatedAt: now,
				})),
			)
			.onConflictDoUpdate({
				target: [rolePermission.role, rolePermission.featureKey],
				set: {
					enabled: sql`excluded.enabled`,
					updatedBy: sql`excluded.updated_by`,
					updatedAt: sql`excluded.updated_at`,
				},
			});
	});
}
