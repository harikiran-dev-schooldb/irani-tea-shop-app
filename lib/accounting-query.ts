import {sql} from "drizzle-orm";
import type {AccountingKey} from "./accounting";
const definitions=[
 ["cashSales","sale","cash"],["onlineSales","sale","online"],["cashExpenses","expense","cash"],["onlineExpenses","expense","online"],["cashStockPurchases","stock-purchase","cash"],["onlineStockPurchases","stock-purchase","online"],
 ["cashInvestments","investment","cash"],["onlineInvestments","investment","online"],["cashWithdrawals","withdrawal","cash"],["onlineWithdrawals","withdrawal","online"],
 ["cashSuppliers","supplier","cash"],["onlineSuppliers","supplier","online"],["cashSalaries","salary","cash"],["onlineSalaries","salary","online"],["cashAdvances","advance","cash"],["onlineAdvances","advance","online"],["cogs","cogs","noncash"],["wastage","wastage","noncash"],
] as const satisfies readonly (readonly [AccountingKey,string,string])[];
/** Half-open IST range. All calculations use exact integer paise. */
export function accountingDailyQuery(first:string,next:string){
 const start=new Date(first+"T00:00:00+05:30").toISOString(),end=new Date(next+"T00:00:00+05:30").toISOString();
 const cols=sql.join(definitions.map(([name,kind,mode])=>sql`coalesce(sum(amount) filter(where kind=${kind} and mode=${mode}),0)::bigint as ${sql.identifier(name)}`),sql`, `);
 return sql`
  with ledger as (
   select (created_at at time zone 'Asia/Kolkata')::date as day,case when stock_receipt then 'stock-purchase' else type::text end as kind,case when payment_mode='online' then 'online' else 'cash' end as mode,amount::bigint*100 as amount from transactions
    where created_at>=${start}::timestamptz and created_at<${end}::timestamptz
   union all select business_date,kind,payment_mode,amount_paise::bigint from capital_movements where business_date>=${first}::date and business_date<${next}::date
   union all select business_date,'supplier',payment_mode,amount_paise::bigint from supplier_payments where business_date>=${first}::date and business_date<${next}::date
   union all select business_date,kind,payment_mode,amount_paise::bigint from staff_payroll where business_date>=${first}::date and business_date<${next}::date
   union all select (created_at at time zone 'Asia/Kolkata')::date,case when reason='consumption' then 'cogs' else 'wastage' end,'noncash',-quantity_change::bigint*unit_cost_paise
    from ingredient_movements where reason in ('consumption','wastage','correction-out') and created_at>=${start}::timestamptz and created_at<${end}::timestamptz
  )
  select to_char(day,'YYYY-MM-DD') as date,${cols} from ledger group by day order by day
 `;
}
/** Recompute against one statement snapshot. Reject a stale cash preview. */
export function closeAccountingQuery(input:{date:string;next:string;openingPaise:number;actualPaise:number;previewMovementPaise:number;actorId:string}){
 const {date,next,openingPaise,actualPaise,previewMovementPaise,actorId}=input;
 return sql`
 with daily as (${accountingDailyQuery(date,next)}), calculated as (
 select coalesce(sum("cashSales"-"cashExpenses"-"cashStockPurchases"+"cashInvestments"-"cashWithdrawals"-"cashSuppliers"-"cashSalaries"-"cashAdvances"),0)::bigint as movement from daily
 ), saved as (
 insert into accounting_closings(business_date,opening_paise,cash_movement_paise,expected_paise,actual_paise,difference_paise,recorded_by,closed_at)
 select ${date}::date,${openingPaise}::bigint,movement,${openingPaise}::bigint+movement,${actualPaise}::bigint,${actualPaise}::bigint-${openingPaise}::bigint-movement,${actorId},now() from calculated where movement=${previewMovementPaise}::bigint
 on conflict(business_date) do update set opening_paise=excluded.opening_paise,cash_movement_paise=excluded.cash_movement_paise,expected_paise=excluded.expected_paise,actual_paise=excluded.actual_paise,difference_paise=excluded.difference_paise,recorded_by=excluded.recorded_by,closed_at=excluded.closed_at
 returning business_date
 ), audited as (
 insert into staff_audit(actor_id,action,target_id) select ${actorId},'accounting-close',business_date::text from saved
 )
 select business_date from saved
 `;
}
