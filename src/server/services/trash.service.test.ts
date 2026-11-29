import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	listTrashItems,
	permanentlyDeleteTrashItems,
	purgeExpiredTrash,
	restoreTrashItems,
	TrashDomainError,
} from "#/server/services/trash.service";

const mockRequireOrgScope = vi.fn();
const mockFindActiveEmployeeByUserId = vi.fn();
const mockQueryTrashedItemsPage = vi.fn();
const mockRestoreEmployeeInDb = vi.fn();
const mockRestoreProjectInDb = vi.fn();
const mockRestoreOrganizationInDb = vi.fn();
const mockRestoreTimesheetEntryInDb = vi.fn();
const mockHardDeleteEmployeeInDb = vi.fn();
const mockPurgeExpiredTrashFromDb = vi.fn();
const mockDeleteObject = vi.fn();
const mockRecordAuditLog = vi.fn();

vi.mock("#/server/auth/guards", () => {
	class AuthError extends Error {
		readonly status: number;
		constructor(message: string, status: number) {
			super(message);
			this.status = status;
		}
	}
	return {
		AuthError,
		requireOrgScope: (...args: unknown[]) => mockRequireOrgScope(...args),
	};
});

vi.mock("#/server/repositories/employee.repository", () => ({
	findActiveEmployeeByUserId: (...args: unknown[]) =>
		mockFindActiveEmployeeByUserId(...args),
}));

vi.mock("#/server/repositories/trash.repository", () => ({
	TRASH_RETENTION_DAYS: 30,
	queryTrashedItemsPage: (...args: unknown[]) =>
		mockQueryTrashedItemsPage(...args),
	restoreEmployeeInDb: (...args: unknown[]) => mockRestoreEmployeeInDb(...args),
	restoreProjectInDb: (...args: unknown[]) => mockRestoreProjectInDb(...args),
	restoreOrganizationInDb: (...args: unknown[]) =>
		mockRestoreOrganizationInDb(...args),
	restoreTimesheetInDb: vi.fn(),
	restoreTimesheetEntryInDb: (...args: unknown[]) =>
		mockRestoreTimesheetEntryInDb(...args),
	restoreEmployeeRoleInDb: vi.fn(),
	hardDeleteEmployeeInDb: (...args: unknown[]) =>
		mockHardDeleteEmployeeInDb(...args),
	hardDeleteProjectInDb: vi.fn(),
	hardDeleteOrganizationInDb: vi.fn(),
	hardDeleteTimesheetInDb: vi.fn(),
	hardDeleteTimesheetEntryInDb: vi.fn(),
	hardDeleteEmployeeRoleInDb: vi.fn(),
	purgeExpiredTrashFromDb: (...args: unknown[]) =>
		mockPurgeExpiredTrashFromDb(...args),
}));

vi.mock("#/integrations/storage", () => ({
	getStorageProvider: () => ({
		deleteObject: (...args: unknown[]) => mockDeleteObject(...args),
	}),
}));

vi.mock("#/server/audit/audit.service", () => ({
	recordAuditLog: (...args: unknown[]) => mockRecordAuditLog(...args),
}));

