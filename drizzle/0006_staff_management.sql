CREATE TABLE "staff_profiles" (
 "id" uuid PRIMARY KEY NOT NULL, "name" text NOT NULL, "clerk_user_id" text,
 "role" text DEFAULT 'employee' NOT NULL, "active" boolean DEFAULT true NOT NULL,
 "monthly_salary_paise" integer DEFAULT 0 NOT NULL,
 "shift_start" text DEFAULT '04:30' NOT NULL, "shift_end" text DEFAULT '11:00' NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT "staff_role_valid" CHECK ("role" in ('employee','cashier')),
 CONSTRAINT "staff_salary_nonnegative" CHECK ("monthly_salary_paise" >= 0),
 CONSTRAINT "staff_shift_valid" CHECK ("shift_start" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and "shift_end" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and "shift_start" <> "shift_end")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "staff_profiles_clerk_unique" ON "staff_profiles" ("clerk_user_id");
--> statement-breakpoint
CREATE TABLE "staff_attendance" (
 "id" uuid PRIMARY KEY NOT NULL,
 "staff_id" uuid NOT NULL CONSTRAINT "staff_attendance_staff_id_staff_profiles_id_fk" REFERENCES "staff_profiles"("id") ON DELETE restrict,
 "business_date" date NOT NULL, "check_in" timestamp with time zone NOT NULL, "check_out" timestamp with time zone,
 "recorded_by" text NOT NULL,
 CONSTRAINT "staff_attendance_time_valid" CHECK ("check_out" is null or "check_out" > "check_in")
);
--> statement-breakpoint
CREATE INDEX "staff_attendance_date_idx" ON "staff_attendance" ("business_date");
--> statement-breakpoint
CREATE UNIQUE INDEX "staff_attendance_open_unique" ON "staff_attendance" ("staff_id") WHERE "check_out" is null;
--> statement-breakpoint
CREATE TABLE "staff_payroll" (
 "id" uuid PRIMARY KEY NOT NULL,
 "staff_id" uuid NOT NULL CONSTRAINT "staff_payroll_staff_id_staff_profiles_id_fk" REFERENCES "staff_profiles"("id") ON DELETE restrict,
 "kind" text NOT NULL, "amount_paise" integer NOT NULL, "pay_month" text NOT NULL, "business_date" date NOT NULL,
 "payment_mode" text NOT NULL, "note" text DEFAULT '' NOT NULL, "recorded_by" text NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT "staff_payroll_kind_valid" CHECK ("kind" in ('salary','advance')),
 CONSTRAINT "staff_payroll_amount_positive" CHECK ("amount_paise" > 0),
 CONSTRAINT "staff_payroll_mode_valid" CHECK ("payment_mode" in ('cash','online')),
 CONSTRAINT "staff_payroll_month_valid" CHECK ("pay_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
CREATE INDEX "staff_payroll_month_idx" ON "staff_payroll" ("pay_month");
--> statement-breakpoint
CREATE TABLE "staff_audit" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "actor_id" text NOT NULL, "action" text NOT NULL,
 "target_id" text NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "staff_audit_created_idx" ON "staff_audit" ("created_at");
