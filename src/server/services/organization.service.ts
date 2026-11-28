import crypto from "node:crypto";
import {
	ALLOWED_LOGO_MIME_TYPES,
	type CreateOrganizationInput,
	MAX_LOGO_SIZE_BYTES,
	type UpdateOrganizationInput,
} from "#/features/organizations/schemas";
import { recordAuditLog } from "#/server/audit/audit.service";
import { requirePermission } from "#/server/auth/guards";
import {
	findOrganizationById,
	findOrganizationBySlug,
	insertOrganization,
	listActiveOrganizations,
	type OrganizationRecord,
	softDeleteOrganizationById,
	updateOrganizationById,
} from "#/server/repositories/organization.repository";

export class OrganizationError extends Error {
	readonly code:
		| "SLUG_TAKEN"
		| "NOT_FOUND"
		| "INVALID_LOGO_TYPE"
		| "LOGO_TOO_LARGE";

	constructor(code: OrganizationError["code"], message: string) {
		super(message);
		this.name = "OrganizationError";
		this.code = code;
	}
}

export function validateOrganizationLogoFile(
	mimeType: string,
	sizeBytes: number,
): void {
	if (
		!(ALLOWED_LOGO_MIME_TYPES as readonly string[]).includes(
			mimeType.toLowerCase(),
		)
	) {
		throw new OrganizationError(
			"INVALID_LOGO_TYPE",
			"Organization logo must be JPG, PNG, or WebP (SVG is blocked).",
		);
	}
	if (sizeBytes <= 0 || sizeBytes > MAX_LOGO_SIZE_BYTES) {
		throw new OrganizationError(
			"LOGO_TOO_LARGE",
			"Organization logo must be 2 MB or smaller.",
		);
	}
}

export async function listOrganizations(): Promise<OrganizationRecord[]> {
	await requirePermission("organizations.manage");
	return listActiveOrganizations();
}

export async function createOrganization(
	input: CreateOrganizationInput,
): Promise<OrganizationRecord> {
	const session = await requirePermission("organizations.manage");

	const existing = await findOrganizationBySlug(input.slug);
	if (existing) {
		throw new OrganizationError(
			"SLUG_TAKEN",
			`Organization slug '${input.slug}' is already in use.`,
		);
	}

	const created = await insertOrganization({
		id: crypto.randomUUID(),
		name: input.name,
		slug: input.slug,
		industry: input.industry ?? null,
		contactEmail: input.contactEmail ?? null,
		contactPhone: input.contactPhone ?? null,
		website: input.website ?? null,
		address: input.address ?? null,
		timezone: input.timezone,
		status: input.status,
		createdBy: session.user.id,
	});

	await recordAuditLog({
		actorId: session.user.id,
		action: "organization.created",
		resource: "organization",
		resourceId: created.id,
		metadata: { slug: created.slug, status: created.status },
	});

	return created;
}

export async function updateOrganization(
	input: UpdateOrganizationInput,
): Promise<OrganizationRecord> {
	const session = await requirePermission("organizations.manage");

	const current = await findOrganizationById(input.id);
	if (!current) {
		throw new OrganizationError("NOT_FOUND", "Organization not found.");
	}

	if (input.slug && input.slug !== current.slug) {
		const conflict = await findOrganizationBySlug(input.slug);
		if (conflict && conflict.id !== input.id) {
			throw new OrganizationError(
				"SLUG_TAKEN",
				`Organization slug '${input.slug}' is already in use.`,
			);
		}
	}

	const { id, ...fields } = input;
	const updated = await updateOrganizationById(id, fields);
	if (!updated) {
		throw new OrganizationError("NOT_FOUND", "Organization not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "organization.updated",
		resource: "organization",
		resourceId: updated.id,
		metadata: { slug: updated.slug, status: updated.status },
	});

	return updated;
}

export async function deleteOrganization(id: string): Promise<{ ok: true }> {
	const session = await requirePermission("organizations.manage");
	const deleted = await softDeleteOrganizationById(id, session.user.id);
	if (!deleted) {
		throw new OrganizationError("NOT_FOUND", "Organization not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "organization.trashed",
		resource: "organization",
		resourceId: id,
		metadata: { retentionDays: 30 },
	});

	return { ok: true };
}
