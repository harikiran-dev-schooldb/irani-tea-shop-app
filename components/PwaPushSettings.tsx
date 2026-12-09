"use client";
import {useCallback,useEffect,useState} from "react";
import {useAuth} from "@clerk/nextjs";
import {applicationServerKey} from "@/lib/pwa-push-client";
type Settings={configured:boolean;publicKey:string|null;enabled?:boolean;orders?:boolean;daily?:boolean;stock?:boolean};
export default function PwaPushSettings(){
 const {getToken}=useAuth();
 const [config,setConfig]=useState<Settings|null>(null),[enabled,setEnabled]=useState(false),[orders,setOrders]=useState(true),[daily,setDaily]=useState(true),[stock,setStock]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[supported,setSupported]=useState<boolean|null>(null);
 const request=useCallback(async(body?:object)=>{
  const token=await getToken();if(!token)throw Error("Sign in again.");
  const r=await fetch("/api/shop/push",{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json() as Settings & {error?:string};if(!r.ok)throw Error(data.error||"Notification request failed.");return data;
 },[getToken]);
 useEffect(()=>{let live=true;async function load(){
  const canUse="serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
  if(live)setSupported(canUse);if(!canUse)return;
  try{const cfg=await request() as Settings;const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();
   const state=sub&&cfg.configured?await request({action:"status",endpoint:sub.endpoint}) as Settings:null;
   if(live){setConfig(cfg);setEnabled(!!state?.enabled);setOrders(state?.orders??true);setDaily(state?.daily??true);setStock(state?.stock??true);}
  }catch(e){if(live)setMessage(e instanceof Error?e.message:"Notification settings unavailable.");}
 }void load();return()=>{live=false;};},[request]);
 async function change(action:"enable"|"disable"|"test"){
  if(busy)return;setBusy(true);setMessage("");
  try{
   if(action==="enable"){if(!config?.publicKey)throw Error("Push delivery is not configured.");
    if(await Notification.requestPermission()!=="granted")throw Error("Allow notifications in device settings first.");
   }
   const reg=await navigator.serviceWorker.getRegistration();if(!reg?.active)throw Error("Reload the app once to activate its service worker.");
   let sub=await reg.pushManager.getSubscription();
   if(action==="enable"){
    const key=applicationServerKey(config!.publicKey!);
    if(sub){const previous=sub.options.applicationServerKey;if(!previous||new Uint8Array(previous).join(",")!==key.join(",")){await sub.unsubscribe();sub=null;}}
    sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    await request({action,endpoint:sub.endpoint,orders,daily,stock});setEnabled(true);setMessage("Notifications enabled on this device.");
   }else if(action==="disable"){
    if(sub){const endpoint=sub.endpoint;await sub.unsubscribe();setEnabled(false);await request({action,endpoint});}
    setEnabled(false);setMessage("Notifications disabled on this device.");
   }else{
    if(!sub)throw Error("Enable notifications first.");
    await request({action,endpoint:sub.endpoint});setMessage("Push provider accepted the test. Check your device notification centre.");
   }
  }catch(e){setMessage(e instanceof Error?e.message:"Notification request failed.");}finally{setBusy(false);}
 }
 return <section className="biz-panel"><div className="biz-panel-title"><h3>Device push notifications</h3><small>{enabled?"Enabled on this device":"Opt in per device"}</small></div>
 <p>Receive private business alerts in your installed PWA. Customer details and amounts stay inside the signed-in app.</p>
 {supported===false?<p>Push is unavailable in this browser. On iPhone or iPad, add Irani Tea to the Home Screen, open it there, then enable notifications.</p>:<>
 {config&&!config.configured&&<p>Server push delivery is not configured yet.</p>}
 <div className="biz-form-grid"><label><input type="checkbox" checked={orders} disabled={busy} onChange={e=>setOrders(e.target.checked)}/> New online orders and confirmed payments</label><label><input type="checkbox" checked={daily} disabled={busy} onChange={e=>setDaily(e.target.checked)}/> Daily summary and cash closing</label><label><input type="checkbox" checked={stock} disabled={busy} onChange={e=>setStock(e.target.checked)}/> Low-stock alert (at most once per business day)</label></div>
 <div className="biz-form-grid"><button type="button" className="primary" disabled={busy||!supported||!config?.configured} onClick={()=>void change("enable")}>{enabled?"Save preferences":"Enable notifications"}</button><button type="button" className="secondary" disabled={busy||!enabled} onClick={()=>void change("test")}>Send test notification</button><button type="button" className="secondary" disabled={busy||!supported} onClick={()=>void change("disable")}>Disable this device</button></div></>}
 {message&&<p role="status" className="monthly-note">{message}</p>}</section>;
}
