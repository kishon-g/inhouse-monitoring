import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "#/db/index";
import {
	type EmployeeAttachmentKind,
	type EmployeeGender,
	type EmploymentStatus,
	type EmploymentType,
	employee,
	employeeAttachment,
	employeeRole,
	organization,
	user,
	type WorkMode,
} from "#/db/schema";
import type { EmployeeSortColumn } from "#/features/employees/schemas";
import {
	assertEncryptedPayload,
	computeEmployeeBlindIndex,
	decryptEmployeeField,
	decryptOptionalEmployeeField,
	type EncryptedString,
	encryptEmployeeField,
	encryptOptionalEmployeeField,
	normalizeNationalIdForBlindIndex,
	normalizePhoneForBlindIndex,
} from "#/server/crypto/employee-cipher";

export interface EmployeeDomainRecord {
	id: string;
	organizationId: string;
	userId: string | null;
	employeeCode: string;
	firstName: string;
	lastName: string;
	avatarStorageKey: string | null;
	dateOfBirth: string | null;
	gender: EmployeeGender | null;
	nationalId: string | null;
	workEmail: string;
	personalEmail: string | null;
	primaryPhone: string;
	secondaryPhone: string | null;
	addressStreet1: string | null;
	addressStreet2: string | null;
	addressCity: string | null;
	addressState: string | null;
	addressPostalCode: string | null;
	addressCountry: string | null;
	emergencyContactName: string | null;
	emergencyContactRelationship: string | null;
	emergencyContactPhone: string | null;
	employeeRoleId: string;
	managerEmployeeId: string | null;
	department: string | null;
	jobTitle: string;
	employmentType: EmploymentType;
	workMode: WorkMode;
	employmentStatus: EmploymentStatus;
	hireDate: string;
	endDate: string | null;
	workLocation: string | null;
	weeklyHoursTarget: number;
	createdAt: Date;
	updatedAt: Date;
}

type RawEmployeeRow = typeof employee.$inferSelect;

interface EncryptedTier1Fields {
	dateOfBirth: EncryptedString | null;
	nationalId: EncryptedString | null;
	personalEmail: EncryptedString | null;
	primaryPhone: EncryptedString;
	secondaryPhone: EncryptedString | null;
	addressStreet1: EncryptedString | null;
	addressStreet2: EncryptedString | null;
	addressCity: EncryptedString | null;
	addressState: EncryptedString | null;
	addressPostalCode: EncryptedString | null;
	addressCountry: EncryptedString | null;
	emergencyContactName: EncryptedString | null;
	emergencyContactRelationship: EncryptedString | null;
	emergencyContactPhone: EncryptedString | null;
}

