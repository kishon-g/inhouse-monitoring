import { createServerFn } from "@tanstack/react-start";
import {
	createOrganizationSchema,
	deleteOrganizationSchema,
	updateOrganizationSchema,
} from "#/features/organizations/schemas";
import {
	createOrganization,
	deleteOrganization,
	listOrganizations,
	updateOrganization,
} from "#/server/services/organization.service";

export const listOrganizationsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return listOrganizations();
	},
);

export const createOrganizationFn = createServerFn({ method: "POST" })
	.validator(createOrganizationSchema)
	.handler(async ({ data }) => {
		return createOrganization(data);
	});

export const updateOrganizationFn = createServerFn({ method: "POST" })
	.validator(updateOrganizationSchema)
	.handler(async ({ data }) => {
		return updateOrganization(data);
	});

export const deleteOrganizationFn = createServerFn({ method: "POST" })
	.validator(deleteOrganizationSchema)
	.handler(async ({ data }) => {
		return deleteOrganization(data.id, { permanent: data.permanent });
	});
