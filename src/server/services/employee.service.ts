import crypto from "node:crypto";
import {
	ALLOWED_AVATAR_MIME_TYPES,
	ALLOWED_DOCUMENT_MIME_TYPES,
	type CreateEmployeeInput,
	type CreateEmployeeRoleInput,
	type ExportEmployeesInput,
	type ListEmployeesQueryInput,
	MAX_AVATAR_SIZE_BYTES,
	MAX_DOCUMENT_SIZE_BYTES,
	type UpdateEmployeeInput,
	type UpdateEmployeeRoleInput,
} from "#/features/employees/schemas";
import { getStorageProvider } from "#/integrations/storage";
import { recordAuditLog } from "#/server/audit/audit.service";
import {
	AuthError,
	requireConcreteOrgScope,
	requireOrgScope,
} from "#/server/auth/guards";
import { hasRolePermission } from "#/server/permissions/rbac";
import {
	type EmployeeAttachmentRecord,
	type EmployeeDetailsRecord,
	type EmployeeDomainRecord,
	type EmployeeExportRecord,
	type EmployeeFilterOptions,
	type EmployeeTableRow,
	findActiveEmployeeById,
	findActiveEmployeeDetailsById,
	findActiveEmployeesForExport,
	generateNextEmployeeCode,
	getEmployeeFilterOptionsFromDb,
	insertEncryptedEmployee,
	listActiveEmployeesByOrg,
	queryEmployeesPage,
	softDeleteEmployeeById,
	softDeleteEmployeesByIds,
	updateEncryptedEmployee,
} from "#/server/repositories/employee.repository";
import {
	type EmployeeRoleRecord,
	findEmployeeRoleById,
	insertEmployeeRole,
	listEmployeeRolesByOrg,
	softDeleteEmployeeRoleById,
	updateEmployeeRoleById,
} from "#/server/repositories/employee-role.repository";
import {
	hardDeleteEmployeeInDb,
	hardDeleteEmployeeRoleInDb,
} from "#/server/repositories/trash.repository";
import { deleteStorageKeysBestEffort } from "#/server/services/trash.service";

export class EmployeeDomainError extends Error {
	readonly code:
		| "NOT_FOUND"
		| "INVALID_PARENT_ROLE"
		| "ROLE_CYCLE_DETECTED"
		| "INVALID_HIERARCHY_LEVEL"
		| "INVALID_MANAGER"
		| "MANAGER_CYCLE_DETECTED"
		| "INVALID_FILE_TYPE"
		| "FILE_TOO_LARGE";

	constructor(code: EmployeeDomainError["code"], message: string) {
		super(message);
		this.name = "EmployeeDomainError";
		this.code = code;
	}
}

export function validateEmployeeUploadFile(
	kind: "avatar" | "document",
	mimeType: string,
	sizeBytes: number,
): void {
	const allowed =
		kind === "avatar" ? ALLOWED_AVATAR_MIME_TYPES : ALLOWED_DOCUMENT_MIME_TYPES;
	const maxSize =
		kind === "avatar" ? MAX_AVATAR_SIZE_BYTES : MAX_DOCUMENT_SIZE_BYTES;

	if (!(allowed as readonly string[]).includes(mimeType.toLowerCase())) {
		throw new EmployeeDomainError(
			"INVALID_FILE_TYPE",
			`Unsupported ${kind} file type '${mimeType}' (SVG and executables are blocked).`,
		);
	}
	if (sizeBytes <= 0 || sizeBytes > maxSize) {
		throw new EmployeeDomainError(
			"FILE_TOO_LARGE",
			`${kind} exceeds maximum allowed size.`,
		);
	}
}

