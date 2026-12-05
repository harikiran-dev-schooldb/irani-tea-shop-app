export type RecipeCost={id:string;name:string;pricePaise:number;recipeCostPaise:number;recipeCount:number;unknownCostCount:number;quantity:number;grossRevenuePaise:number;historicalCostPaise:number};
export type OwnerReport={month:string;today:string;financial:{netSales:number;expenses:number;salary:number;cogs:number;wastage:number;result:number};expenses:{category:string;amountPaise:number}[];products:RecipeCost[];alerts:{label:string;count:number}[];lastSummary:{date:string;netSales:number;expenses:number;grossSales:number;refunds:number}|null;branch:{name:string;code:string;directory:{name:string;url:string}[]};integrations:{whatsapp:boolean;paytm:boolean;lastDelivery:{date:string;status:string}|null}};
export function breakEven(input:{fixedPaise:number;variablePercent:number;targetPaise:number;days:number}){
 const {fixedPaise,variablePercent,targetPaise,days}=input;
 if(![fixedPaise,variablePercent,targetPaise,days].every(Number.isFinite)||fixedPaise<0||targetPaise<0||variablePercent<0||variablePercent>=100||days<1||days>31)return null;
 const ratio=1-variablePercent/100,monthly=Math.ceil(fixedPaise/ratio),target=Math.ceil((fixedPaise+targetPaise)/ratio);
 return {ratio,monthly,target,daily:Math.ceil(monthly/days),dailyTarget:Math.ceil(target/days)};
}
export function productMargin(product:RecipeCost,extraPaise:number,targetMargin:number){
 if(product.recipeCount===0||product.unknownCostCount>0||extraPaise<0||!Number.isFinite(extraPaise)||!Number.isFinite(targetMargin)||targetMargin<0||targetMargin>=100||product.pricePaise<=0)return null;
 const cost=product.recipeCostPaise+extraPaise,contribution=product.pricePaise-cost;
 return {cost,contribution,margin:contribution/product.pricePaise*100,suggestedPricePaise:Math.ceil(cost/(1-targetMargin/100)/100)*100};
}
export function branchDirectory(raw:string|undefined){
 try{const values:unknown=JSON.parse(raw??"[]");if(!Array.isArray(values)||values.length>30)return [];const out:{name:string;url:string}[]=[];
 for(const value of values){if(!value||typeof value!=="object"||typeof value.name!=="string"||typeof value.url!=="string")continue;const url=new URL(value.url);if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.pathname!=="/")continue;const name=value.name.trim().slice(0,80);if(name&&!out.some(x=>x.url===url.origin))out.push({name,url:url.origin});}return out;
 }catch{return [];}
}
