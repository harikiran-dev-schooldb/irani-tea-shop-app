CREATE TABLE IF NOT EXISTS "customer_accounts" (
  "id" uuid PRIMARY KEY NOT NULL,
  "phone" text NOT NULL,
  "name" text DEFAULT '' NOT NULL,
  "address" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "customer_accounts_phone_valid" CHECK ("phone" ~ '^[6-9][0-9]{9}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "customer_accounts_phone_unique" ON "customer_accounts" USING btree ("phone");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "customer_sessions" (
  "id" uuid PRIMARY KEY NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "customer_accounts"("id") ON DELETE cascade,
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "customer_sessions_token_unique" ON "customer_sessions" USING btree ("token_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "customer_sessions_account_idx" ON "customer_sessions" USING btree ("account_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "customer_sessions_expiry_idx" ON "customer_sessions" USING btree ("expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "customer_otp_challenges" (
  "id" uuid PRIMARY KEY NOT NULL,
  "phone" text NOT NULL,
  "purpose" text NOT NULL,
  "code_hash" text NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "consumed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "customer_otp_purpose_valid" CHECK ("purpose" in ('checkout','signin')),
  CONSTRAINT "customer_otp_attempts_valid" CHECK ("attempts" between 0 and 5)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "customer_otp_phone_idx" ON "customer_otp_challenges" USING btree ("phone");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "customer_otp_expiry_idx" ON "customer_otp_challenges" USING btree ("expires_at");
--> statement-breakpoint
ALTER TABLE "online_orders" ADD COLUMN IF NOT EXISTS "customer_account_id" uuid;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_customer_account_id_customer_accounts_id_fk" FOREIGN KEY ("customer_account_id") REFERENCES "public"."customer_accounts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "online_orders_customer_idx" ON "online_orders" USING btree ("customer_account_id","created_at");
