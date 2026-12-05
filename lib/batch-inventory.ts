export type Batch={id:string;ingredientId:string;label:string;receivedOn:string;expiresOn:string|null;receivedQty:number;remainingQty:number;unitCostPaise:number;createdAt:string};
export type BatchIngredient={id:string;name:string;unit:string;stockQty:number;reorderAt:number;batchTracked:boolean};
export type BatchEvent={id:string;ingredientId:string;batchId:string|null;kind:string;quantity:number;createdAt:string};
export type BatchReport={today:string;ingredients:BatchIngredient[];batches:Batch[];events:BatchEvent[]};
export function batchStatus(b:Pick<Batch,"expiresOn"|"remainingQty">,today:string){
 if(b.remainingQty===0)return "depleted";
 if(!b.expiresOn)return "undated";
 if(b.expiresOn<today)return "expired";
 const days=(Date.parse(b.expiresOn+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000;
 return days<=3?"expiring":"available";
}
export function usableQuantity(batches:Pick<Batch,"expiresOn"|"remainingQty">[],today:string){return batches.reduce((sum,b)=>sum+(batchStatus(b,today)==="expired"?0:b.remainingQty),0);}
export function validExpiry(value:unknown,today:string,allowPast=false){
 if(value===null||value==="")return null;
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+"T00:00:00Z"))||new Date(value+"T00:00:00Z").toISOString().slice(0,10)!==value||(!allowPast&&value<today))throw Error("Enter a valid use-by date.");
 return value;
}