async function assertValidRoleHierarchy(
	organizationId: string,
	roleId: string | null,
	parentRoleId: string | null,
	hierarchyLevel: number,
): Promise<void> {
	if (!parentRoleId) {
		return;
	}
	if (roleId && parentRoleId === roleId) {
		throw new EmployeeDomainError(
			"ROLE_CYCLE_DETECTED",
			"An employee role cannot be its own parent.",
		);
	}

	const parent = await findEmployeeRoleById(organizationId, parentRoleId);
	if (!parent) {
		throw new EmployeeDomainError(
			"INVALID_PARENT_ROLE",
			"Parent role not found in this organization.",
		);
	}

	if (hierarchyLevel <= parent.hierarchyLevel) {
		throw new EmployeeDomainError(
			"INVALID_HIERARCHY_LEVEL",
			`Child role hierarchy level (${hierarchyLevel}) must be greater than parent level (${parent.hierarchyLevel}).`,
		);
	}

	// Walk ancestor chain to guarantee an acyclic tree
	const visited = new Set<string>(roleId ? [roleId] : []);
	let cursor: EmployeeRoleRecord | null = parent;
	while (cursor) {
		if (visited.has(cursor.id)) {
			throw new EmployeeDomainError(
				"ROLE_CYCLE_DETECTED",
				"Parent role assignment would create a cycle in the hierarchy.",
			);
		}
		visited.add(cursor.id);
		cursor = cursor.parentRoleId
			? await findEmployeeRoleById(organizationId, cursor.parentRoleId)
			: null;
	}
}

async function assertValidManagerLine(
	organizationId: string,
	employeeId: string,
	managerEmployeeId: string | null,
): Promise<void> {
	if (!managerEmployeeId) {
		return;
	}
	if (managerEmployeeId === employeeId) {
		throw new EmployeeDomainError(
			"MANAGER_CYCLE_DETECTED",
			"An employee cannot be their own reporting manager.",
		);
	}

	const manager = await findActiveEmployeeById(
		organizationId,
		managerEmployeeId,
	);
	if (!manager) {
		throw new EmployeeDomainError(
			"INVALID_MANAGER",
			"Reporting manager not found in this organization.",
		);
	}

	const visited = new Set<string>([employeeId]);
	let cursor: EmployeeDomainRecord | null = manager;
	while (cursor) {
		if (visited.has(cursor.id)) {
			throw new EmployeeDomainError(
				"MANAGER_CYCLE_DETECTED",
				"Reporting manager assignment would create a cycle.",
			);
		}
		visited.add(cursor.id);
		cursor = cursor.managerEmployeeId
			? await findActiveEmployeeById(organizationId, cursor.managerEmployeeId)
			: null;
	}
}

export async function listEmployeeRoles(
	targetOrganizationId?: string | null,
): Promise<EmployeeRoleRecord[]> {
	const { organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"employees.list.view",
	);
	return listEmployeeRolesByOrg(organizationId);
}

export async function createEmployeeRole(
	input: CreateEmployeeRoleInput,
): Promise<EmployeeRoleRecord> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"employees.roles.manage",
	);

	await assertValidRoleHierarchy(
		organizationId,
		null,
		input.parentRoleId ?? null,
		input.hierarchyLevel,
	);

	const created = await insertEmployeeRole({
		id: crypto.randomUUID(),
		organizationId,
		name: input.name,
		code: input.code ?? null,
		parentRoleId: input.parentRoleId ?? null,
		hierarchyLevel: input.hierarchyLevel,
		canApproveTimesheets: input.canApproveTimesheets,
		description: input.description ?? null,
	});

	await recordAuditLog({
		actorId: session.user.id,
		action: "employee_role.created",
		resource: "employee_role",
		resourceId: created.id,
		metadata: { organizationId, hierarchyLevel: created.hierarchyLevel },
	});

	return created;
}

export async function updateEmployeeRole(
	input: UpdateEmployeeRoleInput,
): Promise<EmployeeRoleRecord> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"employees.roles.manage",
	);

	const current = await findEmployeeRoleById(organizationId, input.id);
	if (!current) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee role not found.");
	}

	const nextParent =
		input.parentRoleId !== undefined
			? input.parentRoleId
			: current.parentRoleId;
	const nextLevel = input.hierarchyLevel ?? current.hierarchyLevel;

	await assertValidRoleHierarchy(
		organizationId,
		current.id,
		nextParent ?? null,
		nextLevel,
	);

	const updated = await updateEmployeeRoleById(organizationId, current.id, {
		name: input.name ?? current.name,
		code: input.code !== undefined ? input.code : current.code,
		parentRoleId: nextParent ?? null,
		hierarchyLevel: nextLevel,
		canApproveTimesheets:
			input.canApproveTimesheets ?? current.canApproveTimesheets,
		description:
			input.description !== undefined ? input.description : current.description,
	});

	if (!updated) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee role not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "employee_role.updated",
		resource: "employee_role",
		resourceId: updated.id,
		metadata: { organizationId, hierarchyLevel: updated.hierarchyLevel },
	});

	return updated;
}

