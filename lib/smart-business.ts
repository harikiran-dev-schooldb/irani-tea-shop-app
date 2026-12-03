export type DailySummary={date:string;grossSales:number;refunds:number;netSales:number;cashSales:number;onlineSales:number;expenses:number;saleCount:number;ingredientCostPaise:number;wastagePaise:number;posClosingDifference:number|null};
export type DayValue={date:string;value:number};
export type ForecastDay={date:string;estimate:number|null;method:"weekday"|"recent-average"|"insufficient"};
export type Forecast={days:ForecastDay[];historyDays:number;positiveDays:number;wape:number|null;validationDays:number};
export function addDays(date:string,offset:number){return new Date(Date.parse(date+"T00:00:00Z")+offset*86400000).toISOString().slice(0,10);}
export function dateSeries(first:string,endExclusive:string,rows:DayValue[]):DayValue[]{
 const values=new Map(rows.map(r=>[r.date,r.value]));
 const result:DayValue[]=[];
 for(let d=first;d<endExclusive&&result.length<366;d=addDays(d,1))result.push({date:d,value:Math.max(0,values.get(d)??0)});
 return result;
}
const mean=(v:DayValue[])=>v.reduce((a,x)=>a+x.value,0)/v.length;
const weekday=(d:string)=>new Date(d+"T00:00:00Z").getUTCDay();
function estimate(history:DayValue[],target:string){
 if(history.length<7||history.filter(x=>x.value>0).length<3)return {estimate:null,method:"insufficient" as const};
 const matching=history.filter(x=>weekday(x.date)===weekday(target));
 return matching.length>=3?{estimate:mean(matching),method:"weekday" as const}:{estimate:mean(history.slice(-14)),method:"recent-average" as const};
}
/** Complete calendar days only. Zero days are recorded zeros, not proof of shop closure. */
export function forecastDemand(history:DayValue[],first:string,horizon=7):Forecast{
 const sorted=[...history].filter(x=>x.date<first).sort((a,b)=>a.date.localeCompare(b.date)).slice(-28);
 const predictions=Array.from({length:horizon},(_,i)=>{const date=addDays(first,i);return {date,...estimate(sorted,date)};});
 let actual=0,error=0,validationDays=0;
 for(let i=Math.max(7,sorted.length-7);i<sorted.length;i++){const p=estimate(sorted.slice(0,i),sorted[i].date).estimate;if(p===null)continue;actual+=sorted[i].value;error+=Math.abs(sorted[i].value-p);validationDays++;}
 return {days:predictions,historyDays:sorted.length,positiveDays:sorted.filter(x=>x.value>0).length,wape:validationDays>=5&&actual>0?error/actual*100:null,validationDays};
}
export function stockPlan(stock:number,reorderAt:number,forecast:Forecast,leadDays=7){
 const estimates=forecast.days.slice(0,leadDays).map(x=>x.estimate);
 const required=estimates.length===leadDays&&estimates.every(x=>x!==null)?estimates.reduce<number>((n,x)=>n+(x??0),0):null;
 const daily=required===null?null:required/leadDays;
 return {required,daily,daysLeft:daily!==null&&daily>0?Math.max(0,stock)/daily:null,suggested:Math.max(0,Math.ceil(Math.max(reorderAt,required??0)-stock)),status:stock<=reorderAt?"low":required!==null&&required>stock?"forecast-shortage":"ok"};
}
export type ProductPlan={id:string;name:string;stock:number;reorderAt:number;forecast:Forecast;plan:ReturnType<typeof stockPlan>};
export type IngredientPlan=ProductPlan&{unit:string;wastagePaise:number};
export type SmartReport={asOf:string;history:DayValue[];sales:Forecast;products:ProductPlan[];ingredients:IngredientPlan[];hours:{hour:number;count:number;grossSales:number}[];summary:DailySummary;archived:{summary:DailySummary;generatedAt:string}|null};
