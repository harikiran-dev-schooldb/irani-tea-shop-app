import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { capitalMovements, supplierInvoices, supplierPayments, ingredientPurchases, ingredients } from "@/db/schema";
import { authorizeShopRequest } from "@/lib/shop-auth";
import { businessDateKey, monthBounds, monthKey } from "@/lib/monthly-report";
import { parsePaise,validDate } from "@/lib/finance";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const failure=(error:string,status=400)=>NextResponse.json({error},{status,headers});
const uuid=(value:unknown)=>{if(typeof value!=="string"||!/^\p{ASCII}+$/u.test(value)||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))throw new Error("Invalid record identifier.");return value;};
const text=(value:unknown,max=240)=>typeof value==="string"?value.trim().slice(0,max):"";
const mode=(value:unknown)=>{if(value!=="cash"&&value!=="online")throw new Error("Choose cash or online.");return value;};
const date=(value:unknown)=>{const d=validDate(value);if(d>businessDateKey(new Date()))throw new Error("Payment or capital date cannot be in the future.");return d;};
async function owner(request:Request){
 const identity=await authorizeShopRequest(request);
 if(identity instanceof NextResponse)return identity;
 if(!identity.isOwner)return failure("Finance is owner-only. Configure SHOP_OWNER_USER_IDS or verified SHOP_OWNER_EMAILS on the server.",403);
 return identity;
}
export async function GET(request:Request){
 const identity=await owner(request);if(identity instanceof NextResponse)return identity;
 const month=new URL(request.url).searchParams.get("month")??monthKey(new Date());
 let bounds:ReturnType<typeof monthBounds>;
 try{bounds=monthBounds(month);}catch{return failure("Choose a valid month.");}
 try{
   const db=getDb();
   const [capital,invoices,payments,purchases]=await Promise.all([
     db.select().from(capitalMovements).where(and(gte(capitalMovements.businessDate,bounds.firstDay),lt(capitalMovements.businessDate,bounds.nextDay))).orderBy(desc(capitalMovements.businessDate),desc(capitalMovements.createdAt)),
     db.select().from(supplierInvoices).orderBy(desc(supplierInvoices.invoiceDate),desc(supplierInvoices.createdAt)),
     db.select().from(supplierPayments).where(and(gte(supplierPayments.businessDate,bounds.firstDay),lt(supplierPayments.businessDate,bounds.nextDay))).orderBy(desc(supplierPayments.businessDate),desc(supplierPayments.createdAt)),
     db.select({id:ingredientPurchases.id,supplier:ingredientPurchases.supplier,ingredient:ingredients.name,totalCostPaise:ingredientPurchases.totalCostPaise,createdAt:ingredientPurchases.createdAt}).from(ingredientPurchases).innerJoin(ingredients,eq(ingredients.id,ingredientPurchases.ingredientId)).leftJoin(supplierInvoices,eq(supplierInvoices.purchaseId,ingredientPurchases.id)).where(and(isNull(supplierInvoices.id),sql`${ingredientPurchases.totalCostPaise}>0`)).orderBy(desc(ingredientPurchases.createdAt)).limit(200),
   ]);
   return NextResponse.json({month,capital,invoices,payments,purchases},{headers});
 }catch(error){console.error("Finance read failed",error);return failure("Finance unavailable. Apply migration 0005 and retry.",503);}
}
export async function POST(request:Request){
 const identity=await owner(request);if(identity instanceof NextResponse)return identity;
 let payload:Record<string,unknown>;
 try{const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))return failure("Invalid finance entry.");payload=raw as Record<string,unknown>;}catch{return failure("Invalid finance entry.");}
 const db=getDb();
 try{
   const kind=payload.kind;
   if(kind==="capital"){
     const id=uuid(payload.id),amountPaise=parsePaise(payload.amount),paymentMode=mode(payload.paymentMode),businessDate=date(payload.businessDate),note=text(payload.note);
     const movement=payload.movement;
     if(movement!=="investment"&&movement!=="withdrawal")return failure("Choose investment or withdrawal.");
     if(!note)return failure("Enter a description for the capital movement.");
     await db.insert(capitalMovements).values({id,kind:movement,amountPaise,paymentMode,businessDate,note,recordedBy:identity.userId}).onConflictDoNothing({target:capitalMovements.id});
     const [existing]=await db.select().from(capitalMovements).where(eq(capitalMovements.id,id));
     if(!existing||existing.kind!==movement||existing.amountPaise!==amountPaise||existing.paymentMode!==paymentMode||existing.businessDate!==businessDate||existing.note!==note||existing.recordedBy!==identity.userId)return failure("Request ID already used for a different entry.",409);
   }else if(kind==="invoice"){
     const purchaseId=uuid(payload.purchaseId),reference=text(payload.reference,100);
     const [purchase]=await db.select().from(ingredientPurchases).where(eq(ingredientPurchases.id,purchaseId));
     if(!purchase||purchase.totalCostPaise<=0)return failure("Purchase not found or amount invalid.");
     const invoiceDate=businessDateKey(purchase.createdAt);
     const dueDate=payload.dueDate?validDate(payload.dueDate):null;
     if(dueDate&&dueDate<invoiceDate)return failure("Due date cannot precede the purchase date.");
     const supplier=text(payload.supplier,120)||purchase.supplier.trim();
     if(!supplier)return failure("Enter the supplier name.");
     await db.insert(supplierInvoices).values({purchaseId,supplier,amountPaise:purchase.totalCostPaise,invoiceDate,dueDate,reference,recordedBy:identity.userId}).onConflictDoNothing({target:supplierInvoices.purchaseId});
     const [existing]=await db.select().from(supplierInvoices).where(eq(supplierInvoices.purchaseId,purchaseId));
     if(!existing||existing.supplier!==supplier||existing.dueDate!==dueDate||existing.reference!==reference)return failure("This purchase already has a registered invoice.",409);
   }else if(kind==="payment"){
     const id=uuid(payload.id),invoiceId=uuid(payload.invoiceId),amountPaise=parsePaise(payload.amount),paymentMode=mode(payload.paymentMode),businessDate=date(payload.businessDate),note=text(payload.note);
     const same=(entry:typeof supplierPayments.$inferSelect)=>entry.invoiceId===invoiceId&&entry.amountPaise===amountPaise&&entry.paymentMode===paymentMode&&entry.businessDate===businessDate&&entry.note===note&&entry.recordedBy===identity.userId;
     const [prior]=await db.select().from(supplierPayments).where(eq(supplierPayments.id,id));
     if(prior)return same(prior)?NextResponse.json({ok:true},{headers}):failure("Request ID already used.",409);
     // One SQL statement: a row-locked, conditional update and the payment
     // insert either both commit or both roll back. Concurrent retries with
     // the same UUID cannot increase paid_paise twice.
     try{
       await db.execute(sql`
         WITH updated AS (
           UPDATE supplier_invoices SET paid_paise=paid_paise+${amountPaise}
           WHERE id=${invoiceId}::uuid AND invoice_date<=${businessDate}::date
           AND amount_paise-paid_paise>=${amountPaise}
           RETURNING id
         )
         INSERT INTO supplier_payments (id,invoice_id,amount_paise,payment_mode,business_date,note,recorded_by)
         SELECT ${id}::uuid,id,${amountPaise},${paymentMode},${businessDate}::date,${note},${identity.userId} FROM updated
       `);
     }catch(error){
       const [retry]=await db.select().from(supplierPayments).where(eq(supplierPayments.id,id));
       if(!retry||!same(retry))throw error;
     }
     const [recorded]=await db.select().from(supplierPayments).where(eq(supplierPayments.id,id));
     if(!recorded)return failure("Payment exceeds outstanding amount, invoice is missing, or date precedes the invoice.",409);
     if(!same(recorded))return failure("Request ID already used.",409);
   }else return failure("Unknown finance operation.");
   return NextResponse.json({ok:true},{headers});
 }catch(error){
   if(error instanceof Error&&/^(Enter |Choose |Invalid record|Payment or capital)/.test(error.message))return failure(error.message);
   console.error("Finance write failed",error);
   return failure("Could not confirm the entry. Retry the same form without changing values to avoid duplicates.",503);
 }
}
