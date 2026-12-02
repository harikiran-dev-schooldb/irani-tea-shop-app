"use client";
import {useAuth} from "@clerk/nextjs";
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {RefreshCw,Plus} from "lucide-react";
import {MonthPicker} from "./MonthlyReport";
import {businessDateKey,monthKey,monthLabel} from "@/lib/monthly-report";
import {financeTotals,type FinanceData} from "@/lib/finance";
const money=(paise:number)=>(paise/100).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2});
function Field({label,children}:{label:string;children:ReactNode}){return <label className="biz-field"><span>{label}</span>{children}</label>;}
export default function FinanceHub(){
 const {getToken}=useAuth();
 const today=businessDateKey(new Date());
 const [month,setMonth]=useState(()=>monthKey(new Date()));
 const [refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{month:string;refresh:number;data?:FinanceData;error?:string}|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const pending=useRef<{fingerprint:string;id:string}|null>(null);
 useEffect(()=>{
   const controller=new AbortController();
   async function load(){try{const token=await getToken();const response=await fetch("/api/shop/finance?month="+encodeURIComponent(month),{cache:"no-store",signal:controller.signal,headers:token?{Authorization:"Bearer "+token}:undefined});const body=await response.json() as FinanceData&{error?:string};if(!response.ok)throw new Error(body.error||"Finance unavailable.");if(!controller.signal.aborted)setResult({month,refresh,data:body});}catch(error){if(!controller.signal.aborted)setResult({month,refresh,error:error instanceof Error?error.message:"Finance unavailable."});}}
   void load();return()=>controller.abort();
 },[getToken,month,refresh]);
 const state=result?.month===month&&result.refresh===refresh?result:null;
 const data=state?.data;
 const totals=data?financeTotals(data,today):null;
 async function save(event:FormEvent<HTMLFormElement>,kind:string){
   event.preventDefault();if(busy)return;
   const form=event.currentTarget;
   const fields=Object.fromEntries(new FormData(form));
   const fingerprint=JSON.stringify({kind,...fields});
   if(pending.current&&pending.current.fingerprint!==fingerprint){setError("A prior save is unconfirmed. Retry it with the same values before starting a different entry.");return;}
   if(!pending.current)pending.current={fingerprint,id:crypto.randomUUID()};
   setBusy(true);setMessage("");setError("");
   try{
     const token=await getToken();const response=await fetch("/api/shop/finance",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({kind,...fields,id:pending.current.id})});
     const body=await response.json() as {ok?:boolean;error?:string};
     if(!response.ok||!body.ok){if(response.status>=400&&response.status<500)pending.current=null;throw new Error(body.error||"Could not confirm entry.");}
     pending.current=null;form.reset();setMessage("Entry recorded.");setRefresh(x=>x+1);
   }catch(caught){setError(caught instanceof Error?caught.message:"Could not confirm entry. Retry the same values.");}
   finally{setBusy(false);}
 }
 const unpaid=data?.invoices.filter(x=>x.paidPaise<x.amountPaise)??[];
 return <div className="page-content biz-workspace">
  <header className="biz-heading"><div><p className="eyebrow">Owner workspace</p><h2>Finance and supplier ledger</h2><p>Track owner capital and supplier payments separately from operating sales and expenses.</p></div><button className="secondary" type="button" disabled={busy} onClick={()=>{if(pending.current){setError("Retry the unconfirmed entry before refreshing.");return;}setRefresh(x=>x+1);}}><RefreshCw size={16}/> Refresh</button></header>
  {!data?<p className="panel" style={{padding:18}} role={state?.error?"alert":"status"}>{state?.error??"Loading owner finance…"}</p>:null}
  {error&&<p className="biz-error" role="alert">{error}</p>}
  {message&&<p role="status">{message}</p>}
  {data&&totals?<><MonthPicker month={month} onChange={value=>{if(pending.current||busy){setError("Finish the current entry first.");return;}setMonth(value);}}/>
  <div className="biz-stat-grid">{[["Owner investments · month",totals.invested],["Owner withdrawals · month",totals.withdrawn],["Net capital · month",totals.netCapital],["Supplier payments · month",totals.supplierPaid],["Outstanding · current",totals.outstanding],["Overdue · current",totals.overdue],["Ledger cash movement · month",totals.cashMovement]].map(([label,value])=><article className="biz-stat" key={label}><span>{label}</span><strong>{money(Number(value))}</strong></article>)}</div>
  <p className="monthly-note">Integrated accounting includes these ledger payments in consolidated cash flow. Existing POS-only reports remain separate. Outstanding and overdue are current balances, not historical month-end values. Register only genuinely unpaid purchases. Do not enter these payments again as operating expenses.</p>
  <div className="biz-columns">
    <section className="biz-panel"><div className="biz-panel-title"><h3>Capital movements · {monthLabel(month)}</h3></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Date</th><th>Movement</th><th>Mode</th><th>Amount</th><th>Description</th></tr></thead><tbody>{data.capital.map(x=><tr key={x.id}><td>{x.businessDate}</td><td>{x.kind}</td><td>{x.paymentMode}</td><td>{money(x.amountPaise)}</td><td>{x.note}</td></tr>)}{!data.capital.length&&<tr><td colSpan={5}>No capital movements this month.</td></tr>}</tbody></table></div></section>
    <section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Record owner movement</h3></div><form className="biz-form" onSubmit={e=>void save(e,"capital")}><Field label="Movement"><select name="movement"><option value="investment">Investment</option><option value="withdrawal">Withdrawal</option></select></Field><Field label="Amount (₹)"><input name="amount" type="number" step=".01" min=".01" required/></Field><Field label="Mode"><select name="paymentMode"><option value="cash">Cash</option><option value="online">Bank / UPI</option></select></Field><Field label="Date"><input name="businessDate" type="date" required defaultValue={today} max={today}/></Field><Field label="Description"><input name="note" required maxLength={240}/></Field><button className="primary" disabled={busy}><Plus size={16}/> Record movement</button></form></section>
  </div>
  <div className="biz-columns"><section className="biz-panel"><div className="biz-panel-title"><h3>Registered supplier invoices</h3><small>Current balances, all registered purchases</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Supplier</th><th>Purchase date</th><th>Due date</th><th>Total</th><th>Paid</th><th>Outstanding</th></tr></thead><tbody>{data.invoices.map(x=><tr key={x.id}><td><strong>{x.supplier}</strong><small>{x.reference}</small></td><td>{x.invoiceDate}</td><td>{x.dueDate??"—"}</td><td>{money(x.amountPaise)}</td><td>{money(x.paidPaise)}</td><td>{money(x.amountPaise-x.paidPaise)}{x.dueDate&&x.dueDate<today&&x.amountPaise>x.paidPaise&&<small>Overdue</small>}</td></tr>)}{!data.invoices.length&&<tr><td colSpan={6}>No registered supplier invoices.</td></tr>}</tbody></table></div></section>
  <section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Register unpaid purchase</h3><small>Choose from the 200 latest unregistered purchases</small></div><form className="biz-form" onSubmit={e=>void save(e,"invoice")}><Field label="Inventory purchase"><select name="purchaseId" required defaultValue=""><option value="" disabled>Select unpaid purchase</option>{data.purchases.map(x=><option value={x.id} key={x.id}>{businessDateKey(x.createdAt)} · {x.ingredient} · {x.supplier||"No supplier"} · {money(x.totalCostPaise)}</option>)}</select></Field><Field label="Supplier name override (optional)"><input name="supplier" maxLength={120}/></Field><Field label="Invoice reference"><input name="reference" maxLength={100}/></Field><Field label="Due date (optional)"><input name="dueDate" type="date"/></Field><button className="primary" disabled={busy||!data.purchases.length}>Register payable</button></form></section></div>
  <div className="biz-columns"><section className="biz-panel"><div className="biz-panel-title"><h3>Supplier payments · {monthLabel(month)}</h3></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Date</th><th>Supplier</th><th>Amount</th><th>Mode</th><th>Note</th></tr></thead><tbody>{data.payments.map(x=><tr key={x.id}><td>{x.businessDate}</td><td>{data.invoices.find(i=>i.id===x.invoiceId)?.supplier??"Invoice"}</td><td>{money(x.amountPaise)}</td><td>{x.paymentMode}</td><td>{x.note}</td></tr>)}{!data.payments.length&&<tr><td colSpan={5}>No payments this month.</td></tr>}</tbody></table></div></section><section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Record supplier payment</h3><small>Partial payments supported</small></div><form className="biz-form" onSubmit={e=>void save(e,"payment")}><Field label="Outstanding invoice"><select name="invoiceId" required defaultValue=""><option value="" disabled>Select invoice</option>{unpaid.map(x=><option key={x.id} value={x.id}>{x.supplier} · {x.invoiceDate} · Due {money(x.amountPaise-x.paidPaise)}</option>)}</select></Field><Field label="Amount (₹)"><input name="amount" type="number" step=".01" min=".01" required/></Field><Field label="Mode"><select name="paymentMode"><option value="cash">Cash</option><option value="online">Bank / UPI</option></select></Field><Field label="Payment date"><input name="businessDate" type="date" defaultValue={today} max={today} required/></Field><Field label="Note or reference"><input name="note" maxLength={240}/></Field><button className="primary" disabled={busy||!unpaid.length}>Record payment</button></form></section></div>
  </>:null}
 </div>;
}
