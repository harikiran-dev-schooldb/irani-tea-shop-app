ALTER TABLE transactions ADD COLUMN stock_receipt boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE transactions ADD CONSTRAINT stock_receipt_expense_only CHECK (NOT stock_receipt OR (type='expense' AND amount>0 AND order_id IS NULL));
--> statement-breakpoint
ALTER TABLE order_items ADD COLUMN recipe_cost_paise bigint;
--> statement-breakpoint
ALTER TABLE order_items ADD CONSTRAINT order_recipe_cost_nonnegative CHECK (recipe_cost_paise IS NULL OR recipe_cost_paise>=0);
--> statement-breakpoint
CREATE TABLE stock_expense_receipts (
 id uuid PRIMARY KEY REFERENCES transactions(id) ON DELETE RESTRICT,
 actor_id text NOT NULL,
 fingerprint text NOT NULL,
 supplier text NOT NULL,
 invoice_reference text NOT NULL DEFAULT '',
 lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array'),
 attachment_base64 text,
 attachment_mime text,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((attachment_base64 IS NULL AND attachment_mime IS NULL) OR
  (attachment_base64 IS NOT NULL AND length(attachment_base64)<=700000 AND attachment_mime IN ('application/pdf','image/jpeg','image/png')))
);
--> statement-breakpoint
CREATE INDEX stock_expense_receipts_created_idx ON stock_expense_receipts(created_at);
--> statement-breakpoint
CREATE FUNCTION protect_linked_stock_expense() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.stock_receipt THEN RAISE EXCEPTION 'Linked stock expenses cannot be edited or deleted independently'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER protect_linked_stock_expense_trigger BEFORE UPDATE OR DELETE ON transactions FOR EACH ROW EXECUTE FUNCTION protect_linked_stock_expense();
--> statement-breakpoint
CREATE FUNCTION record_stock_expense(p_id uuid,p_actor text,p_fingerprint text,p_supplier text,p_invoice text,p_mode text,p_lines jsonb,p_attachment text,p_mime text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
 old_receipt stock_expense_receipts%ROWTYPE;
 item ingredients%ROWTYPE;
 line jsonb;
 qty integer;
 cost integer;
 total bigint:=0;
 item_id uuid;
 details jsonb:='[]'::jsonb;
BEGIN
 IF p_mode NOT IN ('cash','online') OR jsonb_typeof(p_lines)<>'array' OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 30 OR length(trim(p_supplier)) NOT BETWEEN 1 AND 120 OR length(p_invoice)>120 THEN
  RAISE EXCEPTION 'Invalid stock receipt';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO old_receipt FROM stock_expense_receipts WHERE id=p_id;
 IF FOUND THEN
  IF old_receipt.actor_id<>p_actor OR old_receipt.fingerprint<>p_fingerprint THEN RAISE EXCEPTION 'Receipt ID already used'; END IF;
  RETURN p_id;
 END IF;
 IF (SELECT count(DISTINCT value->>'ingredientId') FROM jsonb_array_elements(p_lines))<>jsonb_array_length(p_lines) THEN RAISE EXCEPTION 'Combine duplicate stock lines'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(p_lines) ORDER BY value->>'ingredientId' LOOP
  item_id:=(line->>'ingredientId')::uuid;
  qty:=(line->>'quantity')::integer;
  cost:=(line->>'costPaise')::integer;
  IF qty IS NULL OR cost IS NULL OR qty NOT BETWEEN 1 AND 1000000 OR cost NOT BETWEEN 1 AND 200000000 THEN RAISE EXCEPTION 'Invalid quantity or cost'; END IF;
  SELECT * INTO item FROM ingredients WHERE id=item_id FOR UPDATE;
  IF NOT FOUND OR item.batch_tracked THEN RAISE EXCEPTION 'Unknown or batch-tracked ingredient; use batch receipts'; END IF;
  UPDATE ingredients SET stock_qty=stock_qty+qty,unit_cost_paise=round((stock_qty::numeric*unit_cost_paise+cost)/(stock_qty::numeric+qty))::integer WHERE id=item_id;
  INSERT INTO ingredient_purchases(ingredient_id,quantity,total_cost_paise,supplier,note) VALUES(item_id,qty,cost,p_supplier,'Linked expense '||p_id::text);
  INSERT INTO ingredient_movements(ingredient_id,quantity_change,unit_cost_paise,reason,note) VALUES(item_id,qty,round(cost::numeric/qty)::integer,'purchase','Linked expense '||p_id::text);
  details:=details||jsonb_build_array(jsonb_build_object('ingredientId',item_id,'name',item.name,'unit',item.unit,'quantity',qty,'costPaise',cost));
  total:=total+cost;
 END LOOP;
 IF total%100<>0 OR total>200000000 THEN RAISE EXCEPTION 'Receipt total must be whole rupees and at most 2000000 rupees'; END IF;
 INSERT INTO transactions(id,type,category,amount,note,payment_mode,stock_receipt) VALUES(p_id,'expense','Stock purchase',total/100,p_supplier||case when p_invoice='' then '' else ' · '||p_invoice end,p_mode,true);
 INSERT INTO stock_expense_receipts(id,actor_id,fingerprint,supplier,invoice_reference,lines,attachment_base64,attachment_mime) VALUES(p_id,p_actor,p_fingerprint,p_supplier,p_invoice,details,p_attachment,p_mime);
 INSERT INTO staff_audit(actor_id,action,target_id) VALUES(p_actor,'stock-expense',p_id::text);
 RETURN p_id;
END;
$$;
