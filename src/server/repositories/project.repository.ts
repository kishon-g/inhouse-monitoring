import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index";
import {
	employee,
	type ProjectMemberRole,
	type ProjectStatus,
	project,
	projectMember,
} from "#/db/schema";

export interface ProjectMemberDetail {
	id: string;
	employeeId: string;
	employeeCode: string;
	firstName: string;
	lastName: string;
	projectRole: ProjectMemberRole;
}

export interface ProjectWithMembers {
	id: string;
	organizationId: string;
	projectCode: string;
	name: string;
	description: string;
	startDate: string;
	endDate: string;
	status: ProjectStatus;
	createdAt: Date;
	updatedAt: Date;
	members: ProjectMemberDetail[];
}

export async function generateNextProjectCode(
	organizationId: string,
): Promise<string> {
	const [result] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(project)
		.where(eq(project.organizationId, organizationId));

	const nextNum = (result?.count ?? 0) + 1;
	return `PRJ-${String(nextNum).padStart(4, "0")}`;
}

export async function findActiveEmployeeIdsInOrg(
	organizationId: string,
	employeeIds: string[],
): Promise<Set<string>> {
	if (employeeIds.length === 0) {
		return new Set();
	}
	const rows = await db
		.select({ id: employee.id })
		.from(employee)
		.where(
			and(
				eq(employee.organizationId, organizationId),
				inArray(employee.id, employeeIds),
				isNull(employee.deletedAt),
			),
		);

	return new Set(rows.map((r) => r.id));
}

async function attachMembersToProjects(
	organizationId: string,
	rows: Array<typeof project.$inferSelect>,
): Promise<ProjectWithMembers[]> {
	if (rows.length === 0) {
		return [];
	}

	const projectIds = rows.map((r) => r.id);
	const memberRows = await db
		.select({
			id: projectMember.id,
			projectId: projectMember.projectId,
			employeeId: projectMember.employeeId,
			projectRole: projectMember.projectRole,
			employeeCode: employee.employeeCode,
			firstName: employee.firstName,
			lastName: employee.lastName,
		})
		.from(projectMember)
		.innerJoin(employee, eq(projectMember.employeeId, employee.id))
		.where(
			and(
				eq(projectMember.organizationId, organizationId),
				inArray(projectMember.projectId, projectIds),
				isNull(employee.deletedAt),
			),
		)
		.orderBy(asc(employee.firstName), asc(employee.lastName));

	const byProject = new Map<string, ProjectMemberDetail[]>();
	for (const m of memberRows) {
		const list = byProject.get(m.projectId) ?? [];
		list.push({
			id: m.id,
			employeeId: m.employeeId,
			employeeCode: m.employeeCode,
			firstName: m.firstName,
			lastName: m.lastName,
			projectRole: m.projectRole,
		});
		byProject.set(m.projectId, list);
	}

	return rows.map((row) => ({
		id: row.id,
		organizationId: row.organizationId,
		projectCode: row.projectCode,
		name: row.name,
		description: row.description,
		startDate: row.startDate,
		endDate: row.endDate,
		status: row.status,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		members: byProject.get(row.id) ?? [],
	}));
}

export async function listActiveProjectsByOrg(
	organizationId: string,
): Promise<ProjectWithMembers[]> {
	const rows = await db
		.select()
		.from(project)
		.where(
			and(
				eq(project.organizationId, organizationId),
				isNull(project.deletedAt),
			),
		)
		.orderBy(desc(project.createdAt));

	return attachMembersToProjects(organizationId, rows);
}

export async function listAssignedActiveProjectsForEmployee(
	organizationId: string,
	employeeId: string,
): Promise<ProjectWithMembers[]> {
	const assigned = await db
		.selectDistinct({ projectId: projectMember.projectId })
		.from(projectMember)
		.where(
			and(
				eq(projectMember.organizationId, organizationId),
				eq(projectMember.employeeId, employeeId),
			),
		);

	if (assigned.length === 0) {
		return [];
	}

	const rows = await db
		.select()
		.from(project)
		.where(
			and(
				eq(project.organizationId, organizationId),
				inArray(
					project.id,
					assigned.map((a) => a.projectId),
				),
				isNull(project.deletedAt),
			),
		)
		.orderBy(desc(project.createdAt));

	return attachMembersToProjects(organizationId, rows);
}

