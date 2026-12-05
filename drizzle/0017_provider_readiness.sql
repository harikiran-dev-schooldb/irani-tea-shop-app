CREATE TABLE daily_report_deliveries (
 business_date date PRIMARY KEY, status text NOT NULL DEFAULT 'attempting',
 provider_message_id text, attempted_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT daily_report_delivery_status CHECK(status IN ('attempting','accepted','failed','unknown'))
);
--> statement-breakpoint
CREATE TABLE paytm_checkout_intents (
 id uuid PRIMARY KEY, actor_id text NOT NULL, merchant_id text NOT NULL, mode text NOT NULL, provider_order_id text NOT NULL,
 fingerprint text NOT NULL, intent jsonb NOT NULL, amount_rupees integer NOT NULL, state text NOT NULL DEFAULT 'creating',
 qr_image text, txn_id text, checked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT paytm_amount_valid CHECK(amount_rupees>0),
 CONSTRAINT paytm_mode_valid CHECK(mode IN ('staging','production')),
 CONSTRAINT paytm_state_valid CHECK(state IN ('creating','ready','verified','review','failed','completed','test-verified'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX paytm_provider_order_unique ON paytm_checkout_intents(provider_order_id);
--> statement-breakpoint
CREATE UNIQUE INDEX paytm_txn_unique ON paytm_checkout_intents(merchant_id,txn_id) WHERE txn_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX paytm_actor_open_unique ON paytm_checkout_intents(actor_id) WHERE state IN ('creating','ready','verified','review');
--> statement-breakpoint
CREATE FUNCTION irani_guard_paytm_checkout() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment paytm_checkout_intents%ROWTYPE;
BEGIN
 SELECT * INTO payment FROM paytm_checkout_intents WHERE id=NEW.id FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF payment.mode<>'production' OR payment.state<>'verified' OR payment.txn_id IS NULL OR payment.actor_id<>NEW.actor_id
 OR payment.fingerprint<>NEW.fingerprint OR (NEW.receipt->>'paymentMode') IS DISTINCT FROM 'online' OR (NEW.receipt->>'total')::int IS DISTINCT FROM payment.amount_rupees OR payment.checked_at IS NULL OR payment.checked_at<now()-interval '5 minutes' THEN
 RAISE EXCEPTION 'Paytm payment is not verified for this exact checkout';
 END IF;
 UPDATE paytm_checkout_intents SET state='completed',qr_image=NULL WHERE id=NEW.id;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER irani_paytm_checkout_guard BEFORE INSERT ON checkout_requests
FOR EACH ROW EXECUTE FUNCTION irani_guard_paytm_checkout();
