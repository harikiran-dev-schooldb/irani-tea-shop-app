ALTER TABLE ingredients ADD COLUMN batch_tracked boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE TABLE ingredient_batches (
 id uuid PRIMARY KEY, ingredient_id uuid NOT NULL REFERENCES ingredients(id) ON DELETE restrict,
 label text NOT NULL, received_on date NOT NULL, expires_on date,
 received_qty integer NOT NULL, remaining_qty integer NOT NULL, unit_cost_paise integer NOT NULL,
 created_at timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT ingredient_batch_quantities CHECK(received_qty>0 AND remaining_qty>=0 AND remaining_qty<=received_qty AND unit_cost_paise>=0)
);
--> statement-breakpoint
CREATE INDEX ingredient_batches_ingredient_idx ON ingredient_batches(ingredient_id);
--> statement-breakpoint
CREATE TABLE ingredient_batch_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),ingredient_id uuid NOT NULL REFERENCES ingredients(id) ON DELETE restrict,
 batch_id uuid REFERENCES ingredient_batches(id) ON DELETE restrict,kind text NOT NULL,quantity integer NOT NULL,
 actor_id text NOT NULL,detail jsonb NOT NULL,created_at timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX ingredient_batch_events_ingredient_idx ON ingredient_batch_events(ingredient_id);
--> statement-breakpoint
-- All ingredient stock writers, including legacy POS and loyalty, pass this lock-protected guard.
CREATE FUNCTION irani_guard_batch_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE physical bigint; needed integer; part record; used integer; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 IF OLD.batch_tracked AND NOT NEW.batch_tracked THEN RAISE EXCEPTION 'Batch tracking cannot be disabled'; END IF;
 IF NOT NEW.batch_tracked THEN RETURN NEW; END IF;
 SELECT coalesce(sum(remaining_qty),0) INTO physical FROM ingredient_batches WHERE ingredient_id=OLD.id;
 -- Explicit receipt, enrollment or disposal has already changed the batch balances in this transaction.
 IF physical=NEW.stock_qty THEN RETURN NEW; END IF;
 IF NOT OLD.batch_tracked OR physical<>OLD.stock_qty OR NEW.stock_qty>OLD.stock_qty OR NEW.stock_qty<0 THEN
   RAISE EXCEPTION 'Use batch inventory for tracked ingredient receipts and adjustments';
 END IF;
 needed:=OLD.stock_qty-NEW.stock_qty;
 FOR part IN SELECT id,remaining_qty FROM ingredient_batches WHERE ingredient_id=OLD.id AND remaining_qty>0 AND (expires_on IS NULL OR expires_on>=today)
   ORDER BY expires_on NULLS LAST,received_on,created_at,id FOR UPDATE
 LOOP
   EXIT WHEN needed=0;
   used:=least(needed,part.remaining_qty);
   UPDATE ingredient_batches SET remaining_qty=remaining_qty-used WHERE id=part.id;
   INSERT INTO ingredient_batch_events(ingredient_id,batch_id,kind,quantity,actor_id,detail)
     VALUES(OLD.id,part.id,'issue',used,'system','{}'::jsonb);
   needed:=needed-used;
 END LOOP;
 IF needed<>0 THEN RAISE EXCEPTION 'Insufficient non-expired batch stock'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER irani_batch_stock_guard BEFORE UPDATE OF stock_qty,batch_tracked ON ingredients
