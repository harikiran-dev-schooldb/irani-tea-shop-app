
import {NextResponse} from "next/server";
import {sql} from "drizzle-orm";
import {createHash} from "node:crypto";
import {z} from "zod";
import {getDb} from "@/db";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {businessSnapshot} from "@/lib/business-automation";
export const runtime="nodejs";export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
const line=z.object({name:z.string().trim().min(1).max(80),unit:z.enum(["ml","g","pcs"]),quantity:z.number().int().min(0).max(1000000),unitCostPaise:z.number().int().min(0).max(200000000),reorderAt:z.number().int().min(0).max(1000000)}).refine(x=>!x.quantity||x.unitCostPaise>0);
const requestSchema=z.discriminatedUnion("kind",[
 z.object({id:z.string().uuid(),kind:z.literal("stock"),payload:z.array(line).min(1).max(100)}),
 z.object({id:z.string().uuid(),kind:z.literal("recipe"),payload:z.object({menuId:z.string().uuid(),lines:z.array(z.object({ingredientId:z.string().uuid(),quantity:z.number().int().min(1).max(100000)})).min(1).max(50)})}),
 z.object({id:z.string().uuid(),kind:z.literal("supplier"),payload:z.object({name:z.string().trim().min(1).max(120),note:z.string().trim().max(300)})})
]);
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role==="cashier")return reply({error:"Manager access required."},403);
 try{const db=getDb(),[stock,menu,recipes,suppliers]=await Promise.all([
 db.execute(sql`select id,name,unit,stock_qty as "stockQty",unit_cost_paise as "unitCostPaise",batch_tracked as "batchTracked" from ingredients order by name`),
 db.execute(sql`select id,name,price from menu_items order by name`),
 db.execute(sql`select menu_item_id as "menuItemId",ingredient_id as "ingredientId",quantity from recipe_ingredients`),
 db.execute(sql`select id,name,note from shop_supplier_directory order by name`)
 ]);
 let automation=null;if(auth.role==="owner"){const run=await db.execute(sql`select business_date::text as date,generated_at as "generatedAt",snapshot from business_automation_runs order by business_date desc limit 1`);automation={latest:run.rows[0]??null,live:await businessSnapshot(businessDateKey(new Date())),aiConfigured:process.env.BUSINESS_AI_ENABLED==="true"&&!!process.env.AI_GATEWAY_MODEL&&!!(process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN),paymentAutoEnabled:process.env.PAYTM_AUTO_RECHECK_ENABLED==="true"};}
 return reply({stock:stock.rows,menu:menu.rows,recipes:recipes.rows,suppliers:suppliers.rows,automation});
 }catch(e){console.error("business setup unavailable",e instanceof Error?e.name:"error");return reply({error:"Business setup unavailable. Verify migration 0021."},503);}
}
export async function POST(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;if(auth.role!=="owner")return reply({error:"Owner access required to initialize stock and recipes."},403);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 try{const raw=await request.text();if(raw.length>100000)return reply({error:"Setup too large."},413);const p=requestSchema.parse(JSON.parse(raw));const fingerprint=createHash("sha256").update(JSON.stringify(p)).digest("hex");
 await getDb().execute(sql`select apply_business_setup(${p.id}::uuid,${auth.userId},${fingerprint},${p.kind},${JSON.stringify(p.payload)}::jsonb)`);return reply({saved:true,id:p.id});
 }catch(e){console.error("business setup not confirmed",e instanceof Error?e.name:"error");return reply({error:"Setup not confirmed. Review existing items or recipes and retry using the original reference."},409);}
}
