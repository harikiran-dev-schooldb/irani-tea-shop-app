"use client";
import { useAuth } from "@clerk/nextjs";
import { useEffect, useState, type ReactNode } from "react";
import type { ShopData } from "@/lib/shop-data";
import { MonthPicker } from "./MonthlyReport";

type Result = { month:string; revision:ShopData; data?:ShopData; error?:string };
export default function MonthReportGate({ month, revision, onMonthChange, children }: { month:string;revision:ShopData;onMonthChange:(month:string)=>void;children:(data:ShopData)=>ReactNode }) {
  const { getToken } = useAuth();
  const [result,setResult] = useState<Result | null>(null);
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try {
        const token=await getToken();
        const response=await fetch("/api/shop/month?month="+encodeURIComponent(month),{cache:"no-store",signal:controller.signal,headers:token?{Authorization:"Bearer "+token}:undefined});
        const body=await response.json() as ShopData & {error?:string};
        if(!response.ok) throw new Error(body.error || "Could not load monthly report.");
        if(!controller.signal.aborted) setResult({month,revision,data:body});
      }catch(error){
        if(!controller.signal.aborted) setResult({month,revision,error:error instanceof Error?error.message:"Monthly report unavailable."});
      }
    }
    void load();
    return ()=>controller.abort();
  },[getToken,month,revision,attempt]);
  const current=result?.month===month && result.revision===revision ? result : null;
  if(current?.data) return children(current.data);
  return <div className="page-content"><MonthPicker month={month} onChange={onMonthChange}/><section className="panel" style={{padding:20}}>
    <p role={current?.error?"alert":"status"}>{current?.error ?? "Loading complete monthly records…"}</p>
    {current?.error && <button type="button" className="secondary" onClick={()=>setAttempt(value=>value+1)}>Retry report</button>}
  </section></div>;
}
