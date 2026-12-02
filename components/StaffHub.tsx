"use client";
import {useAuth} from "@clerk/nextjs";
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {MonthPicker} from "./MonthlyReport";
import {businessDateKey,monthKey,monthLabel} from "@/lib/monthly-report";
import {payrollTotals,workedMinutes,type StaffData} from "@/lib/staff";
const money=(x:number)=>(x/100).toLocaleString("en-IN",{style:"currency",currency:"INR"});
const stamp=(x:string)=>new Date(x).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
function Field({label,children}:{label:string;children:ReactNode}){return <label className="biz-field"><span>{label}</span>{children}</label>;}
export default function StaffHub(){
 const {getToken}=useAuth();
 const today=businessDateKey(new Date());
 const [month,setMonth]=useState(()=>monthKey(new Date()));
 const [refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{month:string;refresh:number;data?:StaffData;error?:string}|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const pending=useRef<{fingerprint:string;id:string}|null>(null);
 useEffect(()=>{
 const controller=new AbortController();
 async function load(){try{const token=await getToken();const response=await fetch("/api/shop/staff?month="+encodeURIComponent(month),{cache:"no-store",signal:controller.signal,headers:token?{Authorization:"Bearer "+token}:undefined});const body=await response.json() as StaffData&{error?:string};if(!response.ok)throw new Error(body.error||"Staff unavailable.");if(!controller.signal.aborted)setResult({month,refresh,data:body});}catch(caught){if(!controller.signal.aborted)setResult({month,refresh,error:caught instanceof Error?caught.message:"Staff unavailable."});}}
 void load();return()=>controller.abort();
 },[getToken,month,refresh]);
 const state=result?.month===month&&result.refresh===refresh?result:null;
 const data=state?.data;
 const active=data?.profiles.filter(p=>p.active)??[];
 const open=data?.attendance.filter(a=>!a.checkOut)??[];
 const name=(id:string)=>data?.profiles.find(p=>p.id===id)?.name??"Staff";
 async function save(payload:Record<string,unknown>,form?:HTMLFormElement){
 if(busy)return;
 const fingerprint=JSON.stringify(payload);
 if(pending.current&&pending.current.fingerprint!==fingerprint){setError("A previous save is unconfirmed. Retry the same action first.");return;}
 if(!pending.current)pending.current={fingerprint,id:crypto.randomUUID()};
 setBusy(true);setError("");setMessage("");
 try{const token=await getToken();const response=await fetch("/api/shop/staff",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({...payload,id:pending.current.id})});const body=await response.json() as {ok?:boolean;error?:string};if(!response.ok||!body.ok){if(response.status>=400&&response.status<500)pending.current=null;throw new Error(body.error||"Save unconfirmed.");}pending.current=null;form?.reset();setMessage("Recorded successfully.");setRefresh(x=>x+1);}catch(caught){setError(caught instanceof Error?caught.message:"Save unconfirmed.");}finally{setBusy(false);}
 }
 function submit(event:FormEvent<HTMLFormElement>,kind:string){event.preventDefault();const form=event.currentTarget;void save({kind,...Object.fromEntries(new FormData(form))},form);}
 return <div className="page-content biz-workspace">
 <header className="biz-heading"><div><p className="eyebrow">Owner workspace</p><h2>Staff management</h2><p>Employee records, assigned shifts, attendance and payroll payments.</p></div><button type="button" className="secondary" disabled={busy} onClick={()=>{if(pending.current){setError("Retry the unconfirmed action first.");return;}setRefresh(x=>x+1);}}>Refresh</button></header>
 {!data&&<p className="panel" style={{padding:18}} role={state?.error?"alert":"status"}>{state?.error??"Loading staff records…"}</p>}
 {error&&<p role="alert" className="biz-error">{error}</p>}{message&&<p role="status">{message}</p>}
 {data&&<><MonthPicker month={month} onChange={value=>{if(!busy&&!pending.current)setMonth(value);}}/>
 <div className="biz-stat-grid">{[["Active staff",String(active.length)],["On duty",String(open.length)],["Salary paid · "+monthLabel(month),money(data.payroll.filter(p=>p.kind==="salary").reduce((n,p)=>n+p.amountPaise,0))],["Advances · "+monthLabel(month),money(data.payroll.filter(p=>p.kind==="advance").reduce((n,p)=>n+p.amountPaise,0))]].map(([label,value])=><article className="biz-stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
 <p className="monthly-note">Cashier sign-in is {data.staffAccessEnabled?"enabled":"disabled by server configuration"}. Link an existing verified Clerk account; this does not create or invite a login. Owners manage attendance. Integrated accounting includes salary and advance payments in cash flow and deducts salary paid in its estimated result. Advances are not automatically expensed. Do not duplicate payroll payments as manual expenses.</p>
 <div className="biz-columns"><section className="biz-panel"><div className="biz-panel-title"><h3>Staff directory</h3><small>Assigned shift times are in IST</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Name</th><th>Role</th><th>Shift</th><th>Monthly salary</th><th>Status</th></tr></thead><tbody>{data.profiles.map(p=><tr key={p.id}><td><strong>{p.name}</strong><small>{p.clerkUserId?"Account linked":"No login linked"}</small></td><td>{p.role}</td><td>{p.shiftStart} – {p.shiftEnd}</td><td>{money(p.monthlySalaryPaise)}</td><td><button type="button" className="secondary" disabled={busy} onClick={()=>void save({kind:"profile-status",staffId:p.id,active:!p.active})}>{p.active?"Deactivate":"Activate"}</button></td></tr>)}</tbody></table></div></section>
 <section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Add employee</h3></div><form className="biz-form" onSubmit={e=>submit(e,"profile-create")}><Field label="Name"><input name="name" maxLength={100} required/></Field><Field label="Role"><select name="role"><option value="employee">Employee · no app access</option><option value="cashier">Cashier · counter only</option></select></Field><Field label="Existing Clerk user ID (cashier required)"><input name="clerkUserId" placeholder="user_..." maxLength={150}/></Field><Field label="Monthly salary (₹)"><input type="number" name="salary" min="0" step=".01" defaultValue="0" required/></Field><Field label="Shift start"><input name="shiftStart" type="time" defaultValue="04:30" required/></Field><Field label="Shift end"><input name="shiftEnd" type="time" defaultValue="11:00" required/></Field><button className="primary" disabled={busy}>Add employee</button></form></section></div>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Attendance</h3><small>Server-recorded check-in/out; includes open sessions from earlier months</small></div><div className="biz-form" style={{padding:16}}>{active.map(p=>{const entry=open.find(a=>a.staffId===p.id);return <button type="button" key={p.id} className="secondary" disabled={busy} onClick={()=>void save(entry?{kind:"clock-out",attendanceId:entry.id}:{kind:"clock-in",staffId:p.id})}>{p.name} · {entry?"Check out":"Check in"}</button>;})}{open.filter(a=>!active.some(p=>p.id===a.staffId)).map(a=><button type="button" className="secondary" key={a.id} disabled={busy} onClick={()=>void save({kind:"clock-out",attendanceId:a.id})}>{name(a.staffId)} · Close open shift</button>)}</div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Staff</th><th>Date</th><th>Check in</th><th>Check out</th><th>Minutes</th></tr></thead><tbody>{data.attendance.map(a=><tr key={a.id}><td>{name(a.staffId)}</td><td>{a.businessDate}</td><td>{stamp(a.checkIn)}</td><td>{a.checkOut?stamp(a.checkOut):"On duty"}</td><td>{workedMinutes(a.checkIn,a.checkOut)??"—"}</td></tr>)}</tbody></table></div></section>
 <div className="biz-columns"><section className="biz-panel"><div className="biz-panel-title"><h3>Payroll · {monthLabel(month)}</h3><small>Salary and advances are separate; no automatic deductions</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Staff</th><th>Salary paid</th><th>Advances paid</th></tr></thead><tbody>{data.profiles.map(p=>{const totals=payrollTotals(data.payroll,p.id);return <tr key={p.id}><td>{p.name}</td><td>{money(totals.salary)}</td><td>{money(totals.advance)}</td></tr>;})}</tbody></table><table className="biz-table"><thead><tr><th>Date</th><th>Staff</th><th>Type</th><th>Amount</th><th>Mode</th></tr></thead><tbody>{data.payroll.map(p=><tr key={p.id}><td>{p.businessDate}</td><td>{name(p.staffId)}</td><td>{p.kind}</td><td>{money(p.amountPaise)}</td><td>{p.paymentMode}</td></tr>)}</tbody></table></div></section>
 <section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Record payment</h3></div><form className="biz-form" onSubmit={e=>submit(e,"payroll")}><Field label="Employee"><select name="staffId" required defaultValue=""><option value="" disabled>Select employee</option>{data.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Type"><select name="entryKind"><option value="salary">Salary</option><option value="advance">Advance</option></select></Field><Field label="Amount (₹)"><input name="amount" type="number" min=".01" step=".01" required/></Field><Field label="Payroll month"><input name="payMonth" type="month" defaultValue={month} max={monthKey(new Date())} required/></Field><Field label="Payment date"><input name="businessDate" type="date" defaultValue={today} max={today} required/></Field><Field label="Mode"><select name="paymentMode"><option value="cash">Cash</option><option value="online">Bank / UPI</option></select></Field><Field label="Note"><input name="note" maxLength={240}/></Field><button className="primary" disabled={busy||!data.profiles.length}>Record payment</button></form></section></div>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Recent activity</h3><small>Latest 200 staff module changes and cashier-created orders; not a full legacy audit</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Time</th><th>Action</th><th>Actor ID</th><th>Record ID</th></tr></thead><tbody>{data.audit.map(a=><tr key={a.id}><td>{stamp(a.createdAt)}</td><td>{a.action}</td><td>{a.actorId}</td><td>{a.targetId}</td></tr>)}</tbody></table></div></section>
 </>}
 </div>;
}
