CREATE TABLE "daily_business_summaries" (
 "business_date" date PRIMARY KEY NOT NULL,
 "summary" jsonb NOT NULL,
 "generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
