import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "#/db/index";
import { type OrganizationStatus, organization } from "#/db/schema";

export interface OrganizationRecord {
	id: string;
	name: string;
	slug: string;
	logoStorageKey: string | null;
	industry: string | null;
	contactEmail: string | null;
	contactPhone: string | null;
	website: string | null;
	address: string | null;
	timezone: string;
	status: OrganizationStatus;
	createdBy: string | null;
	createdAt: Date;
	updatedAt: Date;
}

export async function listActiveOrganizations(): Promise<OrganizationRecord[]> {
	return db
		.select({
			id: organization.id,
			name: organization.name,
			slug: organization.slug,
			logoStorageKey: organization.logoStorageKey,
			industry: organization.industry,
			contactEmail: organization.contactEmail,
			contactPhone: organization.contactPhone,
			website: organization.website,
			address: organization.address,
			timezone: organization.timezone,
			status: organization.status,
			createdBy: organization.createdBy,
			createdAt: organization.createdAt,
			updatedAt: organization.updatedAt,
		})
		.from(organization)
		.where(isNull(organization.deletedAt))
		.orderBy(asc(organization.name));
}

export async function findOrganizationById(
	id: string,
): Promise<OrganizationRecord | null> {
	const [row] = await db
		.select({
			id: organization.id,
			name: organization.name,
			slug: organization.slug,
			logoStorageKey: organization.logoStorageKey,
			industry: organization.industry,
			contactEmail: organization.contactEmail,
			contactPhone: organization.contactPhone,
			website: organization.website,
			address: organization.address,
			timezone: organization.timezone,
			status: organization.status,
			createdBy: organization.createdBy,
			createdAt: organization.createdAt,
			updatedAt: organization.updatedAt,
		})
		.from(organization)
		.where(and(eq(organization.id, id), isNull(organization.deletedAt)))
		.limit(1);

	return row ?? null;
}

export async function findOrganizationBySlug(
	slug: string,
): Promise<{ id: string; slug: string } | null> {
	const [row] = await db
		.select({ id: organization.id, slug: organization.slug })
		.from(organization)
		.where(and(eq(organization.slug, slug), isNull(organization.deletedAt)))
		.limit(1);

	return row ?? null;
}

export async function insertOrganization(values: {
	id: string;
	name: string;
	slug: string;
	industry: string | null;
	contactEmail: string | null;
	contactPhone: string | null;
	website: string | null;
	address: string | null;
	timezone: string;
	status: OrganizationStatus;
	createdBy: string;
}): Promise<OrganizationRecord> {
	const [created] = await db.insert(organization).values(values).returning({
		id: organization.id,
		name: organization.name,
		slug: organization.slug,
		logoStorageKey: organization.logoStorageKey,
		industry: organization.industry,
		contactEmail: organization.contactEmail,
		contactPhone: organization.contactPhone,
		website: organization.website,
		address: organization.address,
		timezone: organization.timezone,
		status: organization.status,
		createdBy: organization.createdBy,
		createdAt: organization.createdAt,
		updatedAt: organization.updatedAt,
	});

	return created;
}

export async function updateOrganizationById(
	id: string,
	values: Partial<{
		name: string;
		slug: string;
		logoStorageKey: string | null;
		industry: string | null;
		contactEmail: string | null;
		contactPhone: string | null;
		website: string | null;
		address: string | null;
		timezone: string;
		status: OrganizationStatus;
	}>,
): Promise<OrganizationRecord | null> {
	const [updated] = await db
		.update(organization)
		.set(values)
		.where(and(eq(organization.id, id), isNull(organization.deletedAt)))
		.returning({
			id: organization.id,
			name: organization.name,
			slug: organization.slug,
			logoStorageKey: organization.logoStorageKey,
			industry: organization.industry,
			contactEmail: organization.contactEmail,
			contactPhone: organization.contactPhone,
			website: organization.website,
			address: organization.address,
			timezone: organization.timezone,
			status: organization.status,
			createdBy: organization.createdBy,
			createdAt: organization.createdAt,
			updatedAt: organization.updatedAt,
		});

	return updated ?? null;
}

export async function softDeleteOrganizationById(
	id: string,
	deletedBy: string,
): Promise<boolean> {
	const [deleted] = await db
		.update(organization)
		.set({ deletedAt: new Date(), deletedBy })
		.where(and(eq(organization.id, id), isNull(organization.deletedAt)))
		.returning({ id: organization.id });

	return Boolean(deleted);
}
