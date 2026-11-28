import { relations } from "drizzle-orm";
import {
	boolean,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
	"SUPER_ADMIN",
	"ADMIN",
	"USER",
]);

export type UserRole = (typeof userRoleEnum.enumValues)[number];

export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "SUSPENDED"]);

export type UserStatus = (typeof userStatusEnum.enumValues)[number];

export const user = pgTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	firstName: text("first_name").default("").notNull(),
	lastName: text("last_name").default("").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text("image"),
	role: userRoleEnum("role").default("ADMIN").notNull(),
	status: userStatusEnum("status").default("ACTIVE").notNull(),
	mustChangePassword: boolean("must_change_password").default(false).notNull(),
	encryptedTempPassword: text("encrypted_temp_password"),
	twoFactorEnabled: boolean("two_factor_enabled").default(false),
	createdAt: timestamp("created_at").defaultNow().notNull(),
	updatedAt: timestamp("updated_at")
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
});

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