describe("trash.service (ADR-017)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("scopes listTrashItems by role (ADMIN own org, USER own employee)", async () => {
		mockRequireOrgScope.mockResolvedValueOnce({
			isSuperAdmin: false,
			organizationId: "org-1",
			session: { user: { id: "u-admin", role: "ADMIN" } },
		});
		mockQueryTrashedItemsPage.mockResolvedValueOnce({
			items: [],
			totalCount: 0,
			page: 1,
			pageSize: 20,
			totalPages: 1,
		});

		await listTrashItems({
			entityType: "all",
			page: 1,
			pageSize: 20,
		});

		expect(mockQueryTrashedItemsPage).toHaveBeenCalledWith(
			expect.objectContaining({
				isSuperAdmin: false,
				scopedOrganizationId: "org-1",
				scopedEmployeeId: null,
			}),
		);

		mockRequireOrgScope.mockResolvedValueOnce({
			isSuperAdmin: false,
			organizationId: "org-1",
			session: { user: { id: "u-emp", role: "USER" } },
		});
		mockFindActiveEmployeeByUserId.mockResolvedValueOnce({ id: "emp-1" });
		mockQueryTrashedItemsPage.mockResolvedValueOnce({
			items: [],
			totalCount: 0,
			page: 1,
			pageSize: 20,
			totalPages: 1,
		});

		await listTrashItems({
			entityType: "all",
			page: 1,
			pageSize: 20,
		});

		expect(mockQueryTrashedItemsPage).toHaveBeenLastCalledWith(
			expect.objectContaining({
				isSuperAdmin: false,
				scopedOrganizationId: "org-1",
				scopedEmployeeId: "emp-1",
			}),
		);
	});

	it("rejects restore on conflict with typed TrashDomainError", async () => {
		mockRequireOrgScope.mockResolvedValue({
			isSuperAdmin: false,
			organizationId: "org-1",
			session: { user: { id: "u-admin", role: "ADMIN" } },
		});
		mockRestoreEmployeeInDb.mockResolvedValueOnce({
			ok: false,
			reason: "RESTORE_CONFLICT_CODE",
		});

		await expect(
			restoreTrashItems({
				items: [{ entityType: "employee", id: "emp-1" }],
			}),
		).rejects.toMatchObject({
			name: "TrashDomainError",
			code: "RESTORE_CONFLICT_CODE",
		});

		mockRestoreTimesheetEntryInDb.mockResolvedValueOnce({
			ok: false,
			reason: "RESTORE_CONFLICT_OVERLAP",
		});

		await expect(
			restoreTrashItems({
				items: [{ entityType: "timesheet_entry", id: "entry-1" }],
			}),
		).rejects.toBeInstanceOf(TrashDomainError);
	});

	it("blocks non-SUPER_ADMIN from restoring or deleting organizations", async () => {
		mockRequireOrgScope.mockResolvedValue({
			isSuperAdmin: false,
			organizationId: "org-1",
			session: { user: { id: "u-admin", role: "ADMIN" } },
		});

		await expect(
			restoreTrashItems({
				items: [{ entityType: "organization", id: "org-1" }],
			}),
		).rejects.toThrow("FORBIDDEN_ROLE");
	});

	it("permanently deletes from Trash, cleans storage best-effort, and audits with zero PII", async () => {
		mockRequireOrgScope.mockResolvedValue({
			isSuperAdmin: true,
			organizationId: null,
			session: { user: { id: "u-sa", role: "SUPER_ADMIN" } },
		});
		mockHardDeleteEmployeeInDb.mockResolvedValueOnce({
			id: "emp-1",
			organizationId: "org-1",
			recordCode: "EMP-0001",
			storageKeys: ["avatars/emp-1.png", "docs/emp-1-contract.pdf"],
		});
		mockDeleteObject
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error("R2 transient error"));

		const res = await permanentlyDeleteTrashItems({
			items: [{ entityType: "employee", id: "emp-1" }],
		});

		expect(res).toEqual({ deletedCount: 1, deletedStorageCount: 1 });
		expect(mockRecordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: "u-sa",
				action: "employee.permanently_deleted",
				resource: "employee",
				resourceId: "emp-1",
				metadata: expect.objectContaining({
					organizationId: "org-1",
					recordCodes: ["EMP-0001"],
					deletedStorageCount: 1,
					fromTrash: true,
				}),
			}),
		);
	});

	it("purgeExpiredTrash(30) purges expired rows, cleans storage, and writes SYSTEM audit log", async () => {
		mockPurgeExpiredTrashFromDb.mockResolvedValueOnce({
			purgedCountsByEntity: {
				timesheet_entry: 2,
				timesheet: 1,
				project: 0,
				employee: 1,
				employee_role: 0,
				organization: 0,
			},
			storageKeys: ["avatars/old.png"],
		});
		mockDeleteObject.mockResolvedValueOnce(undefined);

		const res = await purgeExpiredTrash(30);

		expect(res.retentionDays).toBe(30);
		expect(res.deletedStorageObjectCount).toBe(1);
		expect(mockRecordAuditLog).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: null,
				actorRole: "SYSTEM",
				action: "trash.auto_purged",
				resource: "trash",
				metadata: expect.objectContaining({
					retentionDays: 30,
					deletedStorageObjectCount: 1,
				}),
			}),
		);
	});
});
