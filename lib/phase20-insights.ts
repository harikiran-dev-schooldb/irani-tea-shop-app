import {forecastDemand, type DayValue, type SmartReport} from "./smart-business";

export function ownerInsights(report:SmartReport, expenses:DayValue[]){
 const outlook=forecastDemand(report.history,report.asOf,30);
 const total=(days:typeof outlook.days)=>days.every(d=>d.estimate!==null)?days.reduce((s,d)=>s+(d.estimate??0),0):null;
 const previous=report.history.slice(-14,-7),recent=report.history.slice(-7);
 const sum=(rows:DayValue[])=>rows.reduce((s,d)=>s+d.value,0);
 const change=previous.length===7&&recent.length===7&&sum(previous)>0?(sum(recent)/sum(previous)-1)*100:null;
 const expenseForecast=forecastDemand(expenses,report.asOf,7);
 const expenseTotal=total(expenseForecast.days);
 const salesTotal=total(outlook.days.slice(0,7));
 const baseline=expenses.slice(0,-1).slice(-14);
 const average=baseline.length?sum(baseline)/baseline.length:0;
 return {tomorrow:outlook.days[1]?.estimate??null,sevenDay:salesTotal,thirtyDay:total(outlook.days),wape:outlook.wape,change,expenseTotal,operatingCashProxy:salesTotal===null||expenseTotal===null?null:salesTotal-expenseTotal,forecastDays:outlook.days,expenseAlert:baseline.length>=7&&average>0&&report.summary.expenses>average*2,stock:[...report.ingredients,...report.products].filter(x=>x.plan.status!=="ok").map(x=>({name:x.name,quantity:x.plan.suggested,unit:"unit" in x&&typeof x.unit==="string"?x.unit:"pcs"})),cashDifference:report.summary.posClosingDifference};
}
