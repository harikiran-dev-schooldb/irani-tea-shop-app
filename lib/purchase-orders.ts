export type PurchaseOrder={id:string;supplier:string;status:string;expectedOn:string|null;note:string;createdAt:string};
export type POLine={id:string;orderId:string;ingredientId:string;orderedQty:number;receivedQty:number;estimatedCostPaise:number};
export type POReceipt={id:string;lineId:string;quantity:number;actualCostPaise:number;payableRegistered:boolean;createdAt:string};
export type POEvent={id:string;orderId:string;kind:string;createdAt:string};
export type POIngredient={id:string;name:string;unit:string;batchTracked:boolean;stock:number;target:number|null;suggested:number;openQty:number;draftQty:number;adjustedSuggestion:number};
export type POReport={today:string;orders:PurchaseOrder[];lines:POLine[];receipts:POReceipt[];events:POEvent[];ingredients:POIngredient[];suppliers:{name:string;outstandingPaise:number;overduePaise:number}[]};
export function netSuggestion(suggested:number,openQty:number){return Math.max(0,Math.ceil(suggested-openQty));}
export function validQuantity(value:unknown,max=1000000){const n=typeof value==="string"&&/^\d+$/.test(value)?Number(value):value;if(typeof n!=="number"||!Number.isSafeInteger(n)||n<=0||n>max)throw Error("Enter a valid positive whole quantity.");return n;}
export function isOpenOrder(status:string){return status==="issued"||status==="partial";}
