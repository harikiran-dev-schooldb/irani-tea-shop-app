import {sql} from "drizzle-orm";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey,monthBounds,monthKey} from "@/lib/monthly-report";
import {addDays} from "@/lib/smart-business";
import {isUuid} from "@/lib/pos-checkout";
import {accountAlias,statementDate,statementReference,type ReconciliationReport,type StatementRow} from "@/lib/reconciliation";
import {reconciliationQuery} from "@/lib/reconciliation-query";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
async function owner(request:Request){const a=await authorizeShopRequest(request);if(a instanceof NextResponse)return a;return a.role==="owner"?a:fail("Owner access required.",403);}
function id(v:unknown){if(!isUuid(v))throw Error("Invalid record ID.");return v;}
export async function GET(request:Request){
 const a=await owner(request);if(a instanceof NextResponse)return a;
 const today=businessDateKey(new Date()),month=new URL(request.url).searchParams.get("month")??monthKey(new Date());
 try{
 const bounds=monthBounds(month);if(month>today.slice(0,7))return fail("Choose a current or past month.");
 const r=(await getDb().execute(reconciliationQuery(bounds.firstDay,bounds.nextDay,addDays(bounds.firstDay,-1),addDays(bounds.nextDay,1)))).rows[0];if(!r)throw Error("Missing report");
 const report:ReconciliationReport={month,today,credits:r.credits as ReconciliationReport["credits"],sales:r.sales as ReconciliationReport["sales"],events:r.events as ReconciliationReport["events"]};
 return NextResponse.json(report,{headers});
 }catch(e){console.error("Reconciliation report failed",e);return fail("Reconciliation unavailable. Verify month and migration 0016.",503);}
}
export async function POST(request:Request){
 const a=await owner(request);if(a instanceof NextResponse)return a;
 let requestId:string,kind:string,detail:Record<string,unknown>;
 try{
 const body=await request.text();if(body.length>150000)return fail("Request exceeds 150 KB.");const raw:unknown=JSON.parse(body);if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid request.");
 const p=raw as Record<string,unknown>,today=businessDateKey(new Date());requestId=id(p.id);kind=typeof p.kind==="string"?p.kind:"";
 if(kind==="import"){
 if(p.confirmed!==true||!Array.isArray(p.rows)||p.rows.length<1||p.rows.length>250)return fail("Confirm 1–250 verified individual credit rows.");
 const rows:StatementRow[]=p.rows.map((x:unknown)=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Invalid row.");const r=x as Record<string,unknown>;const amount=r.amountPaise;if(typeof amount!=="number"||!Number.isSafeInteger(amount)||amount<=0||amount>2000000000)throw Error("Invalid credit amount.");return {date:statementDate(r.date,today),reference:statementReference(r.reference),amountPaise:amount};});
 detail={account:accountAlias(p.account),rows};
 }else if(kind==="match"){if(p.confirmed!==true)return fail("Confirm payment evidence before matching.");detail={creditId:id(p.creditId),saleId:id(p.saleId),confirmed:true};}
 else if(["unmatch","exclude","restore"].includes(kind)){const reason=typeof p.reason==="string"?p.reason.trim().slice(0,200):"";if(reason.length<3)return fail("Enter a reason.");detail={creditId:id(p.creditId),reason};}
 else return fail("Unknown operation.");
 }catch(e){return fail(e instanceof Error?e.message:"Invalid reconciliation request.");}
 try{const r=await getDb().execute(sql`select irani_reconciliation_action(${requestId}::uuid,${kind},${a.userId},${JSON.stringify(detail)}::jsonb) as result`);return NextResponse.json({ok:true,result:r.rows[0]?.result},{headers});}
 catch(e){console.error("Reconciliation operation not confirmed",e instanceof Error?e.name:"Database error");return fail("Action not confirmed. Check duplicate references, exact amount/date, current matches and recent activity before retrying the same request.",409);}
}
