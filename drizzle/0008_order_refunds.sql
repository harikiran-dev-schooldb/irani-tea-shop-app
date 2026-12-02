CREATE TABLE "order_refunds" (
 "id" uuid PRIMARY KEY NOT NULL,
 "order_id" uuid NOT NULL CONSTRAINT "order_refunds_order_id_orders_id_fk" REFERENCES "orders"("id") ON DELETE restrict,
 "original_transaction_id" uuid NOT NULL CONSTRAINT "order_refunds_original_transaction_id_transactions_id_fk" REFERENCES "transactions"("id") ON DELETE restrict,
 "amount" integer NOT NULL CONSTRAINT "order_refunds_amount_positive" CHECK ("amount">0),
 "payment_mode" text NOT NULL CONSTRAINT "order_refunds_mode_valid" CHECK ("payment_mode" in ('cash','online')),
 "reason" text NOT NULL,
 "reference" text DEFAULT '' NOT NULL,
 "restocked" boolean DEFAULT false NOT NULL,
 "actor_id" text NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "order_refunds_order_unique" ON "order_refunds" ("order_id");
--> statement-breakpoint
CREATE INDEX "order_refunds_created_idx" ON "order_refunds" ("created_at");
