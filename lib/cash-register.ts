export const denominations=[500,200,100,50,20,10,5,2,1] as const;
export type CashEntry={id:string;kind:string;description:string;note:string;recordedAt:string;amountPaise:number};
export function countedPaise(counts:Record<string,string>){
 let total=0;
 for(const d of denominations){const count=counts[d]??"";if(count!==""&&!/^\d{1,6}$/.test(count))throw Error("Use whole non-negative counts.");total+=d*100*Number(count||0);}
 if(!Number.isSafeInteger(total)||total>1000000000000)throw Error("Cash count exceeds limit.");
 return total;
}
export function cashEntryTotals(entries:CashEntry[]){
 let received=0,paid=0;
 for(const entry of entries){if(!Number.isSafeInteger(entry.amountPaise))throw Error("Invalid ledger amount.");if(entry.amountPaise>=0)received+=entry.amountPaise;else paid-=entry.amountPaise;}
 if(!Number.isSafeInteger(received)||!Number.isSafeInteger(paid))throw Error("Ledger exceeds supported precision.");
 return {received,paid,movement:received-paid};
}
export function previousBusinessDate(date:string){return new Date(Date.parse(date+"T00:00:00Z")-86400000).toISOString().slice(0,10);}
