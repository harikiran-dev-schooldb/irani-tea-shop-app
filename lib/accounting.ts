export const accountingKeys=["cashSales","onlineSales","cashExpenses","onlineExpenses","cashStockPurchases","onlineStockPurchases","cashInvestments","onlineInvestments","cashWithdrawals","onlineWithdrawals","cashSuppliers","onlineSuppliers","cashSalaries","onlineSalaries","cashAdvances","onlineAdvances","cogs","wastage"] as const;
export type AccountingKey=typeof accountingKeys[number];
export type Amounts=Record<AccountingKey,number>;
export type AccountingDay=Amounts & {date:string};
export type AccountingClosing={businessDate:string;openingPaise:number;cashMovementPaise:number;expectedPaise:number;actualPaise:number;differencePaise:number;closedAt:string};
export type AccountingReport={month:string;days:AccountingDay[];closings:AccountingClosing[]};
export function zeroAmounts():Amounts{return Object.fromEntries(accountingKeys.map(k=>[k,0])) as Amounts;}
export function addAmounts(rows:Amounts[]):Amounts{
 const result=zeroAmounts();
 for(const row of rows)for(const key of accountingKeys)result[key]+=row[key];
 return result;
}
export function accountingTotals(a:Amounts){
 const netSales=a.cashSales+a.onlineSales,expenses=a.cashExpenses+a.onlineExpenses,salary=a.cashSalaries+a.onlineSalaries,advances=a.cashAdvances+a.onlineAdvances;
 const cashMovement=a.cashSales-a.cashExpenses-a.cashStockPurchases+a.cashInvestments-a.cashWithdrawals-a.cashSuppliers-a.cashSalaries-a.cashAdvances;
 const onlineMovement=a.onlineSales-a.onlineExpenses-a.onlineStockPurchases+a.onlineInvestments-a.onlineWithdrawals-a.onlineSuppliers-a.onlineSalaries-a.onlineAdvances;
 return {netSales,expenses,stockPurchases:a.cashStockPurchases+a.onlineStockPurchases,salary,advances,investments:a.cashInvestments+a.onlineInvestments,withdrawals:a.cashWithdrawals+a.onlineWithdrawals,supplierPayments:a.cashSuppliers+a.onlineSuppliers,cashMovement,onlineMovement,combinedMovement:cashMovement+onlineMovement,estimatedResult:netSales-expenses-a.cogs-a.wastage-salary};
}
export function parseClosingPaise(value:unknown){
 if(typeof value!=="string"||!/^\d{1,10}(\.\d{1,2})?$/.test(value.trim()))throw new Error("Enter a non-negative amount with up to two decimals.");
 const [whole,fraction=""]=value.trim().split(".");
 const amount=Number(whole)*100+Number(fraction.padEnd(2,"0"));
 if(!Number.isSafeInteger(amount)||amount>1000000000000)throw new Error("Amount exceeds closing limit.");
 return amount;
}
