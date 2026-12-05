import {signPaytm,verifyPaytm} from "@/lib/paytm-checksum";
export type PaytmConfig={mid:string;key:string;posId:string;clientId:string;mode:"staging"|"production";origin:string};
export function paytmConfig():PaytmConfig|null{
 if(process.env.PAYTM_DQR_ENABLED!=="true")return null;
 const mode=process.env.PAYTM_DQR_MODE,mid=process.env.PAYTM_MID??"",key=process.env.PAYTM_MERCHANT_KEY??"",posId=process.env.PAYTM_POS_ID??"",clientId=process.env.PAYTM_CLIENT_ID??"";
 if(mode!=="staging"&&mode!=="production"||mode==="production"&&process.env.PAYTM_LIVE_APPROVED!=="true"||! /^[A-Za-z0-9]{1,64}$/.test(mid)||Buffer.byteLength(key)!==16||! /^[A-Za-z0-9_-]{1,50}$/.test(posId)||clientId&&!/^[A-Za-z0-9]{3}$/.test(clientId))return null;
 return {mid,key,posId,clientId,mode,origin:mode==="production"?"https://secure.paytmpayments.com":"https://securestage.paytmpayments.com"};
}
export async function paytmRequest(c:PaytmConfig,path:"/paymentservices/qr/create"|"/v3/order/status",body:Record<string,unknown>){
 const head={...(c.clientId?{clientId:c.clientId}:{}),...(path==="/paymentservices/qr/create"?{version:"v1",channelId:"WEB"}:{}),signature:signPaytm(JSON.stringify(body),c.key)};
 const r=await fetch(c.origin+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({head,body}),signal:AbortSignal.timeout(10000),redirect:"error",cache:"no-store"});
 if(!r.ok)throw Error("Paytm request unavailable");
 const raw=await r.text();if(raw.length>600000)throw Error("Paytm response too large");
 const v=JSON.parse(raw) as {body?:Record<string,unknown>;head?:{signature?:unknown}};
 if(!v.body||!verifyPaytm(JSON.stringify(v.body),c.key,v.head?.signature))throw Error("Unverified Paytm response");
 return v.body;
}
export function validQrImage(v:unknown){
 if(typeof v!=="string"||v.length>400000||! /^[A-Za-z0-9+/]+={0,2}$/.test(v))return null;
 const bytes=Buffer.from(v,"base64");return bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?v:null;
}