export async function findActiveProjectById(
	organizationId: string,
	id: string,
): Promise<ProjectWithMembers | null> {
	const [row] = await db
		.select()
		.from(project)
		.where(
			and(
				eq(project.organizationId, organizationId),
				eq(project.id, id),
				isNull(project.deletedAt),
			),
		)
		.limit(1);

	if (!row) {
		return null;
	}
	const [hydrated] = await attachMembersToProjects(organizationId, [row]);
	return hydrated ?? null;
}

export async function findActiveProjectByName(
	organizationId: string,
	name: string,
): Promise<{ id: string } | null> {
	const [row] = await db
		.select({ id: project.id })
		.from(project)
		.where(
			and(
				eq(project.organizationId, organizationId),
				eq(project.name, name),
				isNull(project.deletedAt),
			),
		)
		.limit(1);

	return row ?? null;
}

export async function insertProjectWithMembers(params: {
	id: string;
	organizationId: string;
	projectCode: string;
	name: string;
	description: string;
	startDate: string;
	endDate: string;
	status: ProjectStatus;
	createdBy: string;
	members: Array<{ employeeId: string; projectRole: ProjectMemberRole }>;
}): Promise<ProjectWithMembers> {
	await db.transaction(async (tx) => {
		await tx.insert(project).values({
			id: params.id,
			organizationId: params.organizationId,
			projectCode: params.projectCode,
			name: params.name,
			description: params.description,
			startDate: params.startDate,
			endDate: params.endDate,
			status: params.status,
			createdBy: params.createdBy,
			updatedBy: params.createdBy,
		});

		if (params.members.length > 0) {
			await tx.insert(projectMember).values(
				params.members.map((m) => ({
					id: crypto.randomUUID(),
					organizationId: params.organizationId,
					projectId: params.id,
					employeeId: m.employeeId,
					projectRole: m.projectRole,
					assignedBy: params.createdBy,
				})),
			);
		}
	});

	const loaded = await findActiveProjectById(params.organizationId, params.id);
	if (!loaded) {
		throw new Error("Failed to load created project");
	}
	return loaded;
}

export async function updateProjectWithMembers(params: {
	id: string;
	organizationId: string;
	projectCode: string;
	name: string;
	description: string;
	startDate: string;
	endDate: string;
	status: ProjectStatus;
	updatedBy: string;
	members?: Array<{ employeeId: string; projectRole: ProjectMemberRole }>;
}): Promise<ProjectWithMembers | null> {
	await db.transaction(async (tx) => {
		await tx
			.update(project)
			.set({
				projectCode: params.projectCode,
				name: params.name,
				description: params.description,
				startDate: params.startDate,
				endDate: params.endDate,
				status: params.status,
				updatedBy: params.updatedBy,
			})
			.where(
				and(
					eq(project.organizationId, params.organizationId),
					eq(project.id, params.id),
					isNull(project.deletedAt),
				),
			);

		if (params.members) {
			await tx
				.delete(projectMember)
				.where(
					and(
						eq(projectMember.organizationId, params.organizationId),
						eq(projectMember.projectId, params.id),
					),
				);

			if (params.members.length > 0) {
				await tx.insert(projectMember).values(
					params.members.map((m) => ({
						id: crypto.randomUUID(),
						organizationId: params.organizationId,
						projectId: params.id,
						employeeId: m.employeeId,
						projectRole: m.projectRole,
						assignedBy: params.updatedBy,
					})),
				);
			}
		}
	});

	return findActiveProjectById(params.organizationId, params.id);
}

export async function softDeleteProjectById(
	organizationId: string,
	id: string,
	deletedBy: string,
): Promise<boolean> {
	const [deleted] = await db
		.update(project)
		.set({ deletedAt: new Date(), deletedBy })
		.where(
			and(
				eq(project.organizationId, organizationId),
				eq(project.id, id),
				isNull(project.deletedAt),
			),
		)
		.returning({ id: project.id });

	return Boolean(deleted);
}