FOR EACH ROW EXECUTE FUNCTION irani_guard_batch_stock();
--> statement-breakpoint
-- Every explicit write locks the parent ingredient before touching its batches.
CREATE FUNCTION irani_batch_action(p_id uuid,p_ingredient uuid,p_kind text,p_actor text,p_detail jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE item ingredients%ROWTYPE; prior ingredient_batch_events%ROWTYPE; lot ingredient_batches%ROWTYPE;
 qty integer; cost integer; unitcost integer; label text; expiry date; batch uuid;
 today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 SELECT * INTO item FROM ingredients WHERE id=p_ingredient FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ingredient not found'; END IF;
 SELECT * INTO prior FROM ingredient_batch_events WHERE id=p_id;
 IF FOUND THEN
   IF prior.ingredient_id<>p_ingredient OR prior.kind<>p_kind OR prior.actor_id<>p_actor OR prior.detail<>p_detail THEN RAISE EXCEPTION 'Request ID already used'; END IF;
   RETURN;
 END IF;
 IF p_kind='enable' THEN
   IF item.batch_tracked THEN RAISE EXCEPTION 'Already tracking batches'; END IF;
   label:=p_detail->>'label'; expiry:=nullif(p_detail->>'expiry','')::date; qty:=item.stock_qty;
   IF item.stock_qty>0 AND (p_detail->>'confirmed') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Verify physical opening stock first'; END IF;
   IF qty>0 THEN
     INSERT INTO ingredient_batches(id,ingredient_id,label,received_on,expires_on,received_qty,remaining_qty,unit_cost_paise)
     VALUES(p_id,p_ingredient,label,today,expiry,qty,qty,item.unit_cost_paise);
     batch:=p_id;
   END IF;
   UPDATE ingredients SET batch_tracked=true WHERE id=p_ingredient;
 ELSIF p_kind='receive' THEN
   IF NOT item.batch_tracked THEN RAISE EXCEPTION 'Enable batch tracking first'; END IF;
   qty:=(p_detail->>'quantity')::integer; cost:=(p_detail->>'totalCostPaise')::integer; expiry:=nullif(p_detail->>'expiry','')::date;label:=p_detail->>'label';
   IF qty IS NULL OR qty<=0 OR qty>1000000 OR cost IS NULL OR cost<=0 OR expiry<today OR label IS NULL OR length(label)=0 THEN RAISE EXCEPTION 'Invalid batch receipt'; END IF;
   unitcost:=round(cost::numeric/qty)::integer;
   INSERT INTO ingredient_batches(id,ingredient_id,label,received_on,expires_on,received_qty,remaining_qty,unit_cost_paise)
   VALUES(p_id,p_ingredient,label,today,expiry,qty,qty,unitcost);
   batch:=p_id;
   INSERT INTO ingredient_purchases(id,ingredient_id,quantity,total_cost_paise,supplier,note) VALUES(p_id,p_ingredient,qty,cost,coalesce(p_detail->>'supplier',''),label);
   UPDATE ingredients SET stock_qty=stock_qty+qty,unit_cost_paise=round((stock_qty::numeric*unit_cost_paise+cost)/(stock_qty+qty))::integer WHERE id=p_ingredient;
   INSERT INTO ingredient_movements(ingredient_id,quantity_change,unit_cost_paise,reason,note) VALUES(p_ingredient,qty,unitcost,'purchase','Batch '||label);
 ELSIF p_kind='dispose' THEN
   IF NOT item.batch_tracked THEN RAISE EXCEPTION 'Enable batch tracking first'; END IF;
   batch:=(p_detail->>'batchId')::uuid;qty:=(p_detail->>'quantity')::integer;
   SELECT * INTO lot FROM ingredient_batches WHERE id=batch AND ingredient_id=p_ingredient FOR UPDATE;
   IF NOT FOUND OR qty IS NULL OR qty<=0 OR qty>lot.remaining_qty OR coalesce(length(p_detail->>'note'),0)<3 THEN RAISE EXCEPTION 'Invalid batch disposal'; END IF;
   UPDATE ingredient_batches SET remaining_qty=remaining_qty-qty WHERE id=batch;
   UPDATE ingredients SET stock_qty=stock_qty-qty WHERE id=p_ingredient;
   INSERT INTO ingredient_movements(ingredient_id,quantity_change,unit_cost_paise,reason,note) VALUES(p_ingredient,-qty,item.unit_cost_paise,'wastage','Batch '||lot.label||': '||(p_detail->>'note'));
 ELSE RAISE EXCEPTION 'Unknown batch action'; END IF;
 INSERT INTO ingredient_batch_events(id,ingredient_id,batch_id,kind,quantity,actor_id,detail) VALUES(p_id,p_ingredient,batch,p_kind,qty,p_actor,p_detail);
END $$;
