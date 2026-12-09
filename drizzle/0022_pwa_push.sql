CREATE TABLE shop_push_devices (
  endpoint_hash text PRIMARY KEY,
  endpoint text NOT NULL,
  actor_id text NOT NULL,
  orders boolean NOT NULL DEFAULT true,
  stock boolean NOT NULL DEFAULT true,
  daily boolean NOT NULL DEFAULT true,
  last_test_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX shop_push_devices_actor_idx ON shop_push_devices(actor_id);
--> statement-breakpoint
CREATE TABLE shop_push_events (
  event_key text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