export async function deleteEmployeeRole(
	id: string,
	targetOrganizationId?: string | null,
	options?: { permanent?: boolean },
): Promise<{ ok: true }> {
	const { session, organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"employees.roles.manage",
	);

	if (options?.permanent) {
		const canPermanent = await hasRolePermission(
			session.user.role,
			"trash.permanent_delete",
		);
		if (!canPermanent) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const deleted = await hardDeleteEmployeeRoleInDb(id, organizationId, false);
		if (!deleted) {
			throw new EmployeeDomainError("NOT_FOUND", "Employee role not found.");
		}
		await recordAuditLog({
			actorId: session.user.id,
			action: "employee_role.permanently_deleted",
			resource: "employee_role",
			resourceId: id,
			metadata: {
				organizationId,
				entityType: "employee_role",
				bulk: false,
				count: 1,
				recordCodes: [deleted.recordCode],
				deletedStorageCount: 0,
				fromTrash: false,
			},
		});
		return { ok: true };
	}

	const ok = await softDeleteEmployeeRoleById(
		organizationId,
		id,
		session.user.id,
	);
	if (!ok) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee role not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "employee_role.trashed",
		resource: "employee_role",
		resourceId: id,
		metadata: {
			organizationId,
			entityType: "employee_role",
			bulk: false,
			count: 1,
			retentionDays: 30,
		},
	});

	return { ok: true };
}

export async function listEmployees(
	targetOrganizationId?: string | null,
): Promise<EmployeeDomainRecord[]> {
	const { organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"employees.list.view",
	);
	return listActiveEmployeesByOrg(organizationId);
}

export async function getEmployeeById(
	id: string,
	targetOrganizationId?: string | null,
): Promise<EmployeeDomainRecord> {
	const { organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"employees.list.view",
	);
	const record = await findActiveEmployeeById(organizationId, id);
	if (!record) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee not found.");
	}
	return record;
}

export async function createEmployee(
	input: CreateEmployeeInput,
): Promise<EmployeeDomainRecord> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"employees.create",
	);

	const role = await findEmployeeRoleById(organizationId, input.employeeRoleId);
	if (!role) {
		throw new EmployeeDomainError(
			"INVALID_PARENT_ROLE",
			"Selected employee role does not belong to this organization.",
		);
	}

	const employeeId = crypto.randomUUID();
	await assertValidManagerLine(
		organizationId,
		employeeId,
		input.managerEmployeeId ?? null,
	);

	const employeeCode =
		input.employeeCode ?? (await generateNextEmployeeCode(organizationId));

	const created = await insertEncryptedEmployee({
		id: employeeId,
		organizationId,
		userId: input.userId ?? null,
		employeeCode,
		firstName: input.firstName,
		lastName: input.lastName,
		avatarStorageKey: null,
		dateOfBirth: input.dateOfBirth ?? null,
		gender: input.gender ?? null,
		nationalId: input.nationalId ?? null,
		workEmail: input.workEmail,
		personalEmail: input.personalEmail ?? null,
		primaryPhone: input.primaryPhone,
		secondaryPhone: input.secondaryPhone ?? null,
		addressStreet1: input.addressStreet1 ?? null,
		addressStreet2: input.addressStreet2 ?? null,
		addressCity: input.addressCity ?? null,
		addressState: input.addressState ?? null,
		addressPostalCode: input.addressPostalCode ?? null,
		addressCountry: input.addressCountry ?? null,
		emergencyContactName: input.emergencyContactName ?? null,
		emergencyContactRelationship: input.emergencyContactRelationship ?? null,
		emergencyContactPhone: input.emergencyContactPhone ?? null,
		employeeRoleId: input.employeeRoleId,
		managerEmployeeId: input.managerEmployeeId ?? null,
		department: input.department ?? null,
		jobTitle: input.jobTitle,
		employmentType: input.employmentType,
		workMode: input.workMode,
		employmentStatus: input.employmentStatus,
		hireDate: input.hireDate,
		endDate: input.endDate ?? null,
		workLocation: input.workLocation ?? null,
		weeklyHoursTarget: input.weeklyHoursTarget,
		createdBy: session.user.id,
	});

	await recordAuditLog({
		actorId: session.user.id,
		action: "employee.created",
		resource: "employee",
		resourceId: created.id,
		metadata: {
			organizationId,
			employeeCode: created.employeeCode,
			employmentStatus: created.employmentStatus,
		},
	});

	return created;
}

