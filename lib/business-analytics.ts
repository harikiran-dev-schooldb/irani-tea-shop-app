export type AnnualMonth = {month:string; sales:number; cash:number; online:number; expenses:number; saleCount:number; orders:number; cogs:number; wastage:number; purchases:number};
export type Forecast = {id:string;name:string;unit:string;stock:number;reorderAt:number;used:number;daily:number;daysLeft:number|null;suggested:number};
export function forecastStock(input:{id:string;name:string;unit:string;stock:number;reorderAt:number;used:number},days=28,leadDays=7):Forecast{
  const daily=Math.max(0,input.used)/days;
  return {...input,daily,daysLeft:daily>0?Math.max(0,input.stock)/daily:null,suggested:Math.max(0,Math.ceil(Math.max(input.reorderAt,daily*leadDays)-input.stock))};
}
export function financialMetrics(m:AnnualMonth){
  const profit=m.sales-m.expenses-m.cogs-m.wastage;
  return {net:m.sales-m.expenses,profit,margin:m.sales>0?profit/m.sales*100:null,averageSale:m.saleCount>0?m.sales/m.saleCount:null};
}
export function percentChange(current:number,prior:number){return prior>0?(current-prior)/prior*100:null;}
export type AnnualReport = {year:number;months:AnnualMonth[];hours:{hour:number;sales:number;count:number}[];products:{name:string;quantity:number;revenue:number}[];suppliers:{name:string;total:number;count:number}[];forecast:Forecast[];closing:{count:number;difference:number;shortage:number;overage:number};forecastDays:number;forecastAsOf:string};
