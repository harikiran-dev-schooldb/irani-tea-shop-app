CREATE TABLE "checkout_requests" (
 "id" uuid PRIMARY KEY NOT NULL,
 "actor_id" text NOT NULL,
 "fingerprint" text NOT NULL,
 "order_id" uuid NOT NULL,
 "receipt" jsonb NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "checkout_requests_order_unique" ON "checkout_requests" ("order_id");