export function encryptEmployeeTier1Fields(
	organizationId: string,
	recordId: string,
	input: {
		dateOfBirth: string | null;
		nationalId: string | null;
		personalEmail: string | null;
		primaryPhone: string;
		secondaryPhone: string | null;
		addressStreet1: string | null;
		addressStreet2: string | null;
		addressCity: string | null;
		addressState: string | null;
		addressPostalCode: string | null;
		addressCountry: string | null;
		emergencyContactName: string | null;
		emergencyContactRelationship: string | null;
		emergencyContactPhone: string | null;
	},
): EncryptedTier1Fields & {
	nationalIdHash: string | null;
	primaryPhoneHash: string;
} {
	const ctx = (column: string) => ({
		organizationId,
		table: "employee" as const,
		column,
		recordId,
	});

	const encrypted: EncryptedTier1Fields = {
		dateOfBirth: encryptOptionalEmployeeField(
			input.dateOfBirth,
			ctx("date_of_birth"),
		),
		nationalId: encryptOptionalEmployeeField(
			input.nationalId,
			ctx("national_id"),
		),
		personalEmail: encryptOptionalEmployeeField(
			input.personalEmail,
			ctx("personal_email"),
		),
		primaryPhone: encryptEmployeeField(
			input.primaryPhone.trim(),
			ctx("primary_phone"),
		),
		secondaryPhone: encryptOptionalEmployeeField(
			input.secondaryPhone,
			ctx("secondary_phone"),
		),
		addressStreet1: encryptOptionalEmployeeField(
			input.addressStreet1,
			ctx("address_street_1"),
		),
		addressStreet2: encryptOptionalEmployeeField(
			input.addressStreet2,
			ctx("address_street_2"),
		),
		addressCity: encryptOptionalEmployeeField(
			input.addressCity,
			ctx("address_city"),
		),
		addressState: encryptOptionalEmployeeField(
			input.addressState,
			ctx("address_state"),
		),
		addressPostalCode: encryptOptionalEmployeeField(
			input.addressPostalCode,
			ctx("address_postal_code"),
		),
		addressCountry: encryptOptionalEmployeeField(
			input.addressCountry,
			ctx("address_country"),
		),
		emergencyContactName: encryptOptionalEmployeeField(
			input.emergencyContactName,
			ctx("emergency_contact_name"),
		),
		emergencyContactRelationship: encryptOptionalEmployeeField(
			input.emergencyContactRelationship,
			ctx("emergency_contact_relationship"),
		),
		emergencyContactPhone: encryptOptionalEmployeeField(
			input.emergencyContactPhone,
			ctx("emergency_contact_phone"),
		),
	};

	// Runtime fail-closed guard (ADR-010 §5.3)
	assertEncryptedPayload({ ...encrypted });

	const nationalIdHash = input.nationalId?.trim()
		? computeEmployeeBlindIndex(
				organizationId,
				"employee:national_id",
				normalizeNationalIdForBlindIndex(input.nationalId),
			)
		: null;

	const primaryPhoneHash = computeEmployeeBlindIndex(
		organizationId,
		"employee:primary_phone",
		normalizePhoneForBlindIndex(input.primaryPhone),
	);

	return {
		...encrypted,
		nationalIdHash,
		primaryPhoneHash,
	};
}

