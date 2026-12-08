"use client";
import {useAuth} from "@clerk/nextjs";
import {useEffect,useState,useRef,type FormEvent} from "react";
import {Download,RefreshCw} from "lucide-react";
import {MonthPicker} from "./MonthlyReport";
import {businessDateKey,monthKey,monthLabel} from "@/lib/monthly-report";
import {accountingTotals,addAmounts,zeroAmounts,parseClosingPaise,type AccountingReport,type AccountingDay,type AccountingClosing} from "@/lib/accounting";
const money=(n:number)=>(n/100).toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2});
const asInput=(n:number)=>(n/100).toFixed(2);
function ClosingForm({date,day,closing,save,busy}:{date:string;day:AccountingDay;closing?:AccountingClosing;save:(data:Record<string,unknown>)=>Promise<void>;busy:boolean}){
 const [opening,setOpening]=useState(closing?asInput(closing.openingPaise):"0");
 const [actual,setActual]=useState(closing?asInput(closing.actualPaise):"0");
 const [reviewed,setReviewed]=useState(false);
 const [validation,setValidation]=useState("");
 const t=accountingTotals(day);
 let expected:number|null=null,difference:number|null=null;
 try{expected=parseClosingPaise(opening)+t.cashMovement;difference=parseClosingPaise(actual)-expected;}catch{}
 const stale=closing&&closing.cashMovementPaise!==t.cashMovement;
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setValidation("");try{parseClosingPaise(opening);parseClosingPaise(actual);if(!reviewed)throw new Error("Confirm the actual cash count.");await save({date,opening,actual,reviewed,previewMovementPaise:t.cashMovement});}catch(error){setValidation(error instanceof Error?error.message:"Closing not confirmed.");}}
 return <section className="biz-panel"><div className="biz-panel-title"><h3>Consolidated cash closing · {date}</h3><small>{stale?"Saved closing differs from current cash movements — review and reclose":closing?"Saved owner closing":"Not yet closed"}</small></div>
 <div className="biz-stat-grid" style={{padding:12}}>{[["Net cash sales",day.cashSales],["Operating cash expenses",-day.cashExpenses],["Cash stock purchases",-day.cashStockPurchases],["Cash investments",day.cashInvestments],["Cash withdrawals",-day.cashWithdrawals],["Cash supplier payments",-day.cashSuppliers],["Cash salaries",-day.cashSalaries],["Cash advances",-day.cashAdvances],["Net drawer movement",t.cashMovement]].map(([label,value])=><article key={label} className="biz-stat"><span>{label}</span><strong>{money(Number(value))}</strong></article>)}</div>
 <form className="biz-form" style={{padding:16}} onSubmit={submit}>
 <label className="biz-field"><span>Opening drawer cash (₹)</span><input inputMode="decimal" value={opening} onChange={e=>{setOpening(e.target.value);setReviewed(false);}} required disabled={busy}/></label>
 <label className="biz-field"><span>Actual counted cash (₹)</span><input inputMode="decimal" value={actual} onChange={e=>{setActual(e.target.value);setReviewed(false);}} required disabled={busy}/></label>
 <p>Expected: <strong>{expected===null?"—":money(expected)}</strong> · Difference: <strong>{difference===null?"—":money(difference)}</strong></p>
 <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} disabled={busy} required/> I reviewed all cash movements and counted the drawer.</label>
 {validation&&<p role="alert">{validation}</p>}<button className="primary" disabled={busy||!reviewed||expected===null||difference===null}>{busy?"Saving…":closing?"Update owner closing":"Save owner closing"}</button>
 </form>{closing&&<p className="monthly-note" style={{padding:12}}>Saved expected {money(closing.expectedPaise)} · actual {money(closing.actualPaise)} · difference {money(closing.differencePaise)}. Saved snapshot remains until reclosed.</p>}</section>;
}
export default function AccountingHub(){
 const {getToken}=useAuth(),today=businessDateKey(new Date());
 const [month,setMonth]=useState(()=>monthKey(new Date()));
 const [date,setDate]=useState(today);
 const [revision,setRevision]=useState(0);
 const [result,setResult]=useState<{month:string;revision:number;data?:AccountingReport;error?:string}|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const saving=useRef(false);
 useEffect(()=>{const c=new AbortController();async function load(){try{const token=await getToken();const response=await fetch("/api/shop/accounting?month="+encodeURIComponent(month),{cache:"no-store",signal:c.signal,headers:token?{Authorization:"Bearer "+token}:undefined});const body=await response.json() as AccountingReport&{error?:string};if(!response.ok)throw new Error(body.error||"Accounting unavailable.");if(!c.signal.aborted)setResult({month,revision,data:body});}catch(e){if(!c.signal.aborted)setResult({month,revision,error:e instanceof Error?e.message:"Accounting unavailable."});}}void load();return()=>c.abort();},[getToken,month,revision]);
 const state=result?.month===month&&result.revision===revision?result:null,data=state?.data;
 const totals=data?accountingTotals(addAmounts(data.days)):null;
 const selected=data?.days.find(d=>d.date===date)??{date,...zeroAmounts()};
 const closing=data?.closings.find(c=>c.businessDate===date);
 async function save(payload:Record<string,unknown>){
 if(saving.current)return;saving.current=true;setBusy(true);setMessage("");
 try{const token=await getToken();const response=await fetch("/api/shop/accounting",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(payload)});const body=await response.json() as {error?:string};if(!response.ok)throw new Error(body.error||"Closing not confirmed.");setMessage("Consolidated closing recorded.");setRevision(x=>x+1);}
 finally{saving.current=false;setBusy(false);}
 }
 function csv(){if(!data)return;const header=["Date","Net sales INR","Operating expenses INR","Salary paid INR","Advances INR","Investments INR","Withdrawals INR","Supplier payments INR","Paid stock purchases INR","Cash movement INR","Online movement INR","Estimated result INR"];const rows=data.days.map(d=>{const x=accountingTotals(d);return [d.date,...[x.netSales,x.expenses,x.salary,x.advances,x.investments,x.withdrawals,x.supplierPayments,x.stockPurchases,x.cashMovement,x.onlineMovement,x.estimatedResult].map(asInput)];});const url=URL.createObjectURL(new Blob(["\uFEFF"+[header,...rows].map(r=>r.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="irani-accounting-"+month+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="page-content biz-workspace"><header className="biz-heading"><div><p className="eyebrow">Owner workspace</p><h2>Integrated accounting</h2><p>Monthly cash flow and precise cash drawer reconciliation.</p></div><div className="button-pair"><button className="secondary" disabled={busy} onClick={()=>setRevision(x=>x+1)}><RefreshCw size={16}/> Refresh</button><button className="primary" disabled={!data||busy} onClick={csv}><Download size={16}/> CSV</button></div></header>
 <MonthPicker month={month} onChange={m=>{if(!busy){setMonth(m);setDate(m===monthKey(new Date())?today:m+"-01");setMessage("");}}}/>
 {message&&<p role="status">{message}</p>}
 {!data?<p className="panel" style={{padding:16}} role={state?.error?"alert":"status"}>{state?.error??"Loading complete accounting records…"}</p>:null}
 {data&&totals?<><div className="biz-stat-grid">{[["Net sales",totals.netSales],["Recorded operating expenses",totals.expenses],["Paid stock purchases",totals.stockPurchases],["Salary paid",totals.salary],["Staff advances",totals.advances],["Owner investments",totals.investments],["Owner withdrawals",totals.withdrawals],["Supplier payments",totals.supplierPayments],["Net cash movement",totals.cashMovement],["Net online movement",totals.onlineMovement],["Combined recorded movement",totals.combinedMovement],["Salary-paid adjusted estimate",totals.estimatedResult]].map(([label,value])=><article className="biz-stat" key={label}><span>{label}</span><strong>{money(Number(value))}</strong></article>)}</div>
 <p className="monthly-note">Cash and online movements include recorded ledger payments, not unpaid invoices or unrecorded bank transfers. Linked stock purchases count as cash/online outflows, not operating expenses; their consumed ingredients are included in cost of goods. The estimated result deducts operating expenses, ingredient consumption, wastage and salary payments; advances are not automatically expensed. It is not accrual profit. Do not enter the same supplier or payroll payment as a separate expense. Existing duplicate expenses cannot be automatically identified. Historical POS expenses default to cash.</p>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Monthly statement · {monthLabel(month)}</h3></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr>{["Date","Net sales","Expenses","Salary paid","Advances","Capital in","Drawings","Supplier payments","Stock purchases","Cash movement","Online movement","Estimated result"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{data.days.map(d=>{const x=accountingTotals(d);return <tr key={d.date}><td><button className="text-button" disabled={busy} onClick={()=>setDate(d.date)}>{d.date}</button></td>{[x.netSales,x.expenses,x.salary,x.advances,x.investments,x.withdrawals,x.supplierPayments,x.stockPurchases,x.cashMovement,x.onlineMovement,x.estimatedResult].map((v,i)=><td key={i}>{money(v)}</td>)}</tr>})}{!data.days.length&&<tr><td colSpan={12}>No recorded movements this month.</td></tr>}</tbody></table></div></section>
 <div className="report-toolbar"><label><span>Closing business date</span><input type="date" min={month+"-01"} max={month===monthKey(new Date())?today:month+"-"+String(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate())} value={date} disabled={busy} onChange={e=>{if(e.target.value.startsWith(month)&&e.target.value<=today)setDate(e.target.value);}}/></label></div>
 <ClosingForm key={date+":"+revision+":"+month} date={date} day={selected} closing={closing} save={save} busy={busy}/>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Owner closing history</h3><small>Separate from historical POS-only closings</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr>{["Date","Opening","Expected","Actual","Difference","Status"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{[...data.closings].sort((a,b)=>b.businessDate.localeCompare(a.businessDate)).map(c=><tr key={c.businessDate}><td>{c.businessDate}</td>{[c.openingPaise,c.expectedPaise,c.actualPaise,c.differencePaise].map((n,i)=><td key={i}>{money(n)}</td>)}<td>{accountingTotals(data.days.find(d=>d.date===c.businessDate)??zeroAmounts()).cashMovement!==c.cashMovementPaise?"Review required":"Matches cash movement"}</td></tr>)}</tbody></table></div></section>
 </>:null}</div>;
}
