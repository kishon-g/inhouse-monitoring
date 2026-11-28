import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "#/db/index";
import { employeeRole } from "#/db/schema";

export interface EmployeeRoleRecord {
	id: string;
	organizationId: string;
	name: string;
	code: string | null;
	parentRoleId: string | null;
	hierarchyLevel: number;
	canApproveTimesheets: boolean;
	description: string | null;
	createdAt: Date;
	updatedAt: Date;
}

const roleSelect = {
	id: employeeRole.id,
	organizationId: employeeRole.organizationId,
	name: employeeRole.name,
	code: employeeRole.code,
	parentRoleId: employeeRole.parentRoleId,
	hierarchyLevel: employeeRole.hierarchyLevel,
	canApproveTimesheets: employeeRole.canApproveTimesheets,
	description: employeeRole.description,
	createdAt: employeeRole.createdAt,
	updatedAt: employeeRole.updatedAt,
};

export async function listEmployeeRolesByOrg(
	organizationId: string,
): Promise<EmployeeRoleRecord[]> {
	return db
		.select(roleSelect)
		.from(employeeRole)
		.where(
			and(
				eq(employeeRole.organizationId, organizationId),
				isNull(employeeRole.deletedAt),
			),
		)
		.orderBy(asc(employeeRole.hierarchyLevel), asc(employeeRole.name));
}

export async function findEmployeeRoleById(
	organizationId: string,
	id: string,
): Promise<EmployeeRoleRecord | null> {
	const [row] = await db
		.select(roleSelect)
		.from(employeeRole)
		.where(
			and(
				eq(employeeRole.organizationId, organizationId),
				eq(employeeRole.id, id),
				isNull(employeeRole.deletedAt),
			),
		)
		.limit(1);

	return row ?? null;
}

export async function insertEmployeeRole(values: {
	id: string;
	organizationId: string;
	name: string;
	code: string | null;
	parentRoleId: string | null;
	hierarchyLevel: number;
	canApproveTimesheets: boolean;
	description: string | null;
}): Promise<EmployeeRoleRecord> {
	const [created] = await db
		.insert(employeeRole)
		.values(values)
		.returning(roleSelect);
	return created;
}

export async function updateEmployeeRoleById(
	organizationId: string,
	id: string,
	values: Partial<{
		name: string;
		code: string | null;
		parentRoleId: string | null;
		hierarchyLevel: number;
		canApproveTimesheets: boolean;
		description: string | null;
	}>,
): Promise<EmployeeRoleRecord | null> {
	const [updated] = await db
		.update(employeeRole)
		.set(values)
		.where(
			and(
				eq(employeeRole.organizationId, organizationId),
				eq(employeeRole.id, id),
				isNull(employeeRole.deletedAt),
			),
		)
		.returning(roleSelect);

	return updated ?? null;
}

export async function softDeleteEmployeeRoleById(
	organizationId: string,
	id: string,
	deletedBy: string,
): Promise<boolean> {
	const [deleted] = await db
		.update(employeeRole)
		.set({ deletedAt: new Date(), deletedBy })
		.where(
			and(
				eq(employeeRole.organizationId, organizationId),
				eq(employeeRole.id, id),
				isNull(employeeRole.deletedAt),
			),
		)
		.returning({ id: employeeRole.id });

	return Boolean(deleted);
}
