import {NextResponse} from "next/server";
import {authorizeShopRequest} from "@/lib/shop-auth";
import {businessDateKey} from "@/lib/monthly-report";
import {addDays} from "@/lib/smart-business";
import {smartReport} from "@/lib/smart-business-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 const auth=await authorizeShopRequest(request);if(auth instanceof NextResponse)return auth;
 if(auth.role==="cashier")return NextResponse.json({error:"Manager access required."},{status:403,headers});
 const today=businessDateKey(new Date()),date=new URL(request.url).searchParams.get("date")??addDays(today,-1);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<addDays(today,-90)||date>=today||!Number.isFinite(Date.parse(date+"T00:00:00Z"))||addDays(date,0)!==date)return NextResponse.json({error:"Choose a completed business date within 90 days."},{status:400,headers});
 try{return NextResponse.json(await smartReport(date,today),{headers});}catch(e){console.error("Smart business report failed",e);return NextResponse.json({error:"Business intelligence unavailable. Check migration and retry."},{status:503,headers});}
}
