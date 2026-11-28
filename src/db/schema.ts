import { relations } from "drizzle-orm";
import {
	type AnyPgColumn,
	boolean,
	date,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
	"SUPER_ADMIN",
	"ADMIN",
	"USER",
]);

export type UserRole = (typeof userRoleEnum.enumValues)[number];

export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "SUSPENDED"]);

export type UserStatus = (typeof userStatusEnum.enumValues)[number];

export const organizationStatusEnum = pgEnum("organization_status", [
	"ACTIVE",
	"SUSPENDED",
	"ARCHIVED",
]);

export type OrganizationStatus =
	(typeof organizationStatusEnum.enumValues)[number];

export const employeeGenderEnum = pgEnum("employee_gender", [
	"MALE",
	"FEMALE",
	"NON_BINARY",
	"PREFER_NOT_TO_SAY",
]);

export type EmployeeGender = (typeof employeeGenderEnum.enumValues)[number];

export const employmentTypeEnum = pgEnum("employment_type", [
	"FULL_TIME",
	"PART_TIME",
	"CONTRACT",
	"INTERN",
	"FREELANCE",
]);

export type EmploymentType = (typeof employmentTypeEnum.enumValues)[number];

export const workModeEnum = pgEnum("work_mode", ["ONSITE", "REMOTE", "HYBRID"]);

export type WorkMode = (typeof workModeEnum.enumValues)[number];

export const employmentStatusEnum = pgEnum("employment_status", [
	"ACTIVE",
	"PROBATION",
	"ON_LEAVE",
	"SUSPENDED",
	"TERMINATED",
]);

export type EmploymentStatus = (typeof employmentStatusEnum.enumValues)[number];

export const employeeAttachmentKindEnum = pgEnum("employee_attachment_kind", [
	"CONTRACT",
	"ID_DOCUMENT",
	"CERTIFICATION",
	"OTHER",
]);

export type EmployeeAttachmentKind =
	(typeof employeeAttachmentKindEnum.enumValues)[number];

export const projectStatusEnum = pgEnum("project_status", [
	"PLANNED",
	"ACTIVE",
	"ON_HOLD",
	"COMPLETED",
	"CANCELLED",
]);

export type ProjectStatus = (typeof projectStatusEnum.enumValues)[number];

export const projectMemberRoleEnum = pgEnum("project_member_role", [
	"PM",
	"TECH_LEAD",
	"DEV",
	"DESIGNER",
	"QA",
]);

export type ProjectMemberRole =
	(typeof projectMemberRoleEnum.enumValues)[number];

export const timesheetStatusEnum = pgEnum("timesheet_status", [
	"DRAFT",
	"SUBMITTED",
	"APPROVED",
	"REJECTED",
]);

export type TimesheetStatus = (typeof timesheetStatusEnum.enumValues)[number];

export const timesheetWorkTypeEnum = pgEnum("timesheet_work_type", [
	"DEVELOPMENT",
	"QA",
	"DESIGN",
	"MEETING",
	"SUPPORT",
	"DOCUMENTATION",
	"GENERIC",
	"OTHER",
]);

export type TimesheetWorkType =
	(typeof timesheetWorkTypeEnum.enumValues)[number];

export const user = pgTable(
	"user",
	{
		id: text("id").primaryKey(),
		name: text("name").notNull(),
		firstName: text("first_name").default("").notNull(),
		lastName: text("last_name").default("").notNull(),
		email: text("email").notNull().unique(),
		emailVerified: boolean("email_verified").default(false).notNull(),
		image: text("image"),
		role: userRoleEnum("role").default("ADMIN").notNull(),
		status: userStatusEnum("status").default("ACTIVE").notNull(),
		organizationId: text("organization_id").references(
			(): AnyPgColumn => organization.id,
			{ onDelete: "restrict" },
		),
		mustChangePassword: boolean("must_change_password")
			.default(false)
			.notNull(),
		encryptedTempPassword: text("encrypted_temp_password"),
		twoFactorEnabled: boolean("two_factor_enabled").default(false),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("user_organizationId_idx").on(table.organizationId)],
);

