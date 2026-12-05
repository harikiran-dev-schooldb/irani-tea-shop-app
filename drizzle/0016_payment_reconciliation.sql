CREATE TABLE reconciliation_credits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_alias text NOT NULL, reference text NOT NULL,
 business_date date NOT NULL, amount_paise integer NOT NULL, excluded_reason text,
 imported_by text NOT NULL, created_at timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT recon_credit_amount_valid CHECK(amount_paise BETWEEN 1 AND 2000000000),
 CONSTRAINT recon_credit_account_valid CHECK(length(account_alias) BETWEEN 1 AND 40),
 CONSTRAINT recon_credit_reference_valid CHECK(length(reference) BETWEEN 1 AND 80)
);
--> statement-breakpoint
CREATE UNIQUE INDEX reconciliation_credit_unique ON reconciliation_credits(account_alias,reference);
--> statement-breakpoint
CREATE INDEX reconciliation_credit_date_idx ON reconciliation_credits(business_date);
--> statement-breakpoint
CREATE TABLE reconciliation_links (
 credit_id uuid PRIMARY KEY REFERENCES reconciliation_credits(id) ON DELETE restrict,
 sale_id uuid NOT NULL REFERENCES transactions(id) ON DELETE restrict,
 matched_by text NOT NULL, matched_at timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX reconciliation_sale_unique ON reconciliation_links(sale_id);
--> statement-breakpoint
CREATE TABLE reconciliation_events (
 id uuid PRIMARY KEY, kind text NOT NULL, actor_id text NOT NULL, fingerprint text NOT NULL,
 detail jsonb NOT NULL, created_at timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX reconciliation_events_time_idx ON reconciliation_events(created_at);
--> statement-breakpoint
CREATE FUNCTION irani_guard_reconciled_sale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (OLD.amount,OLD.type,OLD.payment_mode,OLD.created_at,OLD.order_id) IS DISTINCT FROM
    (NEW.amount,NEW.type,NEW.payment_mode,NEW.created_at,NEW.order_id)
 AND EXISTS(SELECT 1 FROM reconciliation_links WHERE sale_id=OLD.id) THEN
   RAISE EXCEPTION 'Unmatch this payment before changing the recorded sale';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER irani_reconciled_sale_guard BEFORE UPDATE OF amount,type,payment_mode,created_at,order_id ON transactions
FOR EACH ROW EXECUTE FUNCTION irani_guard_reconciled_sale();
--> statement-breakpoint
CREATE FUNCTION irani_reconciliation_action(p_id uuid,p_kind text,p_actor text,p_detail jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE prior reconciliation_events%ROWTYPE; credit reconciliation_credits%ROWTYPE; sale transactions%ROWTYPE;
 entry jsonb; detail jsonb; fp text:=encode(sha256(convert_to(p_detail::text,'UTF8')),'hex');
 account text; ref text; day date; amount integer; added integer:=0; skipped integer:=0;
 affected integer; reason text; today date:=(now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,1162026));
 SELECT * INTO prior FROM reconciliation_events WHERE id=p_id;
 IF FOUND THEN
   IF prior.kind<>p_kind OR prior.actor_id<>p_actor OR prior.fingerprint<>fp THEN RAISE EXCEPTION 'Request ID already used'; END IF;
   RETURN prior.detail;
 END IF;
 IF p_kind='import' THEN
   account:=lower(trim(p_detail->>'account'));
   IF account IS NULL OR account !~ '^[a-z0-9][a-z0-9 _-]{0,39}$' OR jsonb_typeof(p_detail->'rows') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid credit import'; END IF;
   IF jsonb_array_length(p_detail->'rows') NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Import 1 to 250 credits'; END IF;
   -- Consistent key order reduces deadlock risk across overlapping imports.
   FOR entry IN SELECT value FROM jsonb_array_elements(p_detail->'rows') ORDER BY upper(trim(value->>'reference')) LOOP
     ref:=upper(trim(entry->>'reference'));day:=(entry->>'date')::date;amount:=(entry->>'amountPaise')::integer;
     IF ref IS NULL OR ref !~ '^[A-Z0-9][A-Z0-9._:/-]{0,79}$' OR day IS NULL OR day>today OR day<'2000-01-01'::date OR amount IS NULL OR amount NOT BETWEEN 1 AND 2000000000 THEN RAISE EXCEPTION 'Invalid statement credit'; END IF;
     INSERT INTO reconciliation_credits(account_alias,reference,business_date,amount_paise,imported_by)
       VALUES(account,ref,day,amount,p_actor) ON CONFLICT(account_alias,reference) DO NOTHING;
     GET DIAGNOSTICS affected=ROW_COUNT;
     IF affected=1 THEN added:=added+1;
     ELSE
       SELECT * INTO credit FROM reconciliation_credits WHERE account_alias=account AND reference=ref;
       IF credit.business_date<>day OR credit.amount_paise<>amount THEN RAISE EXCEPTION 'Reference already exists with a different date or amount'; END IF;
       skipped:=skipped+1;
     END IF;
   END LOOP;
   detail:=jsonb_build_object('account',account,'added',added,'duplicates',skipped);
 ELSE
   SELECT * INTO credit FROM reconciliation_credits WHERE id=(p_detail->>'creditId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Credit not found'; END IF;
   reason:=trim(p_detail->>'reason');
   IF p_kind='match' THEN
     IF credit.excluded_reason IS NOT NULL OR (p_detail->>'confirmed') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Confirm an eligible credit'; END IF;
     SELECT * INTO sale FROM transactions WHERE id=(p_detail->>'saleId')::uuid FOR UPDATE;
     IF NOT FOUND OR sale.type<>'sale' OR sale.payment_mode<>'online' OR sale.amount<=0
       OR sale.amount::bigint*100<>credit.amount_paise OR abs((sale.created_at AT TIME ZONE 'Asia/Kolkata')::date-credit.business_date)>1 THEN
       RAISE EXCEPTION 'Match requires equal positive online sale and credit within one day'; END IF;
     INSERT INTO reconciliation_links(credit_id,sale_id,matched_by) VALUES(credit.id,sale.id,p_actor);
     detail:=jsonb_build_object('creditId',credit.id,'saleId',sale.id,'amountPaise',credit.amount_paise);
   ELSIF p_kind='unmatch' THEN
     IF coalesce(length(reason),0) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Enter reason'; END IF;
     SELECT t.* INTO sale FROM reconciliation_links l JOIN transactions t ON t.id=l.sale_id WHERE l.credit_id=credit.id FOR UPDATE OF t;
     IF NOT FOUND THEN RAISE EXCEPTION 'No active match'; END IF;
     DELETE FROM reconciliation_links WHERE credit_id=credit.id;
     detail:=jsonb_build_object('creditId',credit.id,'saleId',sale.id,'amountPaise',credit.amount_paise,'reason',reason);
   ELSIF p_kind='exclude' THEN
     IF coalesce(length(reason),0) NOT BETWEEN 3 AND 200 OR credit.excluded_reason IS NOT NULL OR EXISTS(SELECT 1 FROM reconciliation_links WHERE credit_id=credit.id) THEN RAISE EXCEPTION 'Cannot exclude this credit'; END IF;
     UPDATE reconciliation_credits SET excluded_reason=reason WHERE id=credit.id;
     detail:=jsonb_build_object('creditId',credit.id,'reason',reason);
   ELSIF p_kind='restore' THEN
     IF coalesce(length(reason),0) NOT BETWEEN 3 AND 200 OR credit.excluded_reason IS NULL THEN RAISE EXCEPTION 'Cannot restore this credit'; END IF;
     UPDATE reconciliation_credits SET excluded_reason=NULL WHERE id=credit.id;
     detail:=jsonb_build_object('creditId',credit.id,'reason',reason);
   ELSE RAISE EXCEPTION 'Unknown reconciliation action'; END IF;
 END IF;
 INSERT INTO reconciliation_events(id,kind,actor_id,fingerprint,detail) VALUES(p_id,p_kind,p_actor,fp,detail);
 RETURN detail;
END $$;
