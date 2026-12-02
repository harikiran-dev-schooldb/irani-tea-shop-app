CREATE TABLE "accounting_closings" (
 "business_date" date PRIMARY KEY NOT NULL,
 "opening_paise" bigint NOT NULL,
 "cash_movement_paise" bigint NOT NULL,
 "expected_paise" bigint NOT NULL,
 "actual_paise" bigint NOT NULL,
 "difference_paise" bigint NOT NULL,
 "recorded_by" text NOT NULL,
 "closed_at" timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT "accounting_closing_amounts_valid" CHECK ("opening_paise">=0 and "actual_paise">=0),
 CONSTRAINT "accounting_closing_expected_valid" CHECK ("expected_paise"="opening_paise"+"cash_movement_paise" and "difference_paise"="actual_paise"-"expected_paise")
);