export async function updateEmployee(
	input: UpdateEmployeeInput,
): Promise<EmployeeDomainRecord> {
	const { session, organizationId } = await requireConcreteOrgScope(
		input.organizationId,
		"employees.edit",
	);

	const current = await findActiveEmployeeById(organizationId, input.id);
	if (!current) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee not found.");
	}

	const nextRoleId = input.employeeRoleId ?? current.employeeRoleId;
	if (nextRoleId !== current.employeeRoleId) {
		const role = await findEmployeeRoleById(organizationId, nextRoleId);
		if (!role) {
			throw new EmployeeDomainError(
				"INVALID_PARENT_ROLE",
				"Selected employee role does not belong to this organization.",
			);
		}
	}

	const nextManagerId =
		input.managerEmployeeId !== undefined
			? input.managerEmployeeId
			: current.managerEmployeeId;
	await assertValidManagerLine(
		organizationId,
		current.id,
		nextManagerId ?? null,
	);

	const merged: Omit<EmployeeDomainRecord, "createdAt" | "updatedAt"> = {
		...current,
		userId: input.userId !== undefined ? input.userId : current.userId,
		employeeCode: input.employeeCode ?? current.employeeCode,
		firstName: input.firstName ?? current.firstName,
		lastName: input.lastName ?? current.lastName,
		dateOfBirth:
			input.dateOfBirth !== undefined ? input.dateOfBirth : current.dateOfBirth,
		gender: input.gender !== undefined ? input.gender : current.gender,
		nationalId:
			input.nationalId !== undefined ? input.nationalId : current.nationalId,
		workEmail: input.workEmail ?? current.workEmail,
		personalEmail:
			input.personalEmail !== undefined
				? input.personalEmail
				: current.personalEmail,
		primaryPhone: input.primaryPhone ?? current.primaryPhone,
		secondaryPhone:
			input.secondaryPhone !== undefined
				? input.secondaryPhone
				: current.secondaryPhone,
		addressStreet1:
			input.addressStreet1 !== undefined
				? input.addressStreet1
				: current.addressStreet1,
		addressStreet2:
			input.addressStreet2 !== undefined
				? input.addressStreet2
				: current.addressStreet2,
		addressCity:
			input.addressCity !== undefined ? input.addressCity : current.addressCity,
		addressState:
			input.addressState !== undefined
				? input.addressState
				: current.addressState,
		addressPostalCode:
			input.addressPostalCode !== undefined
				? input.addressPostalCode
				: current.addressPostalCode,
		addressCountry:
			input.addressCountry !== undefined
				? input.addressCountry
				: current.addressCountry,
		emergencyContactName:
			input.emergencyContactName !== undefined
				? input.emergencyContactName
				: current.emergencyContactName,
		emergencyContactRelationship:
			input.emergencyContactRelationship !== undefined
				? input.emergencyContactRelationship
				: current.emergencyContactRelationship,
		emergencyContactPhone:
			input.emergencyContactPhone !== undefined
				? input.emergencyContactPhone
				: current.emergencyContactPhone,
		employeeRoleId: nextRoleId,
		managerEmployeeId: nextManagerId ?? null,
		department:
			input.department !== undefined ? input.department : current.department,
		jobTitle: input.jobTitle ?? current.jobTitle,
		employmentType: input.employmentType ?? current.employmentType,
		workMode: input.workMode ?? current.workMode,
		employmentStatus: input.employmentStatus ?? current.employmentStatus,
		hireDate: input.hireDate ?? current.hireDate,
		endDate: input.endDate !== undefined ? input.endDate : current.endDate,
		workLocation:
			input.workLocation !== undefined
				? input.workLocation
				: current.workLocation,
		weeklyHoursTarget: input.weeklyHoursTarget ?? current.weeklyHoursTarget,
	};

	const updated = await updateEncryptedEmployee(
		organizationId,
		current.id,
		merged,
		session.user.id,
	);
	if (!updated) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "employee.updated",
		resource: "employee",
		resourceId: updated.id,
		metadata: {
			organizationId,
			employeeCode: updated.employeeCode,
		},
	});

	return updated;
}