export const organization = pgTable(
	"organization",
	{
		id: text("id").primaryKey(),
		name: text("name").notNull(),
		slug: text("slug").notNull().unique(),
		logoStorageKey: text("logo_storage_key"),
		industry: text("industry"),
		contactEmail: text("contact_email"),
		contactPhone: text("contact_phone"),
		website: text("website"),
		address: text("address"),
		timezone: text("timezone").default("UTC").notNull(),
		status: organizationStatusEnum("status").default("ACTIVE").notNull(),
		deletedAt: timestamp("deleted_at"),
		deletedBy: text("deleted_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		index("organization_status_idx").on(table.status),
		index("organization_deletedAt_idx").on(table.deletedAt),
	],
);

export const session = pgTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: timestamp("expires_at").notNull(),
		token: text("token").notNull().unique(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.$onUpdate(() => new Date())
			.notNull(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
	},
	(table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: timestamp("access_token_expires_at"),
		refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
		scope: text("scope"),
		password: text("password"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
	"verification",
	{
		id: text("id").primaryKey(),
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: timestamp("expires_at").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const twoFactor = pgTable(
	"two_factor",
	{
		id: text("id").primaryKey(),
		secret: text("secret").notNull(),
		backupCodes: text("backup_codes").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		verified: boolean("verified").default(true),
		failedVerificationCount: integer("failed_verification_count").default(0),
		lockedUntil: timestamp("locked_until"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		index("twoFactor_secret_idx").on(table.secret),
		index("twoFactor_userId_idx").on(table.userId),
	],
);

export const auditLog = pgTable(
	"audit_log",
	{
		id: text("id").primaryKey(),
		actorId: text("actor_id").references(() => user.id, {
			onDelete: "set null",
		}),
		actorEmail: text("actor_email"),
		actorRole: text("actor_role"),
		action: text("action").notNull(),
		resource: text("resource").notNull(),
		resourceId: text("resource_id"),
		metadata: jsonb("metadata").$type<Record<string, unknown>>(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		index("auditLog_actorId_idx").on(table.actorId),
		index("auditLog_resource_idx").on(table.resource),
		index("auditLog_createdAt_idx").on(table.createdAt),
		index("auditLog_actorId_createdAt_idx").on(table.actorId, table.createdAt),
		index("auditLog_action_createdAt_idx").on(table.action, table.createdAt),
	],
);

export const sessionActivity = pgTable(
	"session_activity",
	{
		id: text("id").primaryKey(),
		sessionId: text("session_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		loggedInAt: timestamp("logged_in_at").defaultNow().notNull(),
		loggedOutAt: timestamp("logged_out_at"),
	},
	(table) => [
		index("sessionActivity_userId_idx").on(table.userId),
		index("sessionActivity_sessionId_idx").on(table.sessionId),
		index("sessionActivity_loggedInAt_idx").on(table.loggedInAt),
	],
);

export const userRelations = relations(user, ({ many }) => ({
	sessions: many(session),
	accounts: many(account),
	twoFactors: many(twoFactor),
	auditLogs: many(auditLog),
	sessionActivities: many(sessionActivity),
}));

export const sessionRelations = relations(session, ({ one }) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id],
	}),
}));

export const accountRelations = relations(account, ({ one }) => ({
	user: one(user, {
		fields: [account.userId],
		references: [user.id],
	}),
}));

export const twoFactorRelations = relations(twoFactor, ({ one }) => ({
	user: one(user, {
		fields: [twoFactor.userId],
		references: [user.id],
	}),
}));

export const auditLogRelations = relations(auditLog, ({ one }) => ({
	actor: one(user, {
		fields: [auditLog.actorId],
		references: [user.id],
	}),
}));

export const sessionActivityRelations = relations(
	sessionActivity,
	({ one }) => ({
		user: one(user, {
			fields: [sessionActivity.userId],
			references: [user.id],
		}),
	}),
);

export const rolePermission = pgTable(
	"role_permission",
	{
		role: userRoleEnum("role").notNull(),
		featureKey: text("feature_key").notNull(),
		enabled: boolean("enabled").notNull(),
		updatedBy: text("updated_by").references(() => user.id, {
			onDelete: "set null",
		}),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.role, table.featureKey] }),
		index("rolePermission_role_idx").on(table.role),
	],
);

