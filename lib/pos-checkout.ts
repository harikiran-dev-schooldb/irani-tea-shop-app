export type CheckoutLine={id:string;quantity:number;name:string;price:number};
export type CheckoutReceipt={orderNo:number;createdAt:string;paymentMode:"cash"|"online";total:number;items:{name:string;quantity:number;price:number}[]};
export type PendingCheckout={requestId:string;paymentMode:"cash"|"online";total:number;itemCount:number;items:CheckoutLine[];queuedAt:string};
export const isUuid=(value:unknown):value is string=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function checkoutIntent(raw:Record<string,unknown>){
 if(!isUuid(raw.requestId))throw new Error("Invalid checkout request ID.");
 if(raw.paymentMode!=="cash"&&raw.paymentMode!=="online")throw new Error("Choose a valid payment mode.");
 if(!Array.isArray(raw.items)||!raw.items.length||raw.items.length>100)throw new Error("Checkout requires menu items.");
 const quantities=new Map<string,number>();
 for(const line of raw.items){
   if(!line||typeof line!=="object"||!isUuid(line.id)||!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>1000)throw new Error("Invalid checkout item.");
   const quantity=(quantities.get(line.id)??0)+line.quantity;
   if(quantity>1000)throw new Error("Quantity exceeds checkout limit.");
   quantities.set(line.id,quantity);
 }
 const items=[...quantities].sort(([a],[b])=>a.localeCompare(b)).map(([id,quantity])=>({id,quantity}));
 const itemCount=items.reduce((n,x)=>n+x.quantity,0);
 if(!Number.isSafeInteger(raw.total)||Number(raw.total)<=0||Number(raw.total)>2_000_000_000||raw.itemCount!==itemCount)throw new Error("Invalid checkout total or item count.");
 return {requestId:raw.requestId,paymentMode:raw.paymentMode,total:Number(raw.total),itemCount,items};
}
export function checkoutFingerprint(intent:ReturnType<typeof checkoutIntent>){
 return JSON.stringify({paymentMode:intent.paymentMode,total:intent.total,itemCount:intent.itemCount,items:intent.items});
}
export function readPending(raw:string|null):PendingCheckout|null{
 if(!raw)return null;
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Pending checkout is unreadable.");
 const p=value as PendingCheckout;
 checkoutIntent(p as unknown as Record<string,unknown>);
 if(typeof p.queuedAt!=="string"||!Number.isFinite(Date.parse(p.queuedAt))||p.items.some(x=>typeof x.name!=="string"||!Number.isSafeInteger(x.price)||x.price<=0)||p.items.reduce((n,x)=>n+x.price*x.quantity,0)!==p.total)throw new Error("Pending checkout is unreadable.");
 return p;
}

export const MAX_PENDING_CHECKOUTS=20;
/** Same account-scoped storage key, accepting the previous single-order format. */
export function readCheckoutQueue(raw:string|null):PendingCheckout[]{
 if(!raw)return [];
 const value:unknown=JSON.parse(raw);
 const records=Array.isArray(value)?value:[value];
 if(records.length>MAX_PENDING_CHECKOUTS)throw new Error("Pending checkout queue exceeds its supported limit.");
 const queue=records.map(item=>{const p=readPending(JSON.stringify(item));if(!p)throw new Error("Invalid pending checkout.");return p;});
 if(new Set(queue.map(p=>p.requestId)).size!==queue.length||queue.length>1&&queue.some(p=>p.paymentMode!=="cash"))throw new Error("Pending checkout queue requires owner review.");
 return queue;
}
export function queuedQuantity(queue:PendingCheckout[],id:string){return queue.reduce((sum,p)=>sum+p.items.filter(x=>x.id===id).reduce((n,x)=>n+x.quantity,0),0);}
export function appendCheckout(queue:PendingCheckout[],p:PendingCheckout){
 if(queue.length>=MAX_PENDING_CHECKOUTS)throw Error("Offline queue is full. Sync existing sales first.");
 if(queue.some(x=>x.requestId===p.requestId))throw Error("Checkout ID already queued.");
 if(queue.length&&(p.paymentMode!=="cash"||queue.some(x=>x.paymentMode!=="cash")))throw Error("Resolve the pending online payment first.");
 return [...queue,p];
}
