"use client";
import {useAuth} from "@clerk/nextjs";
import {useEffect,useRef,useState} from "react";
import {MessageCircle,RefreshCw,Send} from "lucide-react";
import {deliveryLabel,type WhatsAppReportControl} from "@/lib/whatsapp-report-control";
const money=(v:number)=>v.toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2});
export default function WhatsAppReportPanel(){
 const {getToken}=useAuth();
 const [revision,setRevision]=useState(0),[state,setState]=useState<{revision:number;report?:WhatsAppReportControl;error?:string}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const inFlight=useRef(false);
 useEffect(()=>{const c=new AbortController();async function load(){try{const token=await getToken();if(!token)throw Error("Sign in again.");const r=await fetch("/api/shop/whatsapp-report",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:c.signal});const body=await r.json() as WhatsAppReportControl&{error?:string};if(!r.ok)throw Error(body.error??"Report unavailable.");if(!c.signal.aborted)setState({revision,report:body});}catch(e){if(!c.signal.aborted)setState({revision,error:e instanceof Error?e.message:"Report unavailable."});}}void load();return()=>c.abort();},[getToken,revision]);
 const current=state?.revision===revision?state:null,report=current?.report,archive=report?.archive;
 async function send(){
 if(inFlight.current||!report?.configured||!archive||report.attempt)return;
 if(!window.confirm("Send the archived report for "+archive.date+" to the configured WhatsApp recipient ending "+report.recipientMasked?.slice(-4)+"? This counts as the one report for that business date."))return;
 inFlight.current=true;setBusy(true);setNotice("");setError("");
 try{const token=await getToken();if(!token)throw Error("Sign in again.");const r=await fetch("/api/shop/whatsapp-report",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({date:archive.date,confirmed:true})});const body=await r.json() as {outcome?:string;report?:WhatsAppReportControl;error?:string};if(!r.ok||!body.report)throw Error(body.error??"Send outcome not confirmed.");
 setState({revision,report:body.report});setNotice(body.outcome==="already-attempted"?"A send attempt already exists for this date. No duplicate was sent.":body.outcome==="accepted"?"WhatsApp accepted the report. Check the recipient phone for delivery.":body.outcome==="failed"?"WhatsApp rejected the request. Review the configuration; no automatic retry.":body.outcome==="unknown"?"The provider outcome is uncertain. Do not send again.":"No message sent: "+body.outcome);
 }catch(e){setError((e instanceof Error?e.message:"Send outcome not confirmed.")+" Refresh the delivery history before further action.");}
 finally{inFlight.current=false;setBusy(false);setRevision(n=>n+1);}
 }
 const message=archive?"Irani Tea · "+archive.date+"\nGross sales: "+money(archive.grossSales)+"\nRefunds: "+money(archive.refunds)+"\nNet sales: "+money(archive.netSales)+"\nRecorded operating expenses: "+money(archive.expenses):"";
 return <section className="biz-panel"><div className="biz-panel-title"><h3><MessageCircle size={18}/> WhatsApp daily reports</h3><button className="secondary" disabled={busy} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={16}/> Refresh status</button></div>
 <div className="owner-actions">{notice&&<p role="status">{notice}</p>}{error&&<p className="biz-error" role="alert">{error}</p>}
 {!report?<p role={current?.error?"alert":"status"}>{current?.error??"Loading report status…"}</p>:<>
 <p>Automatic schedule: <strong>12:30 AM IST</strong> · {report.configured?"Configured":"Not enabled"}</p><p>Recipient: <strong>{report.recipientMasked??"Not configured"}</strong> · Template: {report.template??"Not configured"} {report.language?"("+report.language+")":""}</p>
 {archive?<><p>Latest completed archived day: <strong>{archive.date}</strong></p><div className="biz-table-scroll"><table className="biz-table"><tbody>{[["Gross sales",archive.grossSales],["Refunds",archive.refunds],["Net sales",archive.netSales],["Operating expenses",archive.expenses]].map(([label,value])=><tr key={String(label)}><th scope="row">{label}</th><td>{money(Number(value))}</td></tr>)}</tbody></table></div><p>Status: {deliveryLabel(report.attempt?.status??"")}</p><div className="button-pair"><button className="primary" disabled={busy||!report.configured||!!report.attempt} onClick={()=>void send()}><Send size={16}/> {busy?"Sending…":"Send test report"}</button><a className="secondary" href={"https://wa.me/?text="+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">Open WhatsApp draft</a></div></>:<p>No completed archived report yet.</p>}
 <p className="monthly-note">The test sends the actual archived report to the configured recipient. A manual test uses the same once-per-business-date protection as the automatic job. Accepted is not proof of delivery. Failed or uncertain attempts are not automatically retried.</p>
 <h3>Recent report attempts</h3><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Business date</th><th>Attempt (IST)</th><th>Status</th></tr></thead><tbody>{report.history.map(h=><tr key={h.date}><td>{h.date}</td><td>{new Date(h.attemptedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{deliveryLabel(h.status)}</td></tr>)}{!report.history.length&&<tr><td colSpan={3}>No attempts recorded.</td></tr>}</tbody></table></div>
 </>}</div></section>;
}
