import {desc,sql} from "drizzle-orm";
import {NextResponse} from "next/server";
import {getDb} from "@/db";
import {ingredients,ingredientBatches,ingredientBatchEvents} from "@/db/schema";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {validExpiry} from "@/lib/batch-inventory";
import {isUuid} from "@/lib/pos-checkout";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});
async function read(){
 const db=getDb();
 const [items,batches,events]=await Promise.all([db.select({id:ingredients.id,name:ingredients.name,unit:ingredients.unit,stockQty:ingredients.stockQty,reorderAt:ingredients.reorderAt,batchTracked:ingredients.batchTracked}).from(ingredients).orderBy(ingredients.name),db.select().from(ingredientBatches).where(sql`${ingredientBatches.remainingQty}>0`).orderBy(ingredientBatches.expiresOn,ingredientBatches.receivedOn),db.select({id:ingredientBatchEvents.id,ingredientId:ingredientBatchEvents.ingredientId,batchId:ingredientBatchEvents.batchId,kind:ingredientBatchEvents.kind,quantity:ingredientBatchEvents.quantity,createdAt:ingredientBatchEvents.createdAt}).from(ingredientBatchEvents).orderBy(desc(ingredientBatchEvents.createdAt)).limit(100)]);
 return {today:businessDateKey(new Date()),ingredients:items,batches,events};
}
export async function GET(request:Request){const a=await authorizeShopRequest(request);if(a instanceof NextResponse)return a;if(a.role==="cashier")return fail("Manager access required.",403);try{return NextResponse.json(await read(),{headers});}catch(e){console.error("Batch inventory read failed",e);return fail("Batch inventory unavailable. Check migration 0014.",503);}}
const txt=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
function qty(v:unknown){const n=Number(v);if(!Number.isSafeInteger(n)||n<=0||n>1000000)throw Error("Quantity must be a positive whole number, at most 1,000,000.");return n;}
export async function POST(request:Request){
 const a=await authorizeShopRequest(request);if(a instanceof NextResponse)return a;if(a.role==="cashier")return fail("Manager access required.",403);
 let id:string,ingredientId:string,kind:string,detail:Record<string,unknown>;
 try{const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Invalid request.");const p=raw as Record<string,unknown>;if(!isUuid(p.id)||!isUuid(p.ingredientId))return fail("Invalid request ID or ingredient.");id=p.id;ingredientId=p.ingredientId;kind=txt(p.kind,20);const today=businessDateKey(new Date());
 if(kind==="enable"){if(a.role!=="owner")return fail("Owner access required to enroll stock.",403);if(p.confirmed!==true)return fail("Confirm physical stock.");detail={label:txt(p.label,80)||"Opening stock",expiry:validExpiry(p.expiry,today,true),confirmed:true};}
 else if(kind==="receive"){const label=txt(p.label,80),cost=typeof p.totalCost==="string"?p.totalCost.trim():"";if(!label||!/^\d{1,7}(\.\d{1,2})?$/.test(cost))return fail("Enter a batch label and valid total cost.");const [whole,fraction=""]=cost.split(".");const totalCostPaise=Number(whole)*100+Number(fraction.padEnd(2,"0"));if(totalCostPaise<=0)return fail("Cost must be positive.");detail={label,quantity:qty(p.quantity),totalCostPaise,expiry:validExpiry(p.expiry,today),supplier:txt(p.supplier,120)};}
 else if(kind==="dispose"){if(!isUuid(p.batchId)||txt(p.note,200).length<3||p.confirmed!==true)return fail("Select the batch and confirm physical disposal with a reason.");detail={batchId:p.batchId,quantity:qty(p.quantity),note:txt(p.note,200)};}
 else return fail("Unknown action.");
 }catch(e){return fail(e instanceof Error?e.message:"Invalid request.");}
 try{await getDb().execute(sql`select irani_batch_action(${id}::uuid,${ingredientId}::uuid,${kind},${a.userId},${JSON.stringify(detail)}::jsonb)`);return NextResponse.json(await read(),{headers});}
 catch(e){console.error("Batch operation not confirmed",e);return fail("Operation not confirmed. Check stock and recent events; retry the same request if needed.",409);}
}
