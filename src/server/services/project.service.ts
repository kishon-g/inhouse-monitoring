import crypto from "node:crypto";
import type { ProjectMemberRole } from "#/db/schema";
import type {
	CreateProjectInput,
	UpdateProjectInput,
} from "#/features/projects/schemas";
import { recordAuditLog } from "#/server/audit/audit.service";
import { AuthError, requireConcreteOrgScope } from "#/server/auth/guards";
import { hasRolePermission } from "#/server/permissions/rbac";
import { findActiveEmployeeByUserId } from "#/server/repositories/employee.repository";
import {
	findActiveEmployeeIdsInOrg,
	findActiveProjectById,
	findActiveProjectByName,
	generateNextProjectCode,
	insertProjectWithMembers,
	listActiveProjectsByOrg,
	listAssignedActiveProjectsForEmployee,
	type ProjectWithMembers,
	softDeleteProjectById,
	updateProjectWithMembers,
} from "#/server/repositories/project.repository";
import { hardDeleteProjectInDb } from "#/server/repositories/trash.repository";

export class ProjectError extends Error {
	readonly code: "NOT_FOUND" | "NAME_TAKEN" | "CROSS_ORG_MEMBER";

	constructor(code: ProjectError["code"], message: string) {
		super(message);
		this.name = "ProjectError";
		this.code = code;
	}
}

function buildMemberRows(input: {
	pmIds: string[];
	techLeadIds: string[];
	devIds: string[];
	designerIds: string[];
	qaIds: string[];
}): Array<{ employeeId: string; projectRole: ProjectMemberRole }> {
	const rows: Array<{ employeeId: string; projectRole: ProjectMemberRole }> =
		[];
	const add = (ids: string[], role: ProjectMemberRole) => {
		for (const employeeId of new Set(ids)) {
			rows.push({ employeeId, projectRole: role });
		}
	};
	add(input.pmIds, "PM");
	add(input.techLeadIds, "TECH_LEAD");
	add(input.devIds, "DEV");
	add(input.designerIds, "DESIGNER");
	add(input.qaIds, "QA");
	return rows;
}

async function assertAllMembersBelongToOrg(
	organizationId: string,
	members: Array<{ employeeId: string; projectRole: ProjectMemberRole }>,
): Promise<void> {
	const uniqueIds = [...new Set(members.map((m) => m.employeeId))];
	const validIds = await findActiveEmployeeIdsInOrg(organizationId, uniqueIds);
	for (const id of uniqueIds) {
		if (!validIds.has(id)) {
			throw new AuthError("FORBIDDEN_CROSS_ORG_MEMBER", 403);
		}
	}
}

export async function listProjects(
	targetOrganizationId?: string | null,
): Promise<ProjectWithMembers[]> {
	const { session, organizationId, isSuperAdmin } =
		await requireConcreteOrgScope(targetOrganizationId, "projects.view");

	if (isSuperAdmin || session.user.role === "ADMIN") {
		return listActiveProjectsByOrg(organizationId);
	}

	const emp = await findActiveEmployeeByUserId(organizationId, session.user.id);
	if (!emp) {
		return [];
	}
	return listAssignedActiveProjectsForEmployee(organizationId, emp.id);
}

export async function getProjectById(
	id: string,
	targetOrganizationId?: string | null,
): Promise<ProjectWithMembers> {
	const { session, organizationId, isSuperAdmin } =
		await requireConcreteOrgScope(targetOrganizationId, "projects.view");

	const record = await findActiveProjectById(organizationId, id);
	if (!record) {
		throw new ProjectError("NOT_FOUND", "Project not found.");
	}

	if (!isSuperAdmin && session.user.role === "USER") {
		const emp = await findActiveEmployeeByUserId(
			organizationId,
			session.user.id,
		);
		const isAssigned =
			emp && record.members.some((m) => m.employeeId === emp.id);
		if (!isAssigned) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
	}

	return record;
}