export async function deleteEmployee(
	id: string,
	targetOrganizationId?: string | null,
	options?: { permanent?: boolean },
): Promise<{ ok: true }> {
	const { session, organizationId } = await requireConcreteOrgScope(
		targetOrganizationId,
		"employees.delete",
	);

	if (options?.permanent) {
		const canPermanent = await hasRolePermission(
			session.user.role,
			"trash.permanent_delete",
		);
		if (!canPermanent) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const deleted = await hardDeleteEmployeeInDb(id, organizationId, false);
		if (!deleted) {
			throw new EmployeeDomainError("NOT_FOUND", "Employee not found.");
		}
		const deletedStorageCount = await deleteStorageKeysBestEffort(
			deleted.storageKeys,
		);
		await recordAuditLog({
			actorId: session.user.id,
			action: "employee.permanently_deleted",
			resource: "employee",
			resourceId: id,
			metadata: {
				organizationId,
				entityType: "employee",
				bulk: false,
				count: 1,
				recordCodes: [deleted.recordCode],
				deletedStorageCount,
				fromTrash: false,
			},
		});
		return { ok: true };
	}

	const ok = await softDeleteEmployeeById(organizationId, id, session.user.id);
	if (!ok) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee not found.");
	}

	await recordAuditLog({
		actorId: session.user.id,
		action: "employee.trashed",
		resource: "employee",
		resourceId: id,
		metadata: {
			organizationId,
			entityType: "employee",
			bulk: false,
			count: 1,
			retentionDays: 30,
		},
	});

	return { ok: true };
}

export interface EmployeeTableItem extends EmployeeTableRow {
	avatarUrl: string | null;
}

export interface ListEmployeesPaginatedResult {
	items: EmployeeTableItem[];
	totalCount: number;
	page: number;
	pageSize: 10 | 20 | 50 | 100;
	totalPages: number;
}

async function signStorageKeySafe(key: string | null): Promise<string | null> {
	if (!key) return null;
	try {
		return await getStorageProvider().getPresignedUrl(key, 3600);
	} catch {
		return null;
	}
}

export async function listEmployeesPaginated(
	input: ListEmployeesQueryInput,
): Promise<ListEmployeesPaginatedResult> {
	const scope = await requireOrgScope(null, "employees.list.view");
	const result = await queryEmployeesPage({
		isSuperAdmin: scope.isSuperAdmin,
		scopedOrganizationId: scope.organizationId,
		page: input.page,
		pageSize: input.pageSize,
		sortBy: input.sortBy,
		sortDir: input.sortDir,
		search: input.search,
		organizationIds: scope.isSuperAdmin ? input.organizationIds : [],
		employeeRoleIds: input.employeeRoleIds,
		departments: input.departments,
		employmentStatuses: input.employmentStatuses,
		employmentTypes: input.employmentTypes,
		workModes: input.workModes,
		systemRoles: input.systemRoles,
	});

	const items: EmployeeTableItem[] = await Promise.all(
		result.items.map(async (item) => ({
			...item,
			avatarUrl: await signStorageKeySafe(item.avatarStorageKey),
		})),
	);

	return {
		...result,
		items,
	};
}

export async function getEmployeeFilterOptions(): Promise<EmployeeFilterOptions> {
	const scope = await requireOrgScope(null, "employees.list.view");
	return getEmployeeFilterOptionsFromDb({
		isSuperAdmin: scope.isSuperAdmin,
		scopedOrganizationId: scope.organizationId,
	});
}

export interface SignedEmployeeAttachment extends EmployeeAttachmentRecord {
	downloadUrl: string | null;
}

export interface EmployeeDetailsWithUrls extends EmployeeDetailsRecord {
	avatarUrl: string | null;
	attachments: SignedEmployeeAttachment[];
}

