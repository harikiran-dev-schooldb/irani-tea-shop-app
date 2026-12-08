import type {Transaction,PaymentMode} from "./shop-data";
export function expensePaymentMode(value:unknown):PaymentMode{
 if(value!=="cash"&&value!=="online")throw Error("Choose Cash or Online for the expense payment.");
 return value;
}
export function expenseTotals(entries:Transaction[]){
 let cash=0,online=0,stock=0,count=0;
 for(const e of entries){if(e.type!=="expense")continue;count++;if(e.paymentMode==="online")online+=e.amount;else cash+=e.amount;if(e.stockReceipt)stock+=e.amount;}
 return {cash,online,total:cash+online,stock,count};
}
export function expenseCsvCell(value:string|number){
 if(typeof value==="number")return String(value);
 return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(value)?"'":"")+value.replaceAll('"','""')+'"';
}
