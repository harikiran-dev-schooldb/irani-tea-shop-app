
import {NextResponse} from "next/server";
import {sql} from "drizzle-orm";
import {createHash} from "node:crypto";
import {z} from "zod";
import {getDb} from "@/db";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {attachmentLimit,receiptTotal,validId} from "@/lib/operations-upgrade";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers});
const schema=z.object({id:z.string().uuid(),supplier:z.string().trim().min(1).max(120),invoice:z.string().trim().max(120).default(""),mode:z.enum(["cash","online"]),lines:z.array(z.object({ingredientId:z.string().uuid(),quantity:z.number().int(),costPaise:z.number().int()})).min(1).max(30),attachment:z.object({mime:z.enum(["application/pdf","image/jpeg","image/png"]),base64:z.string().max(700000)}).optional()});
function validAttachment(a:{mime:string;base64:string}){
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(a.base64))return false;
 const b=Buffer.from(a.base64,"base64");if(!b.length||b.length>attachmentLimit||b.toString("base64")!==a.base64)return false;
 return a.mime==="application/pdf"?b.subarray(0,5).toString()==="%PDF-":a.mime==="image/jpeg"?b.subarray(0,3).equals(Buffer.from([255,216,255])):b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
}
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role==="cashier")return reply({error:"Manager access required."},403);
 try{
  const db=getDb(),id=new URL(request.url).searchParams.get("attachment");
  if(id){if(!validId(id))return reply({error:"Invalid receipt."},400);const row=(await db.execute(sql`select attachment_base64,attachment_mime from stock_expense_receipts where id=${id}::uuid`)).rows[0];
   if(!row?.attachment_base64)return reply({error:"Attachment not found."},404);
   const mime=String(row.attachment_mime);const ext=mime==="application/pdf"?"pdf":mime==="image/jpeg"?"jpg":"png";
   return new Response(new Uint8Array(Buffer.from(String(row.attachment_base64),"base64")),{headers:{...headers,"Content-Type":mime,"Content-Disposition":'attachment; filename="invoice-'+id+'.'+ext+'"',"X-Content-Type-Options":"nosniff"}});
  }
  const [ingredients,receipts]=await Promise.all([db.execute(sql`select id,name,unit,stock_qty as "stockQty",batch_tracked as "batchTracked" from ingredients order by name`),db.execute(sql`select r.id,r.supplier,r.invoice_reference as invoice,r.lines,r.created_at as "createdAt",r.attachment_base64 is not null as "hasAttachment",t.amount,t.payment_mode as mode from stock_expense_receipts r join transactions t using(id) order by r.created_at desc limit 100`)]);
  return reply({ingredients:ingredients.rows,receipts:receipts.rows});
 }catch(e){console.error("stock expense read",e instanceof Error?e.name:"error");return reply({error:"Stock expense service unavailable. Verify migration 0020."},503);}
}
export async function POST(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role==="cashier")return reply({error:"Manager access required."},403);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 let p:z.infer<typeof schema>;
 try{const raw=await request.text();if(raw.length>750000)return reply({error:"Receipt too large."},413);p=schema.parse(JSON.parse(raw));receiptTotal(p.lines);if(p.attachment&&!validAttachment(p.attachment))throw Error("Attach a valid PDF, JPEG or PNG up to 500 KB.");}catch(e){return reply({error:e instanceof Error?e.message:"Invalid receipt."},400);}
 const fingerprint=createHash("sha256").update(JSON.stringify({...p,lines:[...p.lines].sort((a,b)=>a.ingredientId.localeCompare(b.ingredientId))})).digest("hex");
 try{await getDb().execute(sql`select record_stock_expense(${p.id}::uuid,${auth.userId},${fingerprint},${p.supplier},${p.invoice},${p.mode},${JSON.stringify(p.lines)}::jsonb,${p.attachment?.base64??null},${p.attachment?.mime??null})`);return reply({id:p.id,saved:true});}
 catch(e){console.error("stock expense save",e instanceof Error?e.name:"error");return reply({error:"Receipt not confirmed. Keep the same receipt and retry; check stock, batch tracking and migration status."},409);}
}
