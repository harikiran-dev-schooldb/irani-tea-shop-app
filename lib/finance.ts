export type PaymentMode="cash"|"online";
export type CapitalKind="investment"|"withdrawal";
export type CapitalEntry={id:string;kind:CapitalKind;amountPaise:number;paymentMode:PaymentMode;businessDate:string;note:string};
export type Invoice={id:string;purchaseId:string;supplier:string;amountPaise:number;paidPaise:number;invoiceDate:string;dueDate:string|null;reference:string};
export type Payment={id:string;invoiceId:string;amountPaise:number;paymentMode:PaymentMode;businessDate:string;note:string};
export type PurchaseChoice={id:string;supplier:string;ingredient:string;totalCostPaise:number;createdAt:string};
export type FinanceData={capital:CapitalEntry[];invoices:Invoice[];payments:Payment[];purchases:PurchaseChoice[];month:string};
export function parsePaise(value:unknown){
  if(typeof value!=="string"||!/^\d{1,8}(\.\d{1,2})?$/.test(value.trim()))throw new Error("Enter a valid amount with at most two decimal places.");
  const [whole,fraction=""]=value.trim().split(".");
  const paise=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  if(!Number.isSafeInteger(paise)||paise<=0||paise>2_000_000_000)throw new Error("Enter a positive amount within the supported limit.");
  return paise;
}
export function validDate(value:unknown){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error("Choose a valid date.");
  const parsed=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)throw new Error("Choose a valid date.");
  return value;
}
export function financeTotals(data:Pick<FinanceData,"capital"|"invoices"|"payments">,today:string){
  const invested=data.capital.filter(x=>x.kind==="investment").reduce((n,x)=>n+x.amountPaise,0);
  const withdrawn=data.capital.filter(x=>x.kind==="withdrawal").reduce((n,x)=>n+x.amountPaise,0);
  const supplierPaid=data.payments.reduce((n,x)=>n+x.amountPaise,0);
  const outstanding=data.invoices.reduce((n,x)=>n+x.amountPaise-x.paidPaise,0);
  const overdue=data.invoices.filter(x=>x.dueDate!==null&&x.dueDate<today).reduce((n,x)=>n+x.amountPaise-x.paidPaise,0);
  const cashMovement=data.capital.filter(x=>x.paymentMode==="cash").reduce((n,x)=>n+(x.kind==="investment"?x.amountPaise:-x.amountPaise),0)-data.payments.filter(x=>x.paymentMode==="cash").reduce((n,x)=>n+x.amountPaise,0);
  return {invested,withdrawn,supplierPaid,outstanding,overdue,cashMovement,netCapital:invested-withdrawn};
}
