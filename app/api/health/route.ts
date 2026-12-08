
import {NextResponse} from "next/server";
import {sql} from "drizzle-orm";
import {getDb} from "@/db";
import {setupMigration} from "@/lib/business-setup";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(){
 const headers={"Cache-Control":"no-store"};
 try{
 const r=await getDb().execute(sql`select coalesce((select max(created_at) from drizzle.__drizzle_migrations),0)>=${setupMigration} as migrated,to_regclass('public.stock_expense_receipts') is not null as receipts,exists(select 1 from information_schema.columns where table_schema='public' and table_name='order_items' and column_name='recipe_cost_paise') as costs,exists(select 1 from information_schema.columns where table_schema='public' and table_name='transactions' and column_name='stock_receipt') as linked,to_regclass('public.customer_accounts') is not null as accounts,to_regclass('public.business_setup_requests') is not null and to_regclass('public.business_automation_runs') is not null and to_regclass('public.business_ai_usage') is not null and to_regclass('public.shop_supplier_directory') is not null as setup`);
 const row=r.rows[0],ok=!!row&&row.migrated===true&&row.receipts===true&&row.costs===true&&row.linked===true&&row.accounts===true&&row.setup===true;
 return NextResponse.json({ok},{status:ok?200:503,headers});
 }catch{return NextResponse.json({ok:false},{status:503,headers});}
}