export function decryptEmployeeRow(row: RawEmployeeRow): EmployeeDomainRecord {
	const ctx = (column: string) => ({
		organizationId: row.organizationId,
		table: "employee" as const,
		column,
		recordId: row.id,
	});

	return {
		id: row.id,
		organizationId: row.organizationId,
		userId: row.userId,
		employeeCode: row.employeeCode,
		firstName: row.firstName,
		lastName: row.lastName,
		avatarStorageKey: row.avatarStorageKey,
		dateOfBirth: decryptOptionalEmployeeField(
			row.dateOfBirth,
			ctx("date_of_birth"),
		),
		gender: row.gender,
		nationalId: decryptOptionalEmployeeField(
			row.nationalId,
			ctx("national_id"),
		),
		workEmail: row.workEmail,
		personalEmail: decryptOptionalEmployeeField(
			row.personalEmail,
			ctx("personal_email"),
		),
		primaryPhone: decryptEmployeeField(row.primaryPhone, ctx("primary_phone")),
		secondaryPhone: decryptOptionalEmployeeField(
			row.secondaryPhone,
			ctx("secondary_phone"),
		),
		addressStreet1: decryptOptionalEmployeeField(
			row.addressStreet1,
			ctx("address_street_1"),
		),
		addressStreet2: decryptOptionalEmployeeField(
			row.addressStreet2,
			ctx("address_street_2"),
		),
		addressCity: decryptOptionalEmployeeField(
			row.addressCity,
			ctx("address_city"),
		),
		addressState: decryptOptionalEmployeeField(
			row.addressState,
			ctx("address_state"),
		),
		addressPostalCode: decryptOptionalEmployeeField(
			row.addressPostalCode,
			ctx("address_postal_code"),
		),
		addressCountry: decryptOptionalEmployeeField(
			row.addressCountry,
			ctx("address_country"),
		),
		emergencyContactName: decryptOptionalEmployeeField(
			row.emergencyContactName,
			ctx("emergency_contact_name"),
		),
		emergencyContactRelationship: decryptOptionalEmployeeField(
			row.emergencyContactRelationship,
			ctx("emergency_contact_relationship"),
		),
		emergencyContactPhone: decryptOptionalEmployeeField(
			row.emergencyContactPhone,
			ctx("emergency_contact_phone"),
		),
		employeeRoleId: row.employeeRoleId,
		managerEmployeeId: row.managerEmployeeId,
		department: row.department,
		jobTitle: row.jobTitle,
		employmentType: row.employmentType,
		workMode: row.workMode,
		employmentStatus: row.employmentStatus,
		hireDate: row.hireDate,
		endDate: row.endDate,
		workLocation: row.workLocation,
		weeklyHoursTarget: row.weeklyHoursTarget,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}

export async function generateNextEmployeeCode(
	organizationId: string,
): Promise<string> {
	const [result] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(employee)
		.where(eq(employee.organizationId, organizationId));

	const nextNum = (result?.count ?? 0) + 1;
	return `EMP-${String(nextNum).padStart(4, "0")}`;
}

export async function listActiveEmployeesByOrg(
	organizationId: string,
): Promise<EmployeeDomainRecord[]> {
	const rows = await db
		.select()
		.from(employee)
		.where(
			and(
				eq(employee.organizationId, organizationId),
				isNull(employee.deletedAt),
			),
		)
		.orderBy(asc(employee.employeeCode));

	return rows.map(decryptEmployeeRow);
}

export async function findActiveEmployeeById(
	organizationId: string,
	id: string,
): Promise<EmployeeDomainRecord | null> {
	const [row] = await db
		.select()
		.from(employee)
		.where(
			and(
				eq(employee.organizationId, organizationId),
				eq(employee.id, id),
				isNull(employee.deletedAt),
			),
		)
		.limit(1);

	return row ? decryptEmployeeRow(row) : null;
}

export async function findActiveEmployeeByUserId(
	organizationId: string,
	userId: string,
): Promise<EmployeeDomainRecord | null> {
	const [row] = await db
		.select()
		.from(employee)
		.where(
			and(
				eq(employee.organizationId, organizationId),
				eq(employee.userId, userId),
				isNull(employee.deletedAt),
			),
		)
		.limit(1);

	return row ? decryptEmployeeRow(row) : null;
}

export async function insertEncryptedEmployee(
	input: Omit<EmployeeDomainRecord, "createdAt" | "updatedAt"> & {
		createdBy: string;
	},
): Promise<EmployeeDomainRecord> {
	const encrypted = encryptEmployeeTier1Fields(input.organizationId, input.id, {
		dateOfBirth: input.dateOfBirth,
		nationalId: input.nationalId,
		personalEmail: input.personalEmail,
		primaryPhone: input.primaryPhone,
		secondaryPhone: input.secondaryPhone,
		addressStreet1: input.addressStreet1,
		addressStreet2: input.addressStreet2,
		addressCity: input.addressCity,
		addressState: input.addressState,
		addressPostalCode: input.addressPostalCode,
		addressCountry: input.addressCountry,
		emergencyContactName: input.emergencyContactName,
		emergencyContactRelationship: input.emergencyContactRelationship,
		emergencyContactPhone: input.emergencyContactPhone,
	});

	const [inserted] = await db
		.insert(employee)
		.values({
			id: input.id,
			organizationId: input.organizationId,
			userId: input.userId,
			employeeCode: input.employeeCode,
			firstName: input.firstName,
			lastName: input.lastName,
			avatarStorageKey: input.avatarStorageKey,
			dateOfBirth: encrypted.dateOfBirth,
			gender: input.gender,
			nationalId: encrypted.nationalId,
			nationalIdHash: encrypted.nationalIdHash,
			workEmail: input.workEmail,
			personalEmail: encrypted.personalEmail,
			primaryPhone: encrypted.primaryPhone,
			primaryPhoneHash: encrypted.primaryPhoneHash,
			secondaryPhone: encrypted.secondaryPhone,
			addressStreet1: encrypted.addressStreet1,
			addressStreet2: encrypted.addressStreet2,
			addressCity: encrypted.addressCity,
			addressState: encrypted.addressState,
			addressPostalCode: encrypted.addressPostalCode,
			addressCountry: encrypted.addressCountry,
			emergencyContactName: encrypted.emergencyContactName,
			emergencyContactRelationship: encrypted.emergencyContactRelationship,
			emergencyContactPhone: encrypted.emergencyContactPhone,
			employeeRoleId: input.employeeRoleId,
			managerEmployeeId: input.managerEmployeeId,
			department: input.department,
			jobTitle: input.jobTitle,
			employmentType: input.employmentType,
			workMode: input.workMode,
			employmentStatus: input.employmentStatus,
			hireDate: input.hireDate,
			endDate: input.endDate,
			workLocation: input.workLocation,
			weeklyHoursTarget: input.weeklyHoursTarget,
			createdBy: input.createdBy,
			updatedBy: input.createdBy,
		})
		.returning();

	return decryptEmployeeRow(inserted);
}

export async function updateEncryptedEmployee(
	organizationId: string,
	id: string,
	merged: Omit<EmployeeDomainRecord, "createdAt" | "updatedAt">,
	updatedBy: string,
): Promise<EmployeeDomainRecord | null> {
	const encrypted = encryptEmployeeTier1Fields(organizationId, id, {
		dateOfBirth: merged.dateOfBirth,
		nationalId: merged.nationalId,
		personalEmail: merged.personalEmail,
		primaryPhone: merged.primaryPhone,
		secondaryPhone: merged.secondaryPhone,
		addressStreet1: merged.addressStreet1,
		addressStreet2: merged.addressStreet2,
		addressCity: merged.addressCity,
		addressState: merged.addressState,
		addressPostalCode: merged.addressPostalCode,
		addressCountry: merged.addressCountry,
		emergencyContactName: merged.emergencyContactName,
		emergencyContactRelationship: merged.emergencyContactRelationship,
		emergencyContactPhone: merged.emergencyContactPhone,
	});

	const [updated] = await db
		.update(employee)
		.set({
			userId: merged.userId,
			employeeCode: merged.employeeCode,
			firstName: merged.firstName,
			lastName: merged.lastName,
			avatarStorageKey: merged.avatarStorageKey,
			dateOfBirth: encrypted.dateOfBirth,
			gender: merged.gender,
			nationalId: encrypted.nationalId,
			nationalIdHash: encrypted.nationalIdHash,
			workEmail: merged.workEmail,
			personalEmail: encrypted.personalEmail,
			primaryPhone: encrypted.primaryPhone,
			primaryPhoneHash: encrypted.primaryPhoneHash,
			secondaryPhone: encrypted.secondaryPhone,
			addressStreet1: encrypted.addressStreet1,
			addressStreet2: encrypted.addressStreet2,
			addressCity: encrypted.addressCity,
			addressState: encrypted.addressState,
			addressPostalCode: encrypted.addressPostalCode,
			addressCountry: encrypted.addressCountry,
			emergencyContactName: encrypted.emergencyContactName,
			emergencyContactRelationship: encrypted.emergencyContactRelationship,
			emergencyContactPhone: encrypted.emergencyContactPhone,
			employeeRoleId: merged.employeeRoleId,
			managerEmployeeId: merged.managerEmployeeId,
			department: merged.department,
			jobTitle: merged.jobTitle,
			employmentType: merged.employmentType,
			workMode: merged.workMode,
			employmentStatus: merged.employmentStatus,
			hireDate: merged.hireDate,
			endDate: merged.endDate,
			workLocation: merged.workLocation,
			weeklyHoursTarget: merged.weeklyHoursTarget,
			updatedBy,
		})
		.where(
			and(
				eq(employee.organizationId, organizationId),
				eq(employee.id, id),
				isNull(employee.deletedAt),
			),
		)
		.returning();

	return updated ? decryptEmployeeRow(updated) : null;
}

export async function softDeleteEmployeeById(
	organizationId: string,
	id: string,
	deletedBy: string,
): Promise<boolean> {
	const [deleted] = await db
		.update(employee)
		.set({ deletedAt: new Date(), deletedBy })
		.where(
			and(
				eq(employee.organizationId, organizationId),
				eq(employee.id, id),
				isNull(employee.deletedAt),
			),
		)
		.returning({ id: employee.id });

	return Boolean(deleted);
}

export interface EmployeeTableRow extends EmployeeDomainRecord {
	organizationName: string;
	employeeRoleName: string;
	managerFullName: string | null;
	systemRole: "ADMIN" | "USER" | null;
	attachmentCount: number;
}

export interface EmployeeAttachmentRecord {
	id: string;
	kind: EmployeeAttachmentKind;
	storageKey: string;
	fileName: string;
	mimeType: string;
	sizeBytes: number;
	createdAt: Date;
}

export interface EmployeeDetailsRecord extends EmployeeTableRow {
	attachments: EmployeeAttachmentRecord[];
}

export interface QueryEmployeesPageParams {
	isSuperAdmin: boolean;
	scopedOrganizationId: string | null;
	page: number;
	pageSize: 10 | 20 | 50 | 100;
	sortBy: EmployeeSortColumn;
	sortDir: "asc" | "desc";
	search: string;
	organizationIds: string[];
	employeeRoleIds: string[];
	departments: string[];
	employmentStatuses: EmploymentStatus[];
	employmentTypes: EmploymentType[];
	workModes: WorkMode[];
	systemRoles: Array<"ADMIN" | "USER">;
}

export interface QueryEmployeesPageResult {
	items: EmployeeTableRow[];
	totalCount: number;
	page: number;
	pageSize: 10 | 20 | 50 | 100;
	totalPages: number;
}

function compareValues(
	a: string | number | Date | null | undefined,
	b: string | number | Date | null | undefined,
): number {
	if (a == null && b == null) return 0;
	if (a == null) return 1;
	if (b == null) return -1;
	if (a instanceof Date && b instanceof Date) {
		return a.getTime() - b.getTime();
	}
	if (typeof a === "number" && typeof b === "number") {
		return a - b;
	}
	return String(a).localeCompare(String(b), undefined, {
		numeric: true,
		sensitivity: "base",
	});
}

function getSortValue(
	row: EmployeeTableRow,
	sortBy: EmployeeSortColumn,
): string | number | Date | null {
	switch (sortBy) {
		case "employeeCode":
			return row.employeeCode;
		case "employee":
			return `${row.firstName} ${row.lastName}`.trim();
		case "organizationName":
			return row.organizationName;
		case "workEmail":
			return row.workEmail;
		case "primaryPhone":
			return row.primaryPhone;
		case "employeeRoleName":
			return row.employeeRoleName;
		case "systemRole":
			return row.systemRole;
		case "department":
			return row.department;
		case "jobTitle":
			return row.jobTitle;
		case "managerFullName":
			return row.managerFullName;
		case "employmentType":
			return row.employmentType;
		case "workMode":
			return row.workMode;
		case "employmentStatus":
			return row.employmentStatus;
		case "hireDate":
			return row.hireDate;
		case "workLocation":
			return row.workLocation;
		case "weeklyHoursTarget":
			return row.weeklyHoursTarget;
		case "attachmentCount":
			return row.attachmentCount;
		case "createdAt":
			return row.createdAt;
		case "updatedAt":
			return row.updatedAt;
	}
}

export async function queryEmployeesPage(
	params: QueryEmployeesPageParams,
): Promise<QueryEmployeesPageResult> {
	const managerEmp = alias(employee, "manager_emp");
	const conditions = [isNull(employee.deletedAt)];

	if (!params.isSuperAdmin) {
		if (!params.scopedOrganizationId) {
			return {
				items: [],
				totalCount: 0,
				page: 1,
				pageSize: params.pageSize,
				totalPages: 1,
			};
		}
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	} else if (params.organizationIds.length > 0) {
		conditions.push(inArray(employee.organizationId, params.organizationIds));
	}

	if (params.employeeRoleIds.length > 0) {
		conditions.push(inArray(employee.employeeRoleId, params.employeeRoleIds));
	}
	if (params.departments.length > 0) {
		conditions.push(inArray(employee.department, params.departments));
	}
	if (params.employmentStatuses.length > 0) {
		conditions.push(
			inArray(employee.employmentStatus, params.employmentStatuses),
		);
	}
	if (params.employmentTypes.length > 0) {
		conditions.push(inArray(employee.employmentType, params.employmentTypes));
	}
	if (params.workModes.length > 0) {
		conditions.push(inArray(employee.workMode, params.workModes));
	}
	if (params.systemRoles.length > 0) {
		conditions.push(inArray(user.role, params.systemRoles));
	}

	const attachmentCounts = db
		.select({
			employeeId: employeeAttachment.employeeId,
			count: sql<number>`count(*)::int`.as("attachment_count"),
		})
		.from(employeeAttachment)
		.groupBy(employeeAttachment.employeeId)
		.as("att_counts");

	const rows = await db
		.select({
			emp: employee,
			organizationName: organization.name,
			employeeRoleName: employeeRole.name,
			managerFirstName: managerEmp.firstName,
			managerLastName: managerEmp.lastName,
			systemRole: user.role,
			attachmentCount: sql<number>`coalesce(${attachmentCounts.count}, 0)::int`,
		})
		.from(employee)
		.innerJoin(organization, eq(employee.organizationId, organization.id))
		.innerJoin(employeeRole, eq(employee.employeeRoleId, employeeRole.id))
		.leftJoin(user, eq(employee.userId, user.id))
		.leftJoin(managerEmp, eq(employee.managerEmployeeId, managerEmp.id))
		.leftJoin(attachmentCounts, eq(employee.id, attachmentCounts.employeeId))
		.where(and(...conditions));

	const decrypted: EmployeeTableRow[] = rows.map((r) => {
		const base = decryptEmployeeRow(r.emp);
		const managerFullName =
			r.managerFirstName && r.managerLastName
				? `${r.managerFirstName} ${r.managerLastName}`.trim()
				: null;
		const sysRole =
			r.systemRole === "ADMIN" || r.systemRole === "USER" ? r.systemRole : null;
		return {
			...base,
			organizationName: r.organizationName,
			employeeRoleName: r.employeeRoleName,
			managerFullName,
			systemRole: sysRole,
			attachmentCount: Number(r.attachmentCount ?? 0),
		};
	});

	const needle = params.search.trim().toLowerCase();
	const filtered = needle
		? decrypted.filter((row) => {
				const haystack: Array<string | null | undefined> = [
					row.employeeCode,
					`${row.firstName} ${row.lastName}`,
					row.workEmail,
					row.primaryPhone,
					row.secondaryPhone,
					row.jobTitle,
					row.department,
					row.employeeRoleName,
					row.workLocation,
				];
				if (params.isSuperAdmin) {
					haystack.push(row.organizationName);
				}
				return haystack.some((val) => val?.toLowerCase().includes(needle));
			})
		: decrypted;

	const dirMultiplier = params.sortDir === "desc" ? -1 : 1;
	filtered.sort((a, b) => {
		const primary = compareValues(
			getSortValue(a, params.sortBy),
			getSortValue(b, params.sortBy),
		);
		if (primary !== 0) {
			return primary * dirMultiplier;
		}
		return compareValues(a.employeeCode, b.employeeCode);
	});

	const totalCount = filtered.length;
	const totalPages = Math.max(1, Math.ceil(totalCount / params.pageSize));
	const safePage = Math.min(Math.max(1, params.page), totalPages);
	const start = (safePage - 1) * params.pageSize;
	const items = filtered.slice(start, start + params.pageSize);

	return {
		items,
		totalCount,
		page: safePage,
		pageSize: params.pageSize,
		totalPages,
	};
}

export interface EmployeeFilterOptions {
	organizations: Array<{ id: string; name: string }>;
	employeeRoles: Array<{ id: string; name: string }>;
	departments: string[];
}

export async function getEmployeeFilterOptionsFromDb(params: {
	isSuperAdmin: boolean;
	scopedOrganizationId: string | null;
}): Promise<EmployeeFilterOptions> {
	const orgFilter =
		!params.isSuperAdmin && params.scopedOrganizationId
			? eq(employee.organizationId, params.scopedOrganizationId)
			: undefined;

	const [orgs, roles, deptRows] = await Promise.all([
		params.isSuperAdmin
			? db
					.select({ id: organization.id, name: organization.name })
					.from(organization)
					.where(isNull(organization.deletedAt))
					.orderBy(asc(organization.name))
			: Promise.resolve([]),
		db
			.select({ id: employeeRole.id, name: employeeRole.name })
			.from(employeeRole)
			.where(
				and(
					isNull(employeeRole.deletedAt),
					!params.isSuperAdmin && params.scopedOrganizationId
						? eq(employeeRole.organizationId, params.scopedOrganizationId)
						: undefined,
				),
			)
			.orderBy(asc(employeeRole.name)),
		db
			.selectDistinct({ department: employee.department })
			.from(employee)
			.where(and(isNull(employee.deletedAt), orgFilter)),
	]);

	const departments = deptRows
		.map((r) => r.department?.trim())
		.filter((d): d is string => Boolean(d && d.length > 0))
		.sort((a, b) => a.localeCompare(b));

	return {
		organizations: orgs,
		employeeRoles: roles,
		departments: Array.from(new Set(departments)),
	};
}

export async function findActiveEmployeeDetailsById(params: {
	isSuperAdmin: boolean;
	scopedOrganizationId: string | null;
	id: string;
}): Promise<EmployeeDetailsRecord | null> {
	const managerEmp = alias(employee, "manager_emp");
	const conditions = [isNull(employee.deletedAt), eq(employee.id, params.id)];
	if (!params.isSuperAdmin) {
		if (!params.scopedOrganizationId) return null;
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	} else if (params.scopedOrganizationId) {
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	}

	const [row] = await db
		.select({
			emp: employee,
			organizationName: organization.name,
			employeeRoleName: employeeRole.name,
			managerFirstName: managerEmp.firstName,
			managerLastName: managerEmp.lastName,
			systemRole: user.role,
		})
		.from(employee)
		.innerJoin(organization, eq(employee.organizationId, organization.id))
		.innerJoin(employeeRole, eq(employee.employeeRoleId, employeeRole.id))
		.leftJoin(user, eq(employee.userId, user.id))
		.leftJoin(managerEmp, eq(employee.managerEmployeeId, managerEmp.id))
		.where(and(...conditions))
		.limit(1);

	if (!row) return null;

	const attachmentRows = await db
		.select()
		.from(employeeAttachment)
		.where(
			and(
				eq(employeeAttachment.organizationId, row.emp.organizationId),
				eq(employeeAttachment.employeeId, row.emp.id),
			),
		)
		.orderBy(asc(employeeAttachment.createdAt));

	const attachments: EmployeeAttachmentRecord[] = attachmentRows.map((att) => ({
		id: att.id,
		kind: att.kind,
		storageKey: att.storageKey,
		fileName: decryptEmployeeField(att.fileName, {
			organizationId: att.organizationId,
			table: "employee_attachment",
			column: "file_name",
			recordId: att.id,
		}),
		mimeType: att.mimeType,
		sizeBytes: att.sizeBytes,
		createdAt: att.createdAt,
	}));

	const base = decryptEmployeeRow(row.emp);
	const managerFullName =
		row.managerFirstName && row.managerLastName
			? `${row.managerFirstName} ${row.managerLastName}`.trim()
			: null;
	const sysRole =
		row.systemRole === "ADMIN" || row.systemRole === "USER"
			? row.systemRole
			: null;

	return {
		...base,
		organizationName: row.organizationName,
		employeeRoleName: row.employeeRoleName,
		managerFullName,
		systemRole: sysRole,
		attachmentCount: attachments.length,
		attachments,
	};
}

export async function softDeleteEmployeesByIds(params: {
	isSuperAdmin: boolean;
	scopedOrganizationId: string | null;
	ids: string[];
	deletedBy: string;
}): Promise<
	Array<{ id: string; organizationId: string; employeeCode: string }>
> {
	if (params.ids.length === 0) return [];
	const conditions = [
		isNull(employee.deletedAt),
		inArray(employee.id, params.ids),
	];
	if (!params.isSuperAdmin) {
		if (!params.scopedOrganizationId) return [];
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	} else if (params.scopedOrganizationId) {
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	}

	return db
		.update(employee)
		.set({ deletedAt: new Date(), deletedBy: params.deletedBy })
		.where(and(...conditions))
		.returning({
			id: employee.id,
			organizationId: employee.organizationId,
			employeeCode: employee.employeeCode,
		});
}

export interface EmployeeExportRecord extends EmployeeDomainRecord {
	organizationName: string;
	employeeRoleName: string;
	systemRole: "ADMIN" | "USER" | null;
	managerFullName: string | null;
}

export async function findActiveEmployeesForExport(params: {
	isSuperAdmin: boolean;
	scopedOrganizationId: string | null;
	ids: string[];
}): Promise<EmployeeExportRecord[]> {
	if (params.ids.length === 0) return [];
	const managerEmp = alias(employee, "manager_emp");
	const conditions = [
		isNull(employee.deletedAt),
		inArray(employee.id, params.ids),
	];

	if (!params.isSuperAdmin) {
		if (!params.scopedOrganizationId) return [];
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	} else if (params.scopedOrganizationId) {
		conditions.push(eq(employee.organizationId, params.scopedOrganizationId));
	}

	const rows = await db
		.select({
			emp: employee,
			organizationName: organization.name,
			employeeRoleName: employeeRole.name,
			systemRole: user.role,
			managerFirstName: managerEmp.firstName,
			managerLastName: managerEmp.lastName,
		})
		.from(employee)
		.innerJoin(organization, eq(employee.organizationId, organization.id))
		.innerJoin(employeeRole, eq(employee.employeeRoleId, employeeRole.id))
		.leftJoin(user, eq(employee.userId, user.id))
		.leftJoin(managerEmp, eq(employee.managerEmployeeId, managerEmp.id))
		.where(and(...conditions))
		.orderBy(asc(employee.employeeCode));

	return rows.map((row) => {
		const base = decryptEmployeeRow(row.emp);
		const managerFullName =
			row.managerFirstName && row.managerLastName
				? `${row.managerFirstName} ${row.managerLastName}`.trim()
				: null;
		const sysRole =
			row.systemRole === "ADMIN" || row.systemRole === "USER"
				? row.systemRole
				: null;

		return {
			...base,
			organizationName: row.organizationName,
			employeeRoleName: row.employeeRoleName,
			systemRole: sysRole,
			managerFullName,
		};
	});
}
