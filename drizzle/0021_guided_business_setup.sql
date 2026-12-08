CREATE TABLE business_setup_requests (
 id uuid PRIMARY KEY, actor_id text NOT NULL, fingerprint text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('stock','recipe','supplier')),
 created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE shop_supplier_directory (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX shop_supplier_directory_name_idx ON shop_supplier_directory(lower(trim(name)));
--> statement-breakpoint
CREATE TABLE business_automation_runs (
 business_date date PRIMARY KEY, snapshot jsonb NOT NULL, generated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE business_ai_usage (
 business_date date NOT NULL, actor_id text NOT NULL, requests integer NOT NULL CHECK(requests BETWEEN 1 AND 20),
 PRIMARY KEY(business_date,actor_id)
);
--> statement-breakpoint
CREATE FUNCTION apply_business_setup(p_id uuid,p_actor text,p_fingerprint text,p_kind text,p_payload jsonb)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE existing business_setup_requests%ROWTYPE; line jsonb; item_id uuid; menu_id uuid; qty integer; cost integer; threshold integer; item_name text; item_unit text; saved_qty integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO existing FROM business_setup_requests WHERE id=p_id;
 IF FOUND THEN
  IF existing.actor_id<>p_actor OR existing.fingerprint<>p_fingerprint OR existing.kind<>p_kind THEN RAISE EXCEPTION 'Setup reference already used'; END IF;
  RETURN p_id;
 END IF;
 IF p_kind='stock' THEN
  IF jsonb_typeof(p_payload)<>'array' OR jsonb_array_length(p_payload) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid stock catalogue'; END IF;
  LOCK TABLE ingredients IN SHARE ROW EXCLUSIVE MODE;
  FOR line IN SELECT value FROM jsonb_array_elements(p_payload) LOOP
   item_name:=trim(line->>'name'); item_unit:=line->>'unit'; qty:=(line->>'quantity')::integer; cost:=(line->>'unitCostPaise')::integer; threshold:=(line->>'reorderAt')::integer;
   IF item_name IS NULL OR length(item_name) NOT BETWEEN 1 AND 80 OR item_unit IS NULL OR item_unit NOT IN ('ml','g','pcs') OR qty IS NULL OR qty NOT BETWEEN 0 AND 1000000 OR cost IS NULL OR cost NOT BETWEEN 0 AND 200000000 OR threshold IS NULL OR threshold NOT BETWEEN 0 AND 1000000 OR (qty>0 AND cost=0) THEN RAISE EXCEPTION 'Invalid stock opening'; END IF;
   IF EXISTS(SELECT 1 FROM ingredients WHERE lower(trim(name))=lower(item_name)) THEN RAISE EXCEPTION 'Ingredient already exists; use inventory to adjust'; END IF;
   INSERT INTO ingredients(name,unit,stock_qty,unit_cost_paise,reorder_at) VALUES(item_name,item_unit,qty,cost,threshold) RETURNING id INTO item_id;
   IF qty>0 THEN INSERT INTO ingredient_movements(ingredient_id,quantity_change,unit_cost_paise,reason,note) VALUES(item_id,qty,cost,'correction-in','Opening stock setup '||p_id::text); END IF;
  END LOOP;
 ELSIF p_kind='recipe' THEN
  menu_id:=(p_payload->>'menuId')::uuid;
  IF NOT EXISTS(SELECT 1 FROM menu_items WHERE id=menu_id) OR jsonb_typeof(p_payload->'lines')<>'array' OR jsonb_array_length(p_payload->'lines') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Invalid recipe'; END IF;
  LOCK TABLE recipe_ingredients IN SHARE ROW EXCLUSIVE MODE;
  FOR line IN SELECT value FROM jsonb_array_elements(p_payload->'lines') LOOP
   item_id:=(line->>'ingredientId')::uuid; qty:=(line->>'quantity')::integer;
   IF item_id IS NULL OR qty IS NULL OR qty NOT BETWEEN 1 AND 100000 OR NOT EXISTS(SELECT 1 FROM ingredients WHERE id=item_id) THEN RAISE EXCEPTION 'Invalid recipe line'; END IF;
   SELECT quantity INTO saved_qty FROM recipe_ingredients WHERE menu_item_id=menu_id AND ingredient_id=item_id;
   IF FOUND THEN
    IF saved_qty<>qty THEN RAISE EXCEPTION 'Existing recipe differs; edit in Inventory'; END IF;
   ELSE INSERT INTO recipe_ingredients(menu_item_id,ingredient_id,quantity) VALUES(menu_id,item_id,qty); END IF;
  END LOOP;
 ELSIF p_kind='supplier' THEN
  item_name:=trim(p_payload->>'name');
  IF item_name IS NULL OR length(item_name) NOT BETWEEN 1 AND 120 OR length(coalesce(p_payload->>'note',''))>300 THEN RAISE EXCEPTION 'Invalid supplier'; END IF;
  INSERT INTO shop_supplier_directory(name,note) VALUES(item_name,coalesce(p_payload->>'note',''));
 ELSE RAISE EXCEPTION 'Unknown setup action'; END IF;
 INSERT INTO business_setup_requests(id,actor_id,fingerprint,kind) VALUES(p_id,p_actor,p_fingerprint,p_kind);
 INSERT INTO staff_audit(actor_id,action,target_id) VALUES(p_actor,'business-setup-'||p_kind,p_id::text);
 RETURN p_id;
END;
$$;
