"use client";
import {useAuth} from "@clerk/nextjs";
import {useRef,useState,type FormEvent} from "react";
import type {Membership} from "@/lib/loyalty";
export default function LoyaltyHub({owner}:{owner:boolean}){
 const {getToken}=useAuth();
 const [code,setCode]=useState(""),[member,setMember]=useState<Membership|null>(null),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const inFlight=useRef(false),pending=useRef<{fingerprint:string;id:string}|null>(null);
 async function call(payload?:Record<string,unknown>,lookup?:string){
 if(inFlight.current)return;
 const fingerprint=payload?JSON.stringify(payload):"";
 if(payload&&pending.current&&pending.current.fingerprint!==fingerprint){setError("A previous write is unconfirmed. Retry the same action before starting another.");return;}
 if(payload&&!pending.current)pending.current={fingerprint,id:crypto.randomUUID()};
 inFlight.current=true;setBusy(true);setError("");setMessage("");
 try{
 const token=await getToken();const response=await fetch("/api/shop/loyalty"+(payload?"":"?code="+encodeURIComponent(lookup??code)),{cache:"no-store",method:payload?"POST":"GET",headers:{...(token?{Authorization:"Bearer "+token}:{}),...(payload?{"Content-Type":"application/json"}:{})},...(payload?{body:JSON.stringify({...payload,id:pending.current?.id})}:{})});
 const data=await response.json() as Membership&{error?:string};if(!response.ok){if(payload&&response.status>=400&&response.status<500)pending.current=null;throw new Error(data.error||"Request not confirmed.");}
 setMember(data);setCode(data.member.code);
 if(payload){pending.current=null;setMessage(payload.kind==="redeem"?"Reward confirmed. Serve one tea only.": "Membership updated.");}
 }catch(e){setError(e instanceof Error?e.message:"Request not confirmed.");}
 finally{inFlight.current=false;setBusy(false);}
 }
 function create(e:FormEvent<HTMLFormElement>){e.preventDefault();const fields=new FormData(e.currentTarget);void call({kind:"create",nickname:fields.get("nickname"),consent:fields.get("consent")==="on"});}
 function claim(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!member)return;const fields=new FormData(e.currentTarget);void call({kind:"claim",code:member.member.code,orderNo:fields.get("orderNo")});}
 function reward(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!member)return;const fields=new FormData(e.currentTarget);void call({kind:"redeem",code:member.member.code,confirmed:fields.get("confirmed")==="on"});}
 async function copyCode(){if(!member)return;try{await navigator.clipboard.writeText(member.member.code);setMessage("Membership code copied.");}catch{setError("Copy unavailable. Read the code shown on screen.");}}
 return <div className="page-content biz-workspace"><header className="biz-heading"><div><p className="eyebrow">Customer loyalty</p><h2>Members and rewards</h2><p>Optional, anonymous membership. Earn 1 point per ₹10 on an eligible receipt; redeem 10 points for one standard Irani Tea.</p></div></header>
 <p className="monthly-note">Do not collect phone numbers, email addresses or full names. Ask the customer before creating a membership or attaching a receipt. No public lookup is available. Only new confirmed POS receipts qualify. Refunds remove earned points; a previously spent reward can leave a negative balance.</p>
 {error&&<p role="alert" className="biz-error">{error}</p>}{message&&<p role="status">{message}</p>}
 <div className="biz-columns"><section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Find member</h3></div><form className="biz-form" onSubmit={e=>{e.preventDefault();void call(undefined,code);}}><label className="biz-field"><span>Membership code</span><input value={code} onChange={e=>{setCode(e.target.value);setMember(null);}} maxLength={16} required disabled={busy}/></label><button className="primary" disabled={busy}>Look up</button></form></section>
 <section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Create membership</h3></div><form className="biz-form" onSubmit={create}><label className="biz-field"><span>Optional nickname (no personal contact information)</span><input name="nickname" maxLength={40} disabled={busy}/></label><label><input name="consent" type="checkbox" required disabled={busy}/> Customer requested voluntary membership.</label><button className="primary" disabled={busy}>Create code</button></form></section></div>
 {member&&<><div className="biz-stat-grid">{[["Membership code",member.member.code],["Nickname",member.member.nickname||"Anonymous"],["Available points",String(member.points)],["Status",member.member.active?"Active":"Inactive"]].map(([l,v])=><article className="biz-stat" key={l}><span>{l}</span><strong>{v}</strong></article>)}</div><div className="button-pair"><button className="secondary" onClick={()=>void copyCode()}>Copy code</button>{owner&&member.member.active&&<button className="secondary" disabled={busy} onClick={()=>{if(window.confirm("Deactivate this membership and clear its nickname? Purchase records are retained."))void call({kind:"deactivate",code:member.member.code});}}>Deactivate and clear nickname</button>}</div>
 {member.member.active&&<div className="biz-columns"><section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Credit confirmed purchase</h3></div><form className="biz-form" onSubmit={claim}><label className="biz-field"><span>Receipt number</span><input name="orderNo" inputMode="numeric" pattern="[0-9]+" required disabled={busy}/></label><p>Verify the receipt belongs to this customer. One membership per receipt.</p><button className="primary" disabled={busy}>Credit points</button></form></section><section className="biz-panel biz-form-panel"><div className="biz-panel-title"><h3>Redeem free Irani Tea</h3></div><form className="biz-form" onSubmit={reward}><p>10 points · one standard Irani Tea. Requires available menu stock and a configured ingredient recipe.</p><label><input name="confirmed" type="checkbox" required disabled={busy||member.points<10}/> Customer requests one reward. Serve only after confirmation.</label><button className="primary" disabled={busy||member.points<10}>Redeem 10 points</button></form></section></div>}
 <section className="biz-panel"><div className="biz-panel-title"><h3>Recent purchases</h3><small>Up to 100 receipts; balance uses complete history</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Receipt</th><th>Paid</th><th>Points</th><th>Status</th></tr></thead><tbody>{member.purchases.map(p=><tr key={p.orderNo}><td>#{p.orderNo}</td><td>₹{p.total}</td><td>{p.refunded?0:p.points}</td><td>{p.refunded?"Refunded":"Confirmed"}</td></tr>)}</tbody></table></div></section>
 <section className="biz-panel"><div className="biz-panel-title"><h3>Reward history</h3><small>Latest 100 rewards</small></div><div className="biz-table-scroll"><table className="biz-table"><thead><tr><th>Reward</th><th>Points spent</th><th>Date (IST)</th></tr></thead><tbody>{member.rewards.map(r=><tr key={r.id}><td>{r.itemName}</td><td>{r.points}</td><td>{new Date(r.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</td></tr>)}</tbody></table></div></section></>}
 </div>;
}