export const rolePermissionRelations = relations(rolePermission, ({ one }) => ({
	updater: one(user, {
		fields: [rolePermission.updatedBy],
		references: [user.id],
	}),
}));

export const employeeRole = pgTable(
	"employee_role",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		code: text("code"),
		parentRoleId: text("parent_role_id").references(
			(): AnyPgColumn => employeeRole.id,
			{ onDelete: "set null" },
		),
		hierarchyLevel: integer("hierarchy_level").default(1).notNull(),
		canApproveTimesheets: boolean("can_approve_timesheets")
			.default(false)
			.notNull(),
		description: text("description"),
		deletedAt: timestamp("deleted_at"),
		deletedBy: text("deleted_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		uniqueIndex("employeeRole_org_name_uidx").on(
			table.organizationId,
			table.name,
		),
		uniqueIndex("employeeRole_org_code_uidx").on(
			table.organizationId,
			table.code,
		),
		index("employeeRole_org_deletedAt_idx").on(
			table.organizationId,
			table.deletedAt,
		),
		index("employeeRole_parentRoleId_idx").on(table.parentRoleId),
	],
);

export const employee = pgTable(
	"employee",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.unique()
			.references(() => user.id, { onDelete: "set null" }),
		employeeCode: text("employee_code").notNull(),
		firstName: text("first_name").notNull(),
		lastName: text("last_name").notNull(),
		avatarStorageKey: text("avatar_storage_key"),
		// Tier-1 encrypted PII columns (ADR-010) stored as enc:v1:... text
		dateOfBirth: text("date_of_birth"),
		gender: employeeGenderEnum("gender"),
		nationalId: text("national_id"),
		nationalIdHash: text("national_id_hash"),
		workEmail: text("work_email").notNull(),
		personalEmail: text("personal_email"),
		primaryPhone: text("primary_phone").notNull(),
		primaryPhoneHash: text("primary_phone_hash").notNull(),
		secondaryPhone: text("secondary_phone"),
		addressStreet1: text("address_street_1"),
		addressStreet2: text("address_street_2"),
		addressCity: text("address_city"),
		addressState: text("address_state"),
		addressPostalCode: text("address_postal_code"),
		addressCountry: text("address_country"),
		emergencyContactName: text("emergency_contact_name"),
		emergencyContactRelationship: text("emergency_contact_relationship"),
		emergencyContactPhone: text("emergency_contact_phone"),
		// Employment placement
		employeeRoleId: text("employee_role_id")
			.notNull()
			.references(() => employeeRole.id, { onDelete: "restrict" }),
		managerEmployeeId: text("manager_employee_id").references(
			(): AnyPgColumn => employee.id,
			{ onDelete: "set null" },
		),
		department: text("department"),
		jobTitle: text("job_title").notNull(),
		employmentType: employmentTypeEnum("employment_type")
			.default("FULL_TIME")
			.notNull(),
		workMode: workModeEnum("work_mode").default("ONSITE").notNull(),
		employmentStatus: employmentStatusEnum("employment_status")
			.default("ACTIVE")
			.notNull(),
		hireDate: date("hire_date", { mode: "string" }).notNull(),
		endDate: date("end_date", { mode: "string" }),
		workLocation: text("work_location"),
		weeklyHoursTarget: integer("weekly_hours_target").default(40).notNull(),
		// Soft delete & audit metadata
		deletedAt: timestamp("deleted_at"),
		deletedBy: text("deleted_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		updatedBy: text("updated_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		uniqueIndex("employee_org_code_uidx").on(
			table.organizationId,
			table.employeeCode,
		),
		index("employee_org_deletedAt_idx").on(
			table.organizationId,
			table.deletedAt,
		),
		index("employee_org_status_idx").on(
			table.organizationId,
			table.employmentStatus,
		),
		index("employee_org_department_idx").on(
			table.organizationId,
			table.department,
		),
		index("employee_org_roleId_idx").on(
			table.organizationId,
			table.employeeRoleId,
		),
		index("employee_org_nationalIdHash_idx").on(
			table.organizationId,
			table.nationalIdHash,
		),
		index("employee_org_primaryPhoneHash_idx").on(
			table.organizationId,
			table.primaryPhoneHash,
		),
		index("employee_managerEmployeeId_idx").on(table.managerEmployeeId),
	],
);

