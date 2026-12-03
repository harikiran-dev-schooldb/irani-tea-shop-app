CREATE TABLE purchase_orders (
 id uuid PRIMARY KEY, supplier text NOT NULL, status text DEFAULT 'draft' NOT NULL,
 expected_on date, note text DEFAULT '' NOT NULL, created_by text NOT NULL,
 created_at timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT po_status_valid CHECK(status IN ('draft','issued','partial','received','cancelled')),
 CONSTRAINT po_supplier_valid CHECK(length(trim(supplier)) BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE INDEX purchase_orders_status_idx ON purchase_orders(status);
--> statement-breakpoint
CREATE TABLE purchase_order_lines (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE restrict,
 ingredient_id uuid NOT NULL REFERENCES ingredients(id) ON DELETE restrict,
 ordered_qty integer NOT NULL, received_qty integer DEFAULT 0 NOT NULL, estimated_cost_paise integer NOT NULL,
 CONSTRAINT po_line_quantity_valid CHECK(ordered_qty BETWEEN 1 AND 1000000 AND received_qty BETWEEN 0 AND ordered_qty),
 CONSTRAINT po_line_cost_valid CHECK(estimated_cost_paise BETWEEN 0 AND 2000000000)

);
--> statement-breakpoint
CREATE UNIQUE INDEX po_line_ingredient_unique ON purchase_order_lines(order_id,ingredient_id);
--> statement-breakpoint
CREATE TABLE purchase_order_events (
 id uuid PRIMARY KEY, order_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE restrict,
 kind text NOT NULL, actor_id text NOT NULL, detail jsonb NOT NULL, created_at timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX purchase_order_events_order_idx ON purchase_order_events(order_id);
--> statement-breakpoint
CREATE TABLE purchase_order_receipts (
 id uuid PRIMARY KEY REFERENCES ingredient_purchases(id) ON DELETE restrict,
 line_id uuid NOT NULL REFERENCES purchase_order_lines(id) ON DELETE restrict,
 quantity integer NOT NULL, actual_cost_paise integer NOT NULL,
 payable_registered boolean NOT NULL, created_at timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT po_receipt_valid CHECK(quantity>0 AND actual_cost_paise>0)
);
--> statement-breakpoint
CREATE INDEX purchase_order_receipts_line_idx ON purchase_order_receipts(line_id);
--> statement-breakpoint
CREATE FUNCTION irani_purchase_order_action(p_request uuid,p_order uuid,p_kind text,p_actor text,p_detail jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE po purchase_orders%ROWTYPE; prior purchase_order_events%ROWTYPE; line purchase_order_lines%ROWTYPE;
 item ingredients%ROWTYPE; entry jsonb; qty integer; cost integer; label text; expiry date; due date;
 credit boolean; today date:=(now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 -- Serialize retries, including creation before the header exists.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,7152026));
 SELECT * INTO prior FROM purchase_order_events WHERE id=p_request;
 IF FOUND THEN
   IF prior.order_id<>p_order OR prior.kind<>p_kind OR prior.actor_id<>p_actor OR prior.detail<>p_detail THEN RAISE EXCEPTION 'Request ID already used'; END IF;
   RETURN;
 END IF;
 IF p_kind='create' THEN
   IF p_order<>p_request OR coalesce(length(trim(p_detail->>'supplier')),0) NOT BETWEEN 1 AND 120
      OR jsonb_typeof(p_detail->'lines') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid purchase order'; END IF;
   IF jsonb_array_length(p_detail->'lines') NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Select 1 to 20 ingredients'; END IF;
   INSERT INTO purchase_orders(id,supplier,expected_on,note,created_by)
   VALUES(p_order,trim(p_detail->>'supplier'),nullif(p_detail->>'expectedOn','')::date,coalesce(p_detail->>'note',''),p_actor);
   FOR entry IN SELECT value FROM jsonb_array_elements(p_detail->'lines') LOOP
     INSERT INTO purchase_order_lines(id,order_id,ingredient_id,ordered_qty,estimated_cost_paise)
     VALUES((entry->>'id')::uuid,p_order,(entry->>'ingredientId')::uuid,(entry->>'quantity')::int,(entry->>'estimatedCostPaise')::int);
   END LOOP;
 ELSE
   SELECT * INTO po FROM purchase_orders WHERE id=p_order FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
   IF p_kind='issue' THEN
     IF po.status<>'draft' OR (p_detail->>'confirmed') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Only confirmed draft orders can be issued'; END IF;
     UPDATE purchase_orders SET status='issued' WHERE id=p_order;
   ELSIF p_kind='cancel' THEN
     IF po.status NOT IN ('draft','issued','partial') OR coalesce(length(trim(p_detail->>'reason')),0)<3 THEN RAISE EXCEPTION 'Cannot cancel order'; END IF;
     UPDATE purchase_orders SET status='cancelled' WHERE id=p_order;
   ELSIF p_kind='receive' THEN
     IF po.status NOT IN ('issued','partial') THEN RAISE EXCEPTION 'Issue the order before receiving stock'; END IF;
     SELECT * INTO line FROM purchase_order_lines WHERE id=(p_detail->>'lineId')::uuid AND order_id=p_order FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Order line not found'; END IF;
     qty:=(p_detail->>'quantity')::int;cost:=(p_detail->>'actualCostPaise')::int;
     label:=trim(p_detail->>'label');expiry:=nullif(p_detail->>'expiry','')::date;
     due:=nullif(p_detail->>'dueDate','')::date;credit:=(p_detail->>'registerPayable')::boolean;
     IF qty IS NULL OR qty<=0 OR qty>line.ordered_qty-line.received_qty OR cost IS NULL OR cost NOT BETWEEN 1 AND 2000000000
        OR coalesce(length(label),0) NOT BETWEEN 1 AND 80 OR expiry<today OR credit IS NULL OR due<today OR (NOT credit AND due IS NOT NULL)
        OR (p_detail->>'confirmed') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Invalid receipt'; END IF;
     SELECT * INTO item FROM ingredients WHERE id=line.ingredient_id FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Ingredient not found'; END IF;
     IF EXISTS(SELECT 1 FROM ingredient_purchases WHERE id=p_request) THEN RAISE EXCEPTION 'Purchase ID already used'; END IF;
     IF item.batch_tracked THEN
       PERFORM irani_batch_action(p_request,item.id,'receive',p_actor,jsonb_build_object('label',label,'quantity',qty,'totalCostPaise',cost,'expiry',expiry,'supplier',po.supplier));
     ELSE
       IF expiry IS NOT NULL THEN RAISE EXCEPTION 'Enable batch tracking before recording expiry'; END IF;
       INSERT INTO ingredient_purchases(id,ingredient_id,quantity,total_cost_paise,supplier,note)
       VALUES(p_request,item.id,qty,cost,po.supplier,label);
       UPDATE ingredients SET stock_qty=stock_qty+qty,unit_cost_paise=round((stock_qty::numeric*unit_cost_paise+cost)/(stock_qty+qty))::integer WHERE id=item.id;
       INSERT INTO ingredient_movements(ingredient_id,quantity_change,unit_cost_paise,reason,note)
       VALUES(item.id,qty,round(cost::numeric/qty)::integer,'purchase','PO receipt '||label);
     END IF;
     IF credit THEN
       INSERT INTO supplier_invoices(purchase_id,supplier,amount_paise,invoice_date,due_date,reference,recorded_by)
       VALUES(p_request,po.supplier,cost,today,due,coalesce(p_detail->>'reference',''),p_actor);
     END IF;
     INSERT INTO purchase_order_receipts(id,line_id,quantity,actual_cost_paise,payable_registered)
     VALUES(p_request,line.id,qty,cost,credit);
     UPDATE purchase_order_lines SET received_qty=received_qty+qty WHERE id=line.id;
     UPDATE purchase_orders SET status=CASE WHEN EXISTS(SELECT 1 FROM purchase_order_lines WHERE order_id=p_order AND received_qty<ordered_qty) THEN 'partial' ELSE 'received' END WHERE id=p_order;
   ELSE RAISE EXCEPTION 'Unknown purchase order action'; END IF;
 END IF;
 INSERT INTO purchase_order_events(id,order_id,kind,actor_id,detail) VALUES(p_request,p_order,p_kind,p_actor,p_detail);
END $$;
