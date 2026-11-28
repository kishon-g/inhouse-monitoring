import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	requirePermission: vi.fn(),
	recordAuditLog: vi.fn(),
	listActiveOrganizations: vi.fn(),
	findOrganizationById: vi.fn(),
	findOrganizationBySlug: vi.fn(),
	insertOrganization: vi.fn(),
	updateOrganizationById: vi.fn(),
	softDeleteOrganizationById: vi.fn(),
}));

vi.mock("#/server/auth/guards", () => ({
	requirePermission: mocks.requirePermission,
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: mocks.recordAuditLog,
}));

vi.mock("#/server/repositories/organization.repository", () => ({
	listActiveOrganizations: mocks.listActiveOrganizations,
	findOrganizationById: mocks.findOrganizationById,
	findOrganizationBySlug: mocks.findOrganizationBySlug,
	insertOrganization: mocks.insertOrganization,
	updateOrganizationById: mocks.updateOrganizationById,
	softDeleteOrganizationById: mocks.softDeleteOrganizationById,
}));

import {
	createOrganization,
	deleteOrganization,
	OrganizationError,
	validateOrganizationLogoFile,
} from "#/server/services/organization.service";

describe("organization.service (ADR-007)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.requirePermission.mockResolvedValue({
			user: { id: "sa-1", role: "SUPER_ADMIN" },
		});
	});

	it("creates an organization with unique slug and writes an audit log", async () => {
		mocks.findOrganizationBySlug.mockResolvedValueOnce(null);
		mocks.insertOrganization.mockResolvedValueOnce({
			id: "org-1",
			name: "Acme Corp",
			slug: "acme-corp",
			status: "ACTIVE",
		});

		const created = await createOrganization({
			name: "Acme Corp",
			slug: "acme-corp",
			industry: "Software",
			contactEmail: "hello@acme.com",
			contactPhone: "+94771234567",
			website: "https://acme.com",
			address: "Colombo",
			timezone: "Asia/Colombo",
			status: "ACTIVE",
		});

		expect(created.slug).toBe("acme-corp");
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "organization.created",
				resource: "organization",
				resourceId: "org-1",
			}),
		);
	});

	it("rejects duplicate slugs with SLUG_TAKEN", async () => {
		mocks.findOrganizationBySlug.mockResolvedValueOnce({
			id: "org-existing",
			slug: "acme-corp",
		});

		await expect(
			createOrganization({
				name: "Acme Corp",
				slug: "acme-corp",
				industry: null,
				contactEmail: null,
				contactPhone: null,
				website: null,
				address: null,
				timezone: "UTC",
				status: "ACTIVE",
			}),
		).rejects.toMatchObject({
			name: "OrganizationError",
			code: "SLUG_TAKEN",
		});
	});

	it("blocks SVG and oversized organization logos", () => {
		expect(() => validateOrganizationLogoFile("image/svg+xml", 1024)).toThrow(
			OrganizationError,
		);
		expect(() =>
			validateOrganizationLogoFile("image/png", 3 * 1024 * 1024),
		).toThrow(OrganizationError);
		expect(() =>
			validateOrganizationLogoFile("image/webp", 500_000),
		).not.toThrow();
	});

	it("soft-deletes an organization and writes organization.trashed audit log", async () => {
		mocks.softDeleteOrganizationById.mockResolvedValueOnce(true);
		await expect(deleteOrganization("org-1")).resolves.toEqual({ ok: true });
		expect(mocks.recordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "organization.trashed",
				resourceId: "org-1",
			}),
		);
	});
});
