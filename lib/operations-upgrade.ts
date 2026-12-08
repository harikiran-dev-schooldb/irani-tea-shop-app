
export const stockReceiptMigration=1796710000000;
export const attachmentLimit=500000;
export type StockLine={ingredientId:string;quantity:number;costPaise:number};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validId(value:unknown):value is string{return typeof value==="string"&&uuid.test(value);}
export function receiptTotal(lines:StockLine[]){
 if(!Array.isArray(lines)||!lines.length||lines.length>30)throw Error("Choose 1–30 stock lines.");
 if(new Set(lines.map(x=>x.ingredientId.toLowerCase())).size!==lines.length)throw Error("Combine duplicate ingredients.");
 let total=0;
 for(const x of lines){if(!validId(x.ingredientId)||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>1000000||!Number.isSafeInteger(x.costPaise)||x.costPaise<1||x.costPaise>200000000)throw Error("Invalid stock quantity or cost.");total+=x.costPaise;}
 if(total>200000000||total%100!==0)throw Error("Total must be whole rupees, up to ₹20,00,000.");
 return total;
}
export function inputPaise(value:string){
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim()))throw Error("Use rupees with up to two decimal places.");
 const [whole,frac=""]=value.trim().split(".");return Number(whole)*100+Number(frac.padEnd(2,"0"));
}
export function lineRecipeCost(menuId:string|null|undefined,quantity:number,recipes:readonly {menuItemId:string;ingredientId:string;quantity:number}[],ingredients:ReadonlyMap<string,{unitCostPaise:number;batchTracked:boolean}>){
 if(!menuId||!Number.isSafeInteger(quantity)||quantity<1)return null;
 const lines=recipes.filter(r=>r.menuItemId===menuId);if(!lines.length)return null;
 let cost=0;
 for(const line of lines){const i=ingredients.get(line.ingredientId);if(!i||i.batchTracked||i.unitCostPaise<=0)return null;cost+=line.quantity*i.unitCostPaise*quantity;}
 return Number.isSafeInteger(cost)&&cost>=0?cost:null;
}
export function marginStatus(pricePaise:number,costPaise:number|null,target=50){
 if(!pricePaise||costPaise===null)return {margin:null,level:"unknown" as const};
 const margin=(pricePaise-costPaise)/pricePaise*100;
 return {margin,level:margin<0?"loss" as const:margin<target?"low" as const:"healthy" as const};
}
