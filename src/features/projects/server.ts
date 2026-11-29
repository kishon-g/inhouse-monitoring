import { createServerFn } from "@tanstack/react-start";
import {
	createProjectSchema,
	projectIdSchema,
	projectOrgScopeSchema,
	updateProjectSchema,
} from "#/features/projects/schemas";
import {
	createProject,
	deleteProject,
	getProjectById,
	listProjects,
	updateProject,
} from "#/server/services/project.service";

export const listProjectsFn = createServerFn({ method: "POST" })
	.validator(projectOrgScopeSchema)
	.handler(async ({ data }) => {
		return listProjects(data.organizationId);
	});

export const getProjectByIdFn = createServerFn({ method: "POST" })
	.validator(projectIdSchema)
	.handler(async ({ data }) => {
		return getProjectById(data.id, data.organizationId);
	});

export const createProjectFn = createServerFn({ method: "POST" })
	.validator(createProjectSchema)
	.handler(async ({ data }) => {
		return createProject(data);
	});

export const updateProjectFn = createServerFn({ method: "POST" })
	.validator(updateProjectSchema)
	.handler(async ({ data }) => {
		return updateProject(data);
	});

export const deleteProjectFn = createServerFn({ method: "POST" })
	.validator(projectIdSchema)
	.handler(async ({ data }) => {
		return deleteProject(data.id, data.organizationId, {
			permanent: data.permanent,
		});
	});
