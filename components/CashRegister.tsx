"use client";
import {useAuth} from "@clerk/nextjs";
import {useEffect,useState,useRef,type FormEvent} from "react";
import {RefreshCw,Download} from "lucide-react";
import {businessDateKey} from "@/lib/monthly-report";
import {parseClosingPaise,type AccountingClosing} from "@/lib/accounting";
import {denominations,countedPaise,type CashEntry} from "@/lib/cash-register";
import type {ShopView} from "@/lib/shop-navigation";
const money=(n:number)=>(n/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
const input=(n:number)=>(n/100).toFixed(2);
type Register={date:string;entries:CashEntry[];totals:{received:number;paid:number;movement:number};closing:AccountingClosing|null;previous:AccountingClosing|null};
function Drawer({data,save,busy}:{data:Register;save:(p:Record<string,unknown>)=>Promise<void>;busy:boolean}){
 const [opening,setOpening]=useState(data.closing?input(data.closing.openingPaise):"");
 const [actual,setActual]=useState(data.closing?input(data.closing.actualPaise):"");
 const [mode,setMode]=useState<"manual"|"count">("manual"),[counts,setCounts]=useState<Record<string,string>>({});
 const [reviewed,setReviewed]=useState(false),[error,setError]=useState("");
 let expected:number|null=null,actualPaise:number|null=null;
 try{expected=parseClosingPaise(opening)+data.totals.movement;}catch{}
 try{actualPaise=mode==="count"?countedPaise(counts):parseClosingPaise(actual);}catch{}
 const difference=actualPaise!==null&&expected!==null?actualPaise-expected:null;
 const stale=data.closing&&data.closing.cashMovementPaise!==data.totals.movement;
 async function submit(e:FormEvent){e.preventDefault();setError("");if(!reviewed||expected===null||actualPaise===null)return;try{await save({date:data.date,opening,actual:input(actualPaise),reviewed,previewMovementPaise:data.totals.movement});}catch(e){setError(e instanceof Error?e.message:"Could not save closing.");}}
 return <section className="biz-panel"><div className="biz-panel-title"><h3>Drawer reconciliation</h3><small>{stale?"Movements changed — recount and reclose":data.closing?"Saved closing":"Not closed"}</small></div>
 <form className="biz-form" style={{padding:16}} onSubmit={submit}>
 <label className="biz-field"><span>Opening cash (₹)</span><input inputMode="decimal" value={opening} required disabled={busy} onChange={e=>{setOpening(e.target.value);setReviewed(false);}}/></label>
 {data.previous&&!data.closing&&<button type="button" className="secondary" disabled={busy} onClick={()=>{setOpening(input(data.previous!.actualPaise));setReviewed(false);}}>Use previous day counted cash ({money(data.previous.actualPaise)})</button>}
 <p className="monthly-note">Confirm the actual opening float; cash removed overnight changes this amount.</p>
 <div className="button-pair"><button type="button" className={mode==="manual"?"primary":"secondary"} disabled={busy} onClick={()=>{setMode("manual");setReviewed(false);}}>Enter total</button><button type="button" className={mode==="count"?"primary":"secondary"} disabled={busy} onClick={()=>{setMode("count");setReviewed(false);}}>Count notes & coins</button></div>
 {mode==="manual"?<label className="biz-field"><span>Actual drawer cash (₹)</span><input inputMode="decimal" value={actual} required disabled={busy} onChange={e=>{setActual(e.target.value);setReviewed(false);}}/></label>:<><div className="biz-stat-grid">{denominations.map(d=><label key={d} className="biz-field"><span>₹{d} × count</span><input inputMode="numeric" pattern="[0-9]{0,6}" value={counts[d]??""} placeholder="0" disabled={busy} onChange={e=>{setCounts(c=>({...c,[d]:e.target.value}));setReviewed(false);}}/></label>)}</div><p className="monthly-note">For other denominations or fractional rupees, use Enter total.</p></>}
 <div className="biz-stat-grid">{[["Expected cash",expected],["Actual cash",actualPaise],["Short / excess",difference]].map(([label,n])=><article className="biz-stat" key={String(label)}><span>{label}</span><strong>{n===null?"—":money(Number(n))}</strong></article>)}</div>
 <label><input type="checkbox" required checked={reviewed} disabled={busy} onChange={e=>setReviewed(e.target.checked)}/> I counted the drawer and reviewed recorded cash movements.</label>
 {error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy||!reviewed||difference===null}>{busy?"Saving…":data.closing?"Update closing":"Close register"}</button>
 </form>{data.closing&&<p className="monthly-note" style={{padding:12}}>Saved: opening {money(data.closing.openingPaise)} · expected {money(data.closing.expectedPaise)} · counted {money(data.closing.actualPaise)} · difference {money(data.closing.differencePaise)}.</p>}</section>;
}
export default function CashRegister({onNavigate}:{onNavigate:(v:ShopView)=>void}){
 const {getToken}=useAuth(),today=businessDateKey(new Date());
 const [date,setDate]=useState(today),[rev,setRev]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [result,setResult]=useState<{date:string;rev:number;data?:Register;error?:string}|null>(null);
 const saving=useRef(false);
 useEffect(()=>{const controller=new AbortController();async function load(){try{const token=await getToken(),response=await fetch("/api/shop/cash-register?date="+encodeURIComponent(date),{cache:"no-store",signal:controller.signal,headers:token?{Authorization:"Bearer "+token}:undefined});const body=await response.json() as Register & {error?:string};if(!response.ok)throw Error(body.error||"Register unavailable.");if(!controller.signal.aborted)setResult({date,rev,data:body});}catch(e){if(!controller.signal.aborted)setResult({date,rev,error:e instanceof Error?e.message:"Register unavailable."});}}void load();return()=>controller.abort();},[date,rev,getToken]);
 const state=result?.date===date&&result.rev===rev?result:null,data=state?.data;
 async function save(payload:Record<string,unknown>){if(saving.current)return;saving.current=true;setBusy(true);setMessage("");try{const token=await getToken(),response=await fetch("/api/shop/accounting",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(payload)});const body=await response.json() as {error?:string};if(!response.ok)throw Error(body.error||"Closing not confirmed.");setMessage("Cash closing saved in integrated accounting.");setRev(x=>x+1);}finally{saving.current=false;setBusy(false);}}
 function download(){if(!data)return;const cell=(v:string)=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"';const rows=data.entries.map(e=>[cell(e.recordedAt),cell(e.kind),cell(e.description),cell(e.note),e.amountPaise>=0?input(e.amountPaise):"",e.amountPaise<0?input(-e.amountPaise):""].join(","));const url=URL.createObjectURL(new Blob(["\uFEFF"+["Recorded at,Type,Description,Note,Cash in INR,Cash out INR",...rows].join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="cash-register-"+date+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="page-content biz-workspace"><header className="biz-heading"><div><p className="eyebrow">Daily operations</p><h2>Cash register</h2><p>Physical cash only. Sales, refunds and cash payments sync from their original records.</p></div><div className="button-pair"><button className="secondary" disabled={busy} onClick={()=>{setMessage("");setRev(x=>x+1);}}><RefreshCw size={16}/> Refresh</button><button className="primary" disabled={!data||busy} onClick={download}><Download size={16}/> CSV</button></div></header>
 <div className="report-toolbar"><label><span>Business date (IST)</span><input type="date" min="2000-01-01" max={today} value={date} disabled={busy} onChange={e=>{if(e.target.value&&e.target.value<=today){setDate(e.target.value);setMessage("");}}}/></label></div>
 <div className="button-pair">{([["storefront","Counter sale"],["expenses","Record expense"],["finance","Owner cash in / out"],["accounting","Closing history"]] as const).map(([v,label])=><button key={v} className="secondary" disabled={busy} onClick={()=>onNavigate(v)}>{label}</button>)}</div>
 {message&&<p role="status">{message}</p>}{!data&&<p className="panel" style={{padding:16}} role={state?.error?"alert":"status"}>{state?.error??"Loading cash ledger…"}</p>}
 {data&&<><div className="biz-stat-grid">{[["Cash received",data.totals.received],["Cash paid out",data.totals.paid],["Net cash movement",data.totals.movement]].map(([label,n])=><article className="biz-stat" key={String(label)}><span>{label}</span><strong>{money(Number(n))}</strong></article>)}</div>
 <Drawer key={date+":"+rev} data={data} save={save} busy={busy}/>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Cash movement journal</h3><small>{data.entries.length} entries · recorded time in IST</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr>{["Recorded at","Type","Description","Note","Cash in","Cash out"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{data.entries.map(e=><tr key={e.kind+":"+e.id}><td>{new Date(e.recordedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{e.kind}</td><td>{e.description}</td><td>{e.note||"—"}</td><td>{e.amountPaise>=0?money(e.amountPaise):"—"}</td><td>{e.amountPaise<0?money(-e.amountPaise):"—"}</td></tr>)}{!data.entries.length&&<tr><td colSpan={6}>No recorded cash movements.</td></tr>}</tbody></table></div></section><p className="monthly-note">Online and UPI payments are excluded. Record cash changes in the original sales, expenses, finance or staff module. Closing shares the existing owner accounting record; it does not lock later transactions.</p></>}
 </div>;
}
