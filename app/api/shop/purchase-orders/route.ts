import {sql} from "drizzle-orm";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {isUuid} from "@/lib/pos-checkout";
import {validDate,parsePaise} from "@/lib/finance";
import {businessDateKey} from "@/lib/monthly-report";
import {validExpiry} from "@/lib/batch-inventory";
import {validQuantity} from "@/lib/purchase-orders";
import {readPurchaseOrders} from "@/lib/purchase-orders-server";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const txt=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
function id(v:unknown){if(!isUuid(v))throw Error("Invalid record ID.");return v;}
function optionalDate(v:unknown){return v===""||v===null||v===undefined?null:validDate(v);}
async function owner(request:Request){const a=await authorizeShopRequest(request);if(a instanceof NextResponse)return a;return a.role==="owner"?a:fail("Owner access required.",403);}
export async function GET(request:Request){const a=await owner(request);if(a instanceof NextResponse)return a;try{return NextResponse.json(await readPurchaseOrders(),{headers});}catch(e){console.error("Purchase order read failed",e);return fail("Purchase orders unavailable. Check migration 0015.",503);}}
export async function POST(request:Request){
 const a=await owner(request);if(a instanceof NextResponse)return a;
 let requestId:string,orderId:string,kind:string,detail:Record<string,unknown>;
 try{
 const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid request.");const p=raw as Record<string,unknown>;
 requestId=id(p.id);kind=txt(p.kind,20);orderId=kind==="create"?requestId:id(p.orderId);
 const today=businessDateKey(new Date());
 if(kind==="create"){
 const supplier=txt(p.supplier,120),expectedOn=optionalDate(p.expectedOn);
 if(!supplier||!Array.isArray(p.lines)||p.lines.length<1||p.lines.length>20||expectedOn&&expectedOn<today)return fail("Choose supplier, expected date and 1–20 ingredients.");
 const lines=p.lines.map((l:unknown)=>{if(!l||typeof l!=="object"||Array.isArray(l))throw Error("Invalid line.");const line=l as Record<string,unknown>;return {id:id(line.id),ingredientId:id(line.ingredientId),quantity:validQuantity(line.quantity),estimatedCostPaise:line.estimatedCost===""||line.estimatedCost==="0"||line.estimatedCost==="0.00"?0:parsePaise(line.estimatedCost)};});
 if(new Set(lines.map(l=>l.ingredientId)).size!==lines.length||new Set(lines.map(l=>l.id)).size!==lines.length)return fail("Each ingredient must appear once.");
 detail={supplier,expectedOn,note:txt(p.note,300),lines};
 }else if(kind==="issue"){if(p.confirmed!==true)return fail("Confirm issue of this order.");detail={confirmed:true};}
 else if(kind==="cancel"){const reason=txt(p.reason,200);if(reason.length<3)return fail("Enter cancellation reason.");detail={reason};}
 else if(kind==="receive"){
 const label=txt(p.label,80),dueDate=optionalDate(p.dueDate),registerPayable=p.registerPayable===true;
 if(!label||p.confirmed!==true||typeof p.registerPayable!=="boolean"||dueDate&&(!registerPayable||dueDate<today))return fail("Confirm actual stock and valid invoice details.");
 detail={lineId:id(p.lineId),quantity:validQuantity(p.quantity),actualCostPaise:parsePaise(p.actualCost),label,expiry:validExpiry(p.expiry,today),registerPayable,dueDate,reference:txt(p.reference,100),confirmed:true};
 }else return fail("Unknown operation.");
 }catch(e){return fail(e instanceof Error?e.message:"Invalid purchase order.");}
 try{await getDb().execute(sql`select irani_purchase_order_action(${requestId}::uuid,${orderId}::uuid,${kind},${a.userId},${JSON.stringify(detail)}::jsonb)`);return NextResponse.json({ok:true,orderId},{headers});}
 catch(e){console.error("Purchase order action not confirmed",e);return fail("Action not confirmed. Review order status and activity before retrying the same request.",409);}
}