export const employeeAttachment = pgTable(
	"employee_attachment",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		employeeId: text("employee_id")
			.notNull()
			.references(() => employee.id, { onDelete: "cascade" }),
		kind: employeeAttachmentKindEnum("kind").notNull(),
		storageKey: text("storage_key").notNull().unique(),
		fileName: text("file_name").notNull(),
		mimeType: text("mime_type").notNull(),
		sizeBytes: integer("size_bytes").notNull(),
		uploadedBy: text("uploaded_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		index("employeeAttachment_org_employeeId_idx").on(
			table.organizationId,
			table.employeeId,
		),
	],
);

export const project = pgTable(
	"project",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		projectCode: text("project_code").notNull(),
		name: text("name").notNull(),
		description: text("description").notNull(),
		startDate: date("start_date", { mode: "string" }).notNull(),
		endDate: date("end_date", { mode: "string" }).notNull(),
		status: projectStatusEnum("status").default("ACTIVE").notNull(),
		deletedAt: timestamp("deleted_at"),
		deletedBy: text("deleted_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdBy: text("created_by").references(() => user.id, {
			onDelete: "set null",
		}),
		updatedBy: text("updated_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		uniqueIndex("project_org_code_uidx").on(
			table.organizationId,
			table.projectCode,
		),
		uniqueIndex("project_org_name_uidx").on(table.organizationId, table.name),
		index("project_org_status_startDate_idx").on(
			table.organizationId,
			table.status,
			table.startDate,
		),
		index("project_org_deletedAt_idx").on(
			table.organizationId,
			table.deletedAt,
		),
	],
);

export const projectMember = pgTable(
	"project_member",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		projectId: text("project_id")
			.notNull()
			.references(() => project.id, { onDelete: "cascade" }),
		employeeId: text("employee_id")
			.notNull()
			.references(() => employee.id, { onDelete: "cascade" }),
		projectRole: projectMemberRoleEnum("project_role").notNull(),
		assignedBy: text("assigned_by").references(() => user.id, {
			onDelete: "set null",
		}),
		assignedAt: timestamp("assigned_at").defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("projectMember_project_emp_role_uidx").on(
			table.projectId,
			table.employeeId,
			table.projectRole,
		),
		index("projectMember_org_employeeId_idx").on(
			table.organizationId,
			table.employeeId,
		),
		index("projectMember_project_role_idx").on(
			table.projectId,
			table.projectRole,
		),
	],
);

export const timesheet = pgTable(
	"timesheet",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		employeeId: text("employee_id")
			.notNull()
			.references(() => employee.id, { onDelete: "cascade" }),
		periodStart: date("period_start", { mode: "string" }).notNull(),
		periodEnd: date("period_end", { mode: "string" }).notNull(),
		status: timesheetStatusEnum("status").default("DRAFT").notNull(),
		totalMinutes: integer("total_minutes").default(0).notNull(),
		notes: text("notes"),
		submittedAt: timestamp("submitted_at"),
		reviewedByUserId: text("reviewed_by_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		reviewedAt: timestamp("reviewed_at"),
		rejectionReason: text("rejection_reason"),
		deletedAt: timestamp("deleted_at"),
		deletedBy: text("deleted_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		uniqueIndex("timesheet_org_emp_period_uidx").on(
			table.organizationId,
			table.employeeId,
			table.periodStart,
			table.periodEnd,
		),
		index("timesheet_org_status_period_idx").on(
			table.organizationId,
			table.status,
			table.periodStart,
		),
		index("timesheet_org_deletedAt_idx").on(
			table.organizationId,
			table.deletedAt,
		),
	],
);

