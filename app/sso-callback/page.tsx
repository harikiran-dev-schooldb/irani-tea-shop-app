"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import Link from "next/link";
import SessionLoading from "@/components/SessionLoading";

export default function GoogleCallbackPage(){
 const {isLoaded:authLoaded,isSignedIn}=useAuth();
 const {isLoaded,signIn,setActive}=useSignIn();
 const started=useRef(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!authLoaded||!isLoaded||!signIn||!setActive||started.current)return;
  const timer=window.setTimeout(()=>{
   if(started.current)return;
   started.current=true;
   if(isSignedIn){window.location.replace("/");return;}
   const status=new URLSearchParams(window.location.search).get("status");
   if(status!=="ready"){
    setError(status==="configuration"?"Google sign-in is not configured yet. Contact the shop owner.":status==="denied"?"This Google account is not authorized for Irani Tea.":status==="cancelled"?"Google sign-in was cancelled.":"Google sign-in could not be completed. Please try again.");
    return;
   }
   async function complete(){
    try{
     const response=await fetch("/api/auth/google/redeem",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"});
     const data=await response.json() as {token?:string};
     if(!response.ok||!data.token)throw Error("Ticket expired");
     const attempt=await signIn!.create({strategy:"ticket",ticket:data.token});
     if(attempt.status!=="complete"||!attempt.createdSessionId)throw Error("Session unavailable");
     await setActive!({session:attempt.createdSessionId});
     window.location.replace("/");
    }catch{setError("Google sign-in could not be completed. Please try again.");}
   }
   void complete();
  },0);
  return ()=>window.clearTimeout(timer);
 },[authLoaded,isSignedIn,isLoaded,signIn,setActive]);
 if(!error)return <SessionLoading activating/>;
 return <main className="auth-page" style={{display:"grid",placeItems:"center"}}><section className="auth-card" style={{gridColumn:"auto",gridRow:"auto",width:"min(100%,440px)",padding:28}}><h1>Google sign-in</h1><p role="alert">{error}</p><Link className="auth-google-button" href="/">Try again</Link></section></main>;
}
