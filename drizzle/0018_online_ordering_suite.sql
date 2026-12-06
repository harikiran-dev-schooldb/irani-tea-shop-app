ALTER TABLE "online_orders" ADD COLUMN IF NOT EXISTS "scheduled_for" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "online_orders" ADD COLUMN IF NOT EXISTS "estimated_ready_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "online_orders" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT 'cash' NOT NULL;
--> statement-breakpoint
ALTER TABLE "online_orders" ADD COLUMN IF NOT EXISTS "loyalty_code" text;
--> statement-breakpoint
DROP INDEX IF EXISTS "online_orders_active_phone_idx";
--> statement-breakpoint
CREATE UNIQUE INDEX "online_orders_active_phone_idx" ON "online_orders" USING btree ("phone") WHERE status in ('awaiting_payment','pending','accepted','preparing','ready','out_for_delivery');
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "online_shop_settings" (
  "id" text PRIMARY KEY DEFAULT 'primary' NOT NULL,
  "accepting_orders" boolean DEFAULT true NOT NULL,
  "delivery_enabled" boolean DEFAULT false NOT NULL,
  "prep_minutes" integer DEFAULT 20 NOT NULL,
  "windows" jsonb DEFAULT '[{"start":"04:30","end":"11:00"},{"start":"15:00","end":"20:00"}]'::jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "online_prep_minutes_valid" CHECK ("prep_minutes" between 5 and 180)
);
--> statement-breakpoint
INSERT INTO "online_shop_settings" ("id","accepting_orders","delivery_enabled") VALUES ('primary',true,false) ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "online_payment_intents" (
  "order_id" uuid PRIMARY KEY NOT NULL REFERENCES "online_orders"("id") ON DELETE restrict,
  "merchant_id" text NOT NULL,
  "mode" text NOT NULL,
  "provider_order_id" text NOT NULL,
  "state" text DEFAULT 'creating' NOT NULL,
  "qr_image" text,
  "txn_id" text,
  "checked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "online_payment_mode_valid" CHECK ("mode" in ('staging','production')),
  CONSTRAINT "online_payment_state_valid" CHECK ("state" in ('creating','ready','verified','review','failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "online_payment_provider_unique" ON "online_payment_intents" USING btree ("provider_order_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "online_payment_txn_unique" ON "online_payment_intents" USING btree ("merchant_id","txn_id") WHERE "txn_id" is not null;
