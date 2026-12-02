"use client";
import {useAuth} from "@clerk/nextjs";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {MonthPicker} from "./MonthlyReport";
import {monthKey,monthLabel} from "@/lib/monthly-report";
import type {RefundLookup,RefundHistory,RefundRecord} from "@/lib/refunds";
const money=(n:number)=>n.toLocaleString("en-IN",{style:"currency",currency:"INR"});
const time=(s:string)=>new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});
export default function RefundHub({onRecorded}:{onRecorded:()=>Promise<void>}){
 const {getToken}=useAuth();
 const [month,setMonth]=useState(()=>monthKey(new Date()));
 const [revision,setRevision]=useState(0);
 const [history,setHistory]=useState<{month:string;revision:number;data?:RefundHistory;error?:string}|null>(null);
 const [number,setNumber]=useState("");
 const [lookup,setLookup]=useState<RefundLookup|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const inFlight=useRef(false);
 const request=useCallback(async(url:string,body?:unknown,signal?:AbortSignal)=>{
  const token=await getToken();const response=await fetch(url,{cache:"no-store",signal,method:body?"POST":"GET",headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const value:unknown=await response.json();if(!response.ok){const detail=typeof value==="object"&&value!==null&&"error" in value&&typeof value.error==="string"?value.error:"Request not confirmed.";throw new Error(detail);}return value;
 },[getToken]);
 useEffect(()=>{
 const controller=new AbortController();
 void request("/api/shop/refunds?month="+encodeURIComponent(month),undefined,controller.signal).then(value=>{if(typeof value!=="object"||value===null||!("refunds" in value)||!Array.isArray(value.refunds))throw new Error("Invalid refund history response.");const data=value as RefundHistory;if(!controller.signal.aborted)setHistory({month,revision,data});}).catch(e=>{if(!controller.signal.aborted)setHistory({month,revision,error:e instanceof Error?e.message:"Refund history unavailable."});});
 return()=>controller.abort();
 },[request,month,revision]);
 async function search(event:FormEvent<HTMLFormElement>){
 event.preventDefault();if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");setMessage("");setLookup(null);
 try{setLookup(await request("/api/shop/refunds?orderNo="+encodeURIComponent(number.trim())) as RefundLookup);}catch(e){setError(e instanceof Error?e.message:"Receipt unavailable.");}finally{inFlight.current=false;setBusy(false);}
 }
 async function record(event:FormEvent<HTMLFormElement>){
 event.preventDefault();if(inFlight.current||!lookup||!lookup.eligible||lookup.refund)return;
 const fields=new FormData(event.currentTarget);if(fields.get("confirmed")!=="on")return;
 inFlight.current=true;setBusy(true);setError("");setMessage("");
 try{
 const result=await request("/api/shop/refunds",{orderId:lookup.orderId,amount:lookup.receipt.total,paymentMode:lookup.receipt.paymentMode,reason:fields.get("reason"),reference:fields.get("reference"),restock:fields.get("restock")==="on",confirmed:true}) as {refund:RefundRecord};
 setLookup({...lookup,refund:result.refund,eligible:false});setMessage("Refund recorded. No money was sent by the app.");setRevision(x=>x+1);void onRecorded();
 }catch(e){setError(e instanceof Error?e.message:"Refund not confirmed. Look up this receipt again before retrying.");}
 finally{inFlight.current=false;setBusy(false);}
 }
 const current=history?.month===month&&history.revision===revision?history:null;
 const refunds=current?.data?.refunds??[];
 return <div className="page-content biz-workspace">
 <header className="biz-heading"><div><p className="eyebrow">Owner workspace</p><h2>Bill cancellations and refunds</h2><p>Record a full refund against a confirmed POS receipt without deleting the original bill.</p></div></header>
 <p className="monthly-note">First look up the receipt. Return money only if it has not already been refunded. This screen records a manual refund; it does not initiate a bank or Paytm payment. Prepared drinks and consumed ingredients are never restored to stock here.</p>
 {error&&<p role="alert" className="biz-error">{error}</p>}{message&&<p role="status">{message}</p>}
 <section className="biz-panel"><div className="biz-panel-title"><h3>Find protected receipt</h3></div><form className="biz-form" onSubmit={search} style={{padding:16}}><label className="biz-field"><span>Original receipt number</span><input inputMode="numeric" pattern="[0-9]+" value={number} onChange={e=>{setNumber(e.target.value);setLookup(null);}} required disabled={busy}/></label><button type="submit" className="primary" disabled={busy}>Look up receipt</button></form></section>
 {lookup&&<section className="biz-panel"><div className="biz-panel-title"><h3>Receipt #{lookup.receipt.orderNo}</h3><small>{time(lookup.receipt.createdAt)} · {lookup.receipt.paymentMode==="cash"?"Cash":"UPI / Online"}</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Item</th><th>Quantity</th><th>Value</th></tr></thead><tbody>{lookup.receipt.items.map((item,i)=><tr key={i}><td>{item.name}</td><td>{item.quantity}</td><td>{money(item.price*item.quantity)}</td></tr>)}</tbody></table></div><p style={{padding:16}}><strong>Full refund amount: {money(lookup.receipt.total)}</strong></p>
 {lookup.refund?<p className="monthly-note" role="status">Already refunded: {money(lookup.refund.amount)} on {time(lookup.refund.createdAt)}. Do not pay again. {lookup.refund.restocked?"Packaged stock returned.":"No stock returned."}</p>:!lookup.eligible?<p role="alert" className="biz-error">This receipt is not eligible. Check the original sale with the owner.</p>:<form key={lookup.orderId} className="biz-form" style={{padding:16}} onSubmit={record}>
 <label className="biz-field"><span>Reason for full refund</span><input name="reason" minLength={3} maxLength={240} required disabled={busy}/></label>
 <label className="biz-field"><span>{lookup.receipt.paymentMode==="online"?"Actual UPI refund reference (required)":"Reference (optional)"}</span><input name="reference" maxLength={120} required={lookup.receipt.paymentMode==="online"} disabled={busy}/></label>
 {lookup.canRestock&&<label><input name="restock" type="checkbox" disabled={busy}/> All packaged items were physically returned unopened and are fit for resale. Restore finished-item quantities.</label>}
 <label><input name="confirmed" type="checkbox" required disabled={busy}/> I confirm that the customer has already received the full amount by the original payment mode. I am recording it, not sending it again.</label>
 <button className="primary" type="submit" disabled={busy}>Record full refund</button>
 </form>}
 </section>}
 <MonthPicker month={month} onChange={setMonth}/>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Refund history · {monthLabel(month)}</h3><small>{current?.data?money(refunds.reduce((n,r)=>n+r.amount,0))+" total refunds":"Full refunds recorded in this month"}</small></div>
 {!current?.data?<p role={current?.error?"alert":"status"} style={{padding:16}}>{current?.error??"Loading history…"}</p>:<div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Receipt</th><th>Refund date</th><th>Amount</th><th>Mode</th><th>Reason / reference</th><th>Stock</th></tr></thead><tbody>{refunds.map(r=><tr key={r.id}><td>#{r.orderNo}</td><td>{time(r.createdAt)}</td><td>{money(r.amount)}</td><td>{r.paymentMode}</td><td>{r.reason}<small>{r.reference}</small></td><td>{r.restocked?"Returned":"Not restored"}</td></tr>)}{!refunds.length&&<tr><td colSpan={6}>No recorded refunds.</td></tr>}</tbody></table></div>}
 </section><p className="monthly-note">Refunds reduce net sales on the actual recording date. Original sales and inventory consumption are retained. If a daily cash closing was already saved, reconcile and close the affected day again.</p>
 </div>;
}
