import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "#/db/index";
import {
	type EmployeeGender,
	type EmploymentStatus,
	type EmploymentType,
	employee,
	type WorkMode,
} from "#/db/schema";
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
