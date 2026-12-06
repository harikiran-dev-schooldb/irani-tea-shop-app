import { NextRequest, NextResponse } from "next/server";
import { SHOP_GOOGLE_ORIGIN,TICKET_COOKIE,COOKIE_OPTIONS,googleConfig,ticketSchema,unseal } from "@/lib/shop-google";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest){
 const config=googleConfig();
 if(!config||request.nextUrl.origin!==SHOP_GOOGLE_ORIGIN||request.headers.get("origin")!==SHOP_GOOGLE_ORIGIN)return NextResponse.json({error:"Google sign-in unavailable."},{status:403,headers:{"Cache-Control":"no-store"}});
 const ticket=ticketSchema.safeParse(unseal(request.cookies.get(TICKET_COOKIE)?.value,config.signingSecret,"ticket"));
 const response=ticket.success&&ticket.data.expires>Date.now()?NextResponse.json({token:ticket.data.ticket}):NextResponse.json({error:"Google sign-in expired. Try again."},{status:401});
 response.cookies.set(TICKET_COOKIE,"",{...COOKIE_OPTIONS,maxAge:0});
 response.headers.set("Cache-Control","no-store");
 response.headers.set("Referrer-Policy","no-referrer");
 return response;
}