export async function getEmployeeDetails(
	id: string,
	targetOrganizationId?: string | null,
): Promise<EmployeeDetailsWithUrls> {
	const scope = await requireOrgScope(
		targetOrganizationId,
		"employees.list.view",
	);
	const record = await findActiveEmployeeDetailsById({
		isSuperAdmin: scope.isSuperAdmin,
		scopedOrganizationId: scope.organizationId,
		id,
	});
	if (!record) {
		throw new EmployeeDomainError("NOT_FOUND", "Employee not found.");
	}

	const [avatarUrl, attachments] = await Promise.all([
		signStorageKeySafe(record.avatarStorageKey),
		Promise.all(
			record.attachments.map(async (att) => ({
				...att,
				downloadUrl: await signStorageKeySafe(att.storageKey),
			})),
		),
	]);

	return {
		...record,
		avatarUrl,
		attachments,
	};
}

export async function deleteEmployeesBulk(
	ids: string[],
	targetOrganizationId?: string | null,
	options?: { permanent?: boolean },
): Promise<{ deletedCount: number }> {
	const scope = await requireOrgScope(targetOrganizationId, "employees.delete");

	if (options?.permanent) {
		const canPermanent = await hasRolePermission(
			scope.session.user.role,
			"trash.permanent_delete",
		);
		if (!canPermanent) {
			throw new AuthError("FORBIDDEN_PERMISSION", 403);
		}
		const storageKeys: string[] = [];
		const recordCodes: string[] = [];
		let deletedCount = 0;
		for (const id of ids) {
			const deleted = await hardDeleteEmployeeInDb(
				id,
				scope.organizationId,
				false,
			);
			if (deleted) {
				deletedCount++;
				recordCodes.push(deleted.recordCode);
				storageKeys.push(...deleted.storageKeys);
			}
		}
		const deletedStorageCount = await deleteStorageKeysBestEffort(storageKeys);
		if (deletedCount > 0) {
			await recordAuditLog({
				actorId: scope.session.user.id,
				action: "employee.permanently_deleted",
				resource: "employee",
				resourceId: deletedCount === 1 ? ids[0] : "bulk",
				metadata: {
					organizationId: scope.organizationId,
					entityType: "employee",
					bulk: deletedCount > 1,
					count: deletedCount,
					recordCodes,
					deletedStorageCount,
					fromTrash: false,
				},
			});
		}
		return { deletedCount };
	}

	const deleted = await softDeleteEmployeesByIds({
		isSuperAdmin: scope.isSuperAdmin,
		scopedOrganizationId: scope.organizationId,
		ids,
		deletedBy: scope.session.user.id,
	});

	await Promise.all(
		deleted.map((row) =>
			recordAuditLog({
				actorId: scope.session.user.id,
				action: "employee.trashed",
				resource: "employee",
				resourceId: row.id,
				metadata: {
					organizationId: row.organizationId,
					employeeCode: row.employeeCode,
					retentionDays: 30,
				},
			}),
		),
	);

	return { deletedCount: deleted.length };
}

export async function getEmployeesForExport(
	input: ExportEmployeesInput,
): Promise<{
	items: EmployeeExportRecord[];
	exportedBy: string;
}> {
	const scope = await requireOrgScope(input.organizationId, "employees.export");
	const items = await findActiveEmployeesForExport({
		isSuperAdmin: scope.isSuperAdmin,
		scopedOrganizationId: scope.organizationId,
		ids: input.ids,
	});

	if (items.length === 0) {
		throw new EmployeeDomainError("NOT_FOUND", "No matching employees found.");
	}

	await recordAuditLog({
		actorId: scope.session.user.id,
		actorEmail: scope.session.user.email,
		actorRole: scope.session.user.role,
		action: "employee.exported",
		resource: "employee",
		resourceId: items.length === 1 ? items[0].id : "bulk",
		metadata: {
			organizationId: scope.organizationId ?? items[0].organizationId,
			format: input.format,
			source: input.source,
			count: items.length,
			employeeCodes: items.map((e) => e.employeeCode),
		},
	});

	return {
		items,
		exportedBy: scope.session.user.name || scope.session.user.email,
	};
}
