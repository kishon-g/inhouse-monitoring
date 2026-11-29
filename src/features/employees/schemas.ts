import { z } from "zod";

export const EMPLOYEE_GENDERS = [
	"MALE",
	"FEMALE",
	"NON_BINARY",
	"PREFER_NOT_TO_SAY",
] as const;

export const EMPLOYMENT_TYPES = [
	"FULL_TIME",
	"PART_TIME",
	"CONTRACT",
	"INTERN",
	"FREELANCE",
] as const;

export const WORK_MODES = ["ONSITE", "REMOTE", "HYBRID"] as const;

export const EMPLOYMENT_STATUSES = [
	"ACTIVE",
	"PROBATION",
	"ON_LEAVE",
	"SUSPENDED",
	"TERMINATED",
] as const;

export const ALLOWED_AVATAR_MIME_TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
	"application/pdf",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

export const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const optionalStr = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.optional()
		.nullable()
		.transform((v) => (v && v.length > 0 ? v : null));

const isoDate = z
	.string()
	.trim()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format");

export const createEmployeeRoleSchema = z.object({
	organizationId: z.string().trim().min(1).optional().nullable(),
	name: z.string().trim().min(2).max(100),
	code: optionalStr(40),
	parentRoleId: z.string().trim().min(1).optional().nullable(),
	hierarchyLevel: z.coerce.number().int().min(1).max(100).default(1),
	canApproveTimesheets: z.boolean().default(false),
	description: optionalStr(300),
});

export type CreateEmployeeRoleInput = z.infer<typeof createEmployeeRoleSchema>;

export const updateEmployeeRoleSchema = createEmployeeRoleSchema
	.partial()
	.extend({
		id: z.string().trim().min(1),
	});

export type UpdateEmployeeRoleInput = z.infer<typeof updateEmployeeRoleSchema>;

const employeeBaseSchema = z.object({
	organizationId: z.string().trim().min(1).optional().nullable(),
	userId: z.string().trim().min(1).optional().nullable(),
	employeeCode: optionalStr(32),
	firstName: z.string().trim().min(2).max(60),
	lastName: z.string().trim().min(2).max(60),
	workEmail: z.string().trim().email(),
	personalEmail: z
		.string()
		.trim()
		.email()
		.optional()
		.nullable()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	dateOfBirth: isoDate
		.optional()
		.nullable()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	gender: z.enum(EMPLOYEE_GENDERS).optional().nullable(),
	nationalId: optionalStr(30),
	primaryPhone: z.string().trim().min(7).max(20),
	secondaryPhone: z
		.string()
		.trim()
		.min(7)
		.max(20)
		.optional()
		.nullable()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	addressStreet1: optionalStr(150),
	addressStreet2: optionalStr(150),
	addressCity: optionalStr(100),
	addressState: optionalStr(100),
	addressPostalCode: optionalStr(20),
	addressCountry: optionalStr(100),
	emergencyContactName: optionalStr(100),
	emergencyContactRelationship: optionalStr(50),
	emergencyContactPhone: z
		.string()
		.trim()
		.min(7)
		.max(20)
		.optional()
		.nullable()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	employeeRoleId: z.string().trim().min(1),
	managerEmployeeId: z.string().trim().min(1).optional().nullable(),
	department: optionalStr(100),
	jobTitle: z.string().trim().min(2).max(100),
	employmentType: z.enum(EMPLOYMENT_TYPES).default("FULL_TIME"),
	workMode: z.enum(WORK_MODES).default("ONSITE"),
	employmentStatus: z.enum(EMPLOYMENT_STATUSES).default("ACTIVE"),
	hireDate: isoDate,
	endDate: isoDate
		.optional()
		.nullable()
		.or(z.literal(""))
		.transform((v) => (v && v.length > 0 ? v : null)),
	workLocation: optionalStr(120),
	weeklyHoursTarget: z.coerce.number().int().min(1).max(80).default(40),
});

export const createEmployeeSchema = employeeBaseSchema.refine(
	(d) => !d.endDate || d.endDate >= d.hireDate,
	{
		message: "End date must be on or after hire date",
		path: ["endDate"],
	},
);

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const updateEmployeeSchema = employeeBaseSchema.partial().extend({
	id: z.string().trim().min(1),
});

export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

export const orgScopedListSchema = z.object({
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export const employeeIdSchema = z.object({
	id: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
	permanent: z.boolean().optional().default(false),
});

export const EMPLOYEE_SORT_COLUMNS = [
	"employeeCode",
	"employee",
	"organizationName",
	"workEmail",
	"primaryPhone",
	"employeeRoleName",
	"systemRole",
	"department",
	"jobTitle",
	"managerFullName",
	"employmentType",
	"workMode",
	"employmentStatus",
	"hireDate",
	"workLocation",
	"weeklyHoursTarget",
	"attachmentCount",
	"createdAt",
	"updatedAt",
] as const;

export type EmployeeSortColumn = (typeof EMPLOYEE_SORT_COLUMNS)[number];

export const EMPLOYEE_PAGE_SIZES = [10, 20, 50, 100] as const;

export const SYSTEM_ROLE_FILTERS = ["ADMIN", "USER"] as const;

export const listEmployeesQuerySchema = z.object({
	page: z.coerce.number().int().min(1).default(1),
	pageSize: z.coerce
		.number()
		.int()
		.refine((v): v is 10 | 20 | 50 | 100 =>
			(EMPLOYEE_PAGE_SIZES as readonly number[]).includes(v),
		)
		.default(20),
	sortBy: z.enum(EMPLOYEE_SORT_COLUMNS).default("employeeCode"),
	sortDir: z.enum(["asc", "desc"]).default("asc"),
	search: z.string().trim().max(200).default(""),
	organizationIds: z.array(z.string().trim().min(1)).default([]),
	employeeRoleIds: z.array(z.string().trim().min(1)).default([]),
	departments: z.array(z.string().trim().min(1)).default([]),
	employmentStatuses: z.array(z.enum(EMPLOYMENT_STATUSES)).default([]),
	employmentTypes: z.array(z.enum(EMPLOYMENT_TYPES)).default([]),
	workModes: z.array(z.enum(WORK_MODES)).default([]),
	systemRoles: z.array(z.enum(SYSTEM_ROLE_FILTERS)).default([]),
});

export type ListEmployeesQueryInput = z.infer<typeof listEmployeesQuerySchema>;

export const getEmployeeDetailsSchema = z.object({
	id: z.string().trim().min(1),
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export const bulkDeleteEmployeesSchema = z.object({
	ids: z.array(z.string().trim().min(1)).min(1).max(100),
	organizationId: z.string().trim().min(1).optional().nullable(),
	permanent: z.boolean().optional().default(false),
});

export const exportEmployeesSchema = z.object({
	ids: z.array(z.string().trim().min(1)).min(1).max(200),
	format: z.enum(["pdf", "xlsx"]),
	source: z.enum(["table", "row", "details"]).default("table"),
	organizationId: z.string().trim().min(1).optional().nullable(),
});

export type ExportEmployeesInput = z.infer<typeof exportEmployeesSchema>;