export async function createProject(
	input: CreateProjectInput,
): Promise<ProjectWithMembers> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"projects.manage",
	);

	const existingName = await findActiveProjectByName(
		organizationId,
		input.name,
	);
	if (existingName) {
		throw new ProjectError(
			"NAME_TAKEN",
			`A project named '${input.name}' already exists in this organization.`,
		);
	}

	const members = buildMemberRows(input);
	await assertAllMembersBelongToOrg(organizationId, members);

	const projectCode =
		input.projectCode ?? (await generateNextProjectCode(organizationId));

	const created = await insertProjectWithMembers({
		id: crypto.randomUUID(),
		organizationId,
		projectCode,
		name: input.name,
		description: input.description,
		startDate: input.startDate,
		endDate: input.endDate,
		status: input.status,
		createdBy: session.user.id,
		members,
	});

	await recordAuditLog({
		actorId: session.user.id,
		action: "project.created",
		resource: "project",
		resourceId: created.id,
		metadata: {
			organizationId,
			projectCode: created.projectCode,
			status: created.status,
			memberCount: members.length,
		},
	});

	return created;
}

export async function updateProject(
	input: UpdateProjectInput,
): Promise<ProjectWithMembers> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"projects.manage",
	);

	const current = await findActiveProjectById(organizationId, input.id);
	if (!current) {
		throw new ProjectError("NOT_FOUND", "Project not found.");
	}

	if (input.name && input.name !== current.name) {
		const conflict = await findActiveProjectByName(organizationId, input.name);
		if (conflict && conflict.id !== current.id) {
			throw new ProjectError(
				"NAME_TAKEN",
				`A project named '${input.name}' already exists in this organization.`,
			);
		}
	}

	let members:
		| Array<{ employeeId: string; projectRole: ProjectMemberRole }>
		| undefined;
	if (
		input.pmIds ||
		input.techLeadIds ||
		input.devIds ||
		input.designerIds ||
		input.qaIds
	) {
		const currentByRole = (role: ProjectMemberRole) =>
			current.members
				.filter((m) => m.projectRole === role)
				.map((m) => m.employeeId);
		members = buildMemberRows({
			pmIds: input.pmIds ?? currentByRole("PM"),
			techLeadIds: input.techLeadIds ?? currentByRole("TECH_LEAD"),
			devIds: input.devIds ?? currentByRole("DEV"),
			designerIds: input.designerIds ?? currentByRole("DESIGNER"),
			qaIds: input.qaIds ?? currentByRole("QA"),
		});
		await assertAllMembersBelongToOrg(organizationId, members);
	}

	const updated = await updateProjectWithMembers({
		id: current.id,
		organizationId,
		projectCode: input.projectCode ?? current.projectCode,
		name: input.name ?? current.name,
		description: input.description ?? current.description,
		startDate: input.startDate ?? current.startDate,
		endDate: input.endDate ?? current.endDate,
		status: input.status ?? current.status,
		updatedBy: session.user.id,
		members,
	});

	if (!updated) {
		throw new ProjectError("NOT_FOUND", "Project not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "project.updated",
		resource: "project",
		resourceId: updated.id,
		metadata: {
			organizationId,
			projectCode: updated.projectCode,
			status: updated.status,
		},
	});

	return updated;
}

export async function deleteProject(
	id: string,
	targetOrganizationId?: string | null,
	options?: { permanent?: boolean },
): Promise<{ ok: true }> {
	const { session, organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"projects.manage",
	);

	if (options?.permanent) {
		const canPermanent = await hasRolePermission(
			session.user.role,
			"trash.permanent_delete",
		);
		if (!canPermanent) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const deleted = await hardDeleteProjectInDb(id, organizationId, false);
		if (!deleted) {
			throw new ProjectError("NOT_FOUND", "Project not found.");
		}
		await recordAuditLog({
			actorId: session.user.id,
			action: "project.permanently_deleted",
			resource: "project",
			resourceId: id,
			metadata: {
				organizationId,
				entityType: "project",
				bulk: false,
				count: 1,
				recordCodes: [deleted.recordCode],
				deletedStorageCount: 0,
				fromTrash: false,
			},
		});
		return { ok: true };
	}

	const ok = await softDeleteProjectById(organizationId, id, session.user.id);
	if (!ok) {
		throw new ProjectError("NOT_FOUND", "Project not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "project.trashed",
		resource: "project",
		resourceId: id,
		metadata: {
			organizationId,
			entityType: "project",
			bulk: false,
			count: 1,
			retentionDays: 30,
		},
	});

	return { ok: true };
}
