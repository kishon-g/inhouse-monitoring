CREATE TYPE "public"."employee_attachment_kind" AS ENUM('CONTRACT', 'ID_DOCUMENT', 'CERTIFICATION', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."employee_gender" AS ENUM('MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY');--> statement-breakpoint
CREATE TYPE "public"."employment_status" AS ENUM('ACTIVE', 'PROBATION', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED');--> statement-breakpoint
CREATE TYPE "public"."employment_type" AS ENUM('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN', 'FREELANCE');--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('ACTIVE', 'SUSPENDED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."project_member_role" AS ENUM('PM', 'TECH_LEAD', 'DEV', 'DESIGNER', 'QA');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."timesheet_status" AS ENUM('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."timesheet_work_type" AS ENUM('DEVELOPMENT', 'QA', 'DESIGN', 'MEETING', 'SUPPORT', 'DOCUMENTATION', 'GENERIC', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."work_mode" AS ENUM('ONSITE', 'REMOTE', 'HYBRID');--> statement-breakpoint
CREATE TABLE "employee" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text,
	"employee_code" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"avatar_storage_key" text,
	"date_of_birth" text,
	"gender" "employee_gender",
	"national_id" text,
	"national_id_hash" text,
	"work_email" text NOT NULL,
	"personal_email" text,
	"primary_phone" text NOT NULL,
	"primary_phone_hash" text NOT NULL,
	"secondary_phone" text,
	"address_street_1" text,
	"address_street_2" text,
	"address_city" text,
	"address_state" text,
	"address_postal_code" text,
	"address_country" text,
	"emergency_contact_name" text,
	"emergency_contact_relationship" text,
	"emergency_contact_phone" text,
	"employee_role_id" text NOT NULL,
	"manager_employee_id" text,
	"department" text,
	"job_title" text NOT NULL,
	"employment_type" "employment_type" DEFAULT 'FULL_TIME' NOT NULL,
	"work_mode" "work_mode" DEFAULT 'ONSITE' NOT NULL,
	"employment_status" "employment_status" DEFAULT 'ACTIVE' NOT NULL,
	"hire_date" date NOT NULL,
	"end_date" date,
	"work_location" text,
	"weekly_hours_target" integer DEFAULT 40 NOT NULL,
	"deleted_at" timestamp,
	"deleted_by" text,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "employee_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "employee_attachment" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"employee_id" text NOT NULL,
	"kind" "employee_attachment_kind" NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "employee_attachment_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "employee_role" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text,
	"parent_role_id" text,
	"hierarchy_level" integer DEFAULT 1 NOT NULL,
	"can_approve_timesheets" boolean DEFAULT false NOT NULL,
	"description" text,
	"deleted_at" timestamp,
	"deleted_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo_storage_key" text,
	"industry" text,
	"contact_email" text,
	"contact_phone" text,
	"website" text,
	"address" text,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"status" "organization_status" DEFAULT 'ACTIVE' NOT NULL,
	"deleted_at" timestamp,
	"deleted_by" text,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"project_code" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" "project_status" DEFAULT 'ACTIVE' NOT NULL,
	"deleted_at" timestamp,
	"deleted_by" text,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_member" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"project_id" text NOT NULL,
	"employee_id" text NOT NULL,
	"project_role" "project_member_role" NOT NULL,
	"assigned_by" text,
	"assigned_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timesheet" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"employee_id" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"status" timesheet_status DEFAULT 'DRAFT' NOT NULL,
	"total_minutes" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"submitted_at" timestamp,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp,
	"rejection_reason" text,
	"deleted_at" timestamp,
	"deleted_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timesheet_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"timesheet_id" text NOT NULL,
	"work_date" date NOT NULL,
	"from_time" text NOT NULL,
	"to_time" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"project_id" text NOT NULL,
	"work_type" timesheet_work_type NOT NULL,
	"description" text NOT NULL,
	"deleted_at" timestamp,
	"deleted_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_employee_role_id_employee_role_id_fk" FOREIGN KEY ("employee_role_id") REFERENCES "public"."employee_role"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_manager_employee_id_employee_id_fk" FOREIGN KEY ("manager_employee_id") REFERENCES "public"."employee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_attachment" ADD CONSTRAINT "employee_attachment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_attachment" ADD CONSTRAINT "employee_attachment_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_attachment" ADD CONSTRAINT "employee_attachment_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_role" ADD CONSTRAINT "employee_role_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_role" ADD CONSTRAINT "employee_role_parent_role_id_employee_role_id_fk" FOREIGN KEY ("parent_role_id") REFERENCES "public"."employee_role"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_role" ADD CONSTRAINT "employee_role_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization" ADD CONSTRAINT "organization_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet" ADD CONSTRAINT "timesheet_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet" ADD CONSTRAINT "timesheet_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet" ADD CONSTRAINT "timesheet_reviewed_by_user_id_user_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet" ADD CONSTRAINT "timesheet_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet_entry" ADD CONSTRAINT "timesheet_entry_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet_entry" ADD CONSTRAINT "timesheet_entry_timesheet_id_timesheet_id_fk" FOREIGN KEY ("timesheet_id") REFERENCES "public"."timesheet"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet_entry" ADD CONSTRAINT "timesheet_entry_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timesheet_entry" ADD CONSTRAINT "timesheet_entry_deleted_by_user_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "employee_org_code_uidx" ON "employee" USING btree ("organization_id","employee_code");--> statement-breakpoint
CREATE INDEX "employee_org_deletedAt_idx" ON "employee" USING btree ("organization_id","deleted_at");--> statement-breakpoint
CREATE INDEX "employee_org_status_idx" ON "employee" USING btree ("organization_id","employment_status");--> statement-breakpoint
CREATE INDEX "employee_org_department_idx" ON "employee" USING btree ("organization_id","department");--> statement-breakpoint
CREATE INDEX "employee_org_roleId_idx" ON "employee" USING btree ("organization_id","employee_role_id");--> statement-breakpoint
CREATE INDEX "employee_org_nationalIdHash_idx" ON "employee" USING btree ("organization_id","national_id_hash");--> statement-breakpoint
CREATE INDEX "employee_org_primaryPhoneHash_idx" ON "employee" USING btree ("organization_id","primary_phone_hash");--> statement-breakpoint
CREATE INDEX "employee_managerEmployeeId_idx" ON "employee" USING btree ("manager_employee_id");--> statement-breakpoint
CREATE INDEX "employeeAttachment_org_employeeId_idx" ON "employee_attachment" USING btree ("organization_id","employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "employeeRole_org_name_uidx" ON "employee_role" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "employeeRole_org_code_uidx" ON "employee_role" USING btree ("organization_id","code");--> statement-breakpoint
CREATE INDEX "employeeRole_org_deletedAt_idx" ON "employee_role" USING btree ("organization_id","deleted_at");--> statement-breakpoint
CREATE INDEX "employeeRole_parentRoleId_idx" ON "employee_role" USING btree ("parent_role_id");--> statement-breakpoint
CREATE INDEX "organization_status_idx" ON "organization" USING btree ("status");--> statement-breakpoint
CREATE INDEX "organization_deletedAt_idx" ON "organization" USING btree ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "project_org_code_uidx" ON "project" USING btree ("organization_id","project_code");--> statement-breakpoint
CREATE UNIQUE INDEX "project_org_name_uidx" ON "project" USING btree ("organization_id","name");--> statement-breakpoint
CREATE INDEX "project_org_status_startDate_idx" ON "project" USING btree ("organization_id","status","start_date");--> statement-breakpoint
CREATE INDEX "project_org_deletedAt_idx" ON "project" USING btree ("organization_id","deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "projectMember_project_emp_role_uidx" ON "project_member" USING btree ("project_id","employee_id","project_role");--> statement-breakpoint
CREATE INDEX "projectMember_org_employeeId_idx" ON "project_member" USING btree ("organization_id","employee_id");--> statement-breakpoint
CREATE INDEX "projectMember_project_role_idx" ON "project_member" USING btree ("project_id","project_role");--> statement-breakpoint
CREATE UNIQUE INDEX "timesheet_org_emp_period_uidx" ON "timesheet" USING btree ("organization_id","employee_id","period_start","period_end");--> statement-breakpoint
CREATE INDEX "timesheet_org_status_period_idx" ON "timesheet" USING btree ("organization_id","status","period_start");--> statement-breakpoint
CREATE INDEX "timesheet_org_deletedAt_idx" ON "timesheet" USING btree ("organization_id","deleted_at");--> statement-breakpoint
CREATE INDEX "timesheetEntry_timesheet_workDate_idx" ON "timesheet_entry" USING btree ("timesheet_id","work_date");--> statement-breakpoint
CREATE INDEX "timesheetEntry_org_workDate_idx" ON "timesheet_entry" USING btree ("organization_id","work_date");--> statement-breakpoint
CREATE INDEX "timesheetEntry_org_projectId_idx" ON "timesheet_entry" USING btree ("organization_id","project_id");--> statement-breakpoint
CREATE INDEX "timesheetEntry_org_workType_idx" ON "timesheet_entry" USING btree ("organization_id","work_type");--> statement-breakpoint
CREATE INDEX "timesheetEntry_org_deletedAt_idx" ON "timesheet_entry" USING btree ("organization_id","deleted_at");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_organizationId_idx" ON "user" USING btree ("organization_id");