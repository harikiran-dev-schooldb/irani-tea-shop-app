CREATE TABLE "capital_movements" (
 "id" uuid PRIMARY KEY NOT NULL,
 "kind" text NOT NULL,
 "amount_paise" integer NOT NULL,
 "payment_mode" text NOT NULL,
 "business_date" date NOT NULL,
 "note" text DEFAULT '' NOT NULL,
 "recorded_by" text NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT "capital_kind_valid" CHECK ("kind" in ('investment','withdrawal')),
 CONSTRAINT "capital_amount_positive" CHECK ("amount_paise" > 0),
 CONSTRAINT "capital_mode_valid" CHECK ("payment_mode" in ('cash','online'))
);
--> statement-breakpoint
CREATE INDEX "capital_movements_date_idx" ON "capital_movements" ("business_date");
--> statement-breakpoint
CREATE TABLE "supplier_invoices" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "purchase_id" uuid NOT NULL CONSTRAINT "supplier_invoices_purchase_id_ingredient_purchases_id_fk" REFERENCES "ingredient_purchases"("id") ON DELETE restrict,
 "supplier" text NOT NULL,
 "amount_paise" integer NOT NULL,
 "paid_paise" integer DEFAULT 0 NOT NULL,
 "invoice_date" date NOT NULL,
 "due_date" date,
 "reference" text DEFAULT '' NOT NULL,
 "recorded_by" text NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT "supplier_invoice_amount_positive" CHECK ("amount_paise" > 0),
 CONSTRAINT "supplier_invoice_paid_range" CHECK ("paid_paise" >= 0 and "paid_paise" <= "amount_paise"),
 CONSTRAINT "supplier_invoice_due_valid" CHECK ("due_date" is null or "due_date" >= "invoice_date")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_invoices_purchase_unique" ON "supplier_invoices" ("purchase_id");
--> statement-breakpoint
CREATE INDEX "supplier_invoices_due_idx" ON "supplier_invoices" ("due_date");
--> statement-breakpoint
CREATE TABLE "supplier_payments" (
 "id" uuid PRIMARY KEY NOT NULL,
 "invoice_id" uuid NOT NULL CONSTRAINT "supplier_payments_invoice_id_supplier_invoices_id_fk" REFERENCES "supplier_invoices"("id") ON DELETE restrict,
 "amount_paise" integer NOT NULL,
 "payment_mode" text NOT NULL,
 "business_date" date NOT NULL,
 "note" text DEFAULT '' NOT NULL,
 "recorded_by" text NOT NULL,
 "created_at" timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT "supplier_payment_amount_positive" CHECK ("amount_paise" > 0),
 CONSTRAINT "supplier_payment_mode_valid" CHECK ("payment_mode" in ('cash','online'))
);
--> statement-breakpoint
CREATE INDEX "supplier_payments_invoice_idx" ON "supplier_payments" ("invoice_id");
--> statement-breakpoint
CREATE INDEX "supplier_payments_date_idx" ON "supplier_payments" ("business_date");
