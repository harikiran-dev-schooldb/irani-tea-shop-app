export async function disableLocalPush(token:string|null){
 if(typeof navigator==="undefined"||!("serviceWorker" in navigator))return;
 const registration=await navigator.serviceWorker.getRegistration();
 const subscription=await registration?.pushManager?.getSubscription();
 if(!subscription)return;
 // Revoke the local subscription first; logout never depends on the network request succeeding.
 const endpoint=subscription.endpoint;
 await subscription.unsubscribe().catch(()=>false);
 if(token)await fetch("/api/shop/push",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({action:"disable",endpoint}),signal:AbortSignal.timeout(2500)}).catch(()=>undefined);
}
export function applicationServerKey(value:string){
 const decoded=atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"="));
 return Uint8Array.from(decoded,c=>c.charCodeAt(0));
}