export const timesheetEntry = pgTable(
	"timesheet_entry",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		timesheetId: text("timesheet_id")
			.notNull()
			.references(() => timesheet.id, { onDelete: "cascade" }),
		workDate: date("work_date", { mode: "string" }).notNull(),
		fromTime: text("from_time").notNull(),
		toTime: text("to_time").notNull(),
		durationMinutes: integer("duration_minutes").notNull(),
		projectId: text("project_id")
			.notNull()
			.references(() => project.id, { onDelete: "restrict" }),
		workType: timesheetWorkTypeEnum("work_type").notNull(),
		description: text("description").notNull(),
		deletedAt: timestamp("deleted_at"),
		deletedBy: text("deleted_by").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		index("timesheetEntry_timesheet_workDate_idx").on(
			table.timesheetId,
			table.workDate,
		),
		index("timesheetEntry_org_workDate_idx").on(
			table.organizationId,
			table.workDate,
		),
		index("timesheetEntry_org_projectId_idx").on(
			table.organizationId,
			table.projectId,
		),
		index("timesheetEntry_org_workType_idx").on(
			table.organizationId,
			table.workType,
		),
		index("timesheetEntry_org_deletedAt_idx").on(
			table.organizationId,
			table.deletedAt,
		),
	],
);

export const organizationRelations = relations(organization, ({ many }) => ({
	users: many(user),
	employeeRoles: many(employeeRole),
	employees: many(employee),
	projects: many(project),
	timesheets: many(timesheet),
}));

export const employeeRoleRelations = relations(
	employeeRole,
	({ one, many }) => ({
		organization: one(organization, {
			fields: [employeeRole.organizationId],
			references: [organization.id],
		}),
		parentRole: one(employeeRole, {
			fields: [employeeRole.parentRoleId],
			references: [employeeRole.id],
			relationName: "employeeRoleHierarchy",
		}),
		childRoles: many(employeeRole, {
			relationName: "employeeRoleHierarchy",
		}),
		employees: many(employee),
	}),
);

export const employeeRelations = relations(employee, ({ one, many }) => ({
	organization: one(organization, {
		fields: [employee.organizationId],
		references: [organization.id],
	}),
	user: one(user, {
		fields: [employee.userId],
		references: [user.id],
	}),
	employeeRole: one(employeeRole, {
		fields: [employee.employeeRoleId],
		references: [employeeRole.id],
	}),
	manager: one(employee, {
		fields: [employee.managerEmployeeId],
		references: [employee.id],
		relationName: "employeeReportingLine",
	}),
	directReports: many(employee, {
		relationName: "employeeReportingLine",
	}),
	attachments: many(employeeAttachment),
	projectMemberships: many(projectMember),
	timesheets: many(timesheet),
}));

export const employeeAttachmentRelations = relations(
	employeeAttachment,
	({ one }) => ({
		organization: one(organization, {
			fields: [employeeAttachment.organizationId],
			references: [organization.id],
		}),
		employee: one(employee, {
			fields: [employeeAttachment.employeeId],
			references: [employee.id],
		}),
	}),
);

export const projectRelations = relations(project, ({ one, many }) => ({
	organization: one(organization, {
		fields: [project.organizationId],
		references: [organization.id],
	}),
	members: many(projectMember),
	timesheetEntries: many(timesheetEntry),
}));

export const projectMemberRelations = relations(projectMember, ({ one }) => ({
	organization: one(organization, {
		fields: [projectMember.organizationId],
		references: [organization.id],
	}),
	project: one(project, {
		fields: [projectMember.projectId],
		references: [project.id],
	}),
	employee: one(employee, {
		fields: [projectMember.employeeId],
		references: [employee.id],
	}),
}));

export const timesheetRelations = relations(timesheet, ({ one, many }) => ({
	organization: one(organization, {
		fields: [timesheet.organizationId],
		references: [organization.id],
	}),
	employee: one(employee, {
		fields: [timesheet.employeeId],
		references: [employee.id],
	}),
	reviewer: one(user, {
		fields: [timesheet.reviewedByUserId],
		references: [user.id],
	}),
	entries: many(timesheetEntry),
}));

export const timesheetEntryRelations = relations(timesheetEntry, ({ one }) => ({
	organization: one(organization, {
		fields: [timesheetEntry.organizationId],
		references: [organization.id],
	}),
	timesheet: one(timesheet, {
		fields: [timesheetEntry.timesheetId],
		references: [timesheet.id],
	}),
	project: one(project, {
		fields: [timesheetEntry.projectId],
		references: [project.id],
	}),
}));
