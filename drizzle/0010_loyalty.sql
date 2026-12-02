CREATE TABLE "loyalty_members" (
 "id" uuid PRIMARY KEY NOT NULL,"code" text NOT NULL,"nickname" text DEFAULT '' NOT NULL,
 "active" boolean DEFAULT true NOT NULL,"created_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "loyalty_code_valid" CHECK ("code" ~ '^[A-F0-9]{12}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "loyalty_members_code_unique" ON "loyalty_members" ("code");
--> statement-breakpoint
CREATE TABLE "loyalty_claims" (
 "order_id" uuid PRIMARY KEY NOT NULL CONSTRAINT "loyalty_claims_order_id_orders_id_fk" REFERENCES "orders"("id") ON DELETE restrict,
 "member_id" uuid NOT NULL CONSTRAINT "loyalty_claims_member_id_loyalty_members_id_fk" REFERENCES "loyalty_members"("id") ON DELETE restrict,
 "points" integer NOT NULL,"actor_id" text NOT NULL,"created_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "loyalty_claim_points_valid" CHECK ("points">0)
);
--> statement-breakpoint
CREATE INDEX "loyalty_claims_member_idx" ON "loyalty_claims" ("member_id");
--> statement-breakpoint
CREATE TABLE "loyalty_rewards" (
 "id" uuid PRIMARY KEY NOT NULL,
 "member_id" uuid NOT NULL CONSTRAINT "loyalty_rewards_member_id_loyalty_members_id_fk" REFERENCES "loyalty_members"("id") ON DELETE restrict,
 "menu_item_id" uuid CONSTRAINT "loyalty_rewards_menu_item_id_menu_items_id_fk" REFERENCES "menu_items"("id") ON DELETE set null,
 "item_name" text NOT NULL,"points" integer NOT NULL,"actor_id" text NOT NULL,"created_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "loyalty_reward_points_valid" CHECK ("points"=10)
);
--> statement-breakpoint
CREATE INDEX "loyalty_rewards_member_idx" ON "loyalty_rewards" ("member_id");
