"use client";
import {useEffect,useState} from "react";
import {LoaderCircle,RefreshCw,ShieldCheck} from "lucide-react";
import Image from "next/image";
export default function SessionLoading({activating=false}:{activating?:boolean}){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),12000);return()=>window.clearTimeout(timer);},[]);
 return <main className="auth-loading session-loading" aria-busy="true">
 <div className="session-loading-card">
 <Image src="/icon.svg" width={72} height={72} alt="Irani Tea" priority/>
 <p className="session-loading-brand">IRANI TEA</p>
 <h1>{activating?"Opening your workspace":"Restoring your session"}</h1>
 <div role="status" aria-live="polite" className="session-loading-status"><LoaderCircle size={20} className="spinning" aria-hidden="true"/><span>{slow?"Connection is taking longer than usual.":"Checking your secure sign-in…"}</span></div>
 {slow?<><p>Check your internet connection and try again. Your workspace stays protected until authentication is ready.</p><button type="button" className="session-retry" onClick={()=>window.location.reload()}><RefreshCw size={16}/> Retry connection</button></>:<p>Preparing your business workspace.</p>}
 <small><ShieldCheck size={15}/> Secure access · Powered by SchoolDB</small>
 </div></main>;
}
