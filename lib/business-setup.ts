
export const setupMigration=1796721000000;
export type BaseUnit="ml"|"g"|"pcs";
export const catalogue:readonly {name:string;unit:BaseUnit}[]=[
 {name:"Milk",unit:"ml"},{name:"Tea powder",unit:"g"},{name:"Sugar",unit:"g"},{name:"Coffee powder",unit:"g"},{name:"Horlicks",unit:"g"},{name:"Boost",unit:"g"},{name:"Lemons",unit:"pcs"},{name:"Ginger",unit:"g"},{name:"Osmania biscuits",unit:"pcs"},{name:"Paper cups",unit:"pcs"},{name:"Water bottle 500 ml",unit:"pcs"},{name:"Water bottle 1 litre",unit:"pcs"}];
export type OpeningStock={name:string;unit:BaseUnit;quantity:number;unitCostPaise:number;reorderAt:number};
export function convertQuantity(amount:string,unit:string,base:BaseUnit,packSize=1){
 if(!/^\d{1,7}(\.\d{1,3})?$/.test(amount.trim()))throw Error("Enter a positive quantity with up to three decimals.");
 const factor=unit===base?1:unit==="kg"&&base==="g"||unit==="l"&&base==="ml"?1000:unit==="pack"&&base==="pcs"&&Number.isSafeInteger(packSize)&&packSize>0?packSize:0;
 const n=Number(amount)*factor,rounded=Math.round(n);
 if(!factor||Math.abs(n-rounded)>1e-7||rounded<0||rounded>1000000)throw Error("Invalid conversion to whole base units.");
 return rounded;
}
export function openingCost(totalRupees:string,quantity:number){
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(totalRupees.trim()))throw Error("Enter actual opening stock value in rupees.");
 const paise=Math.round(Number(totalRupees)*100);
 if(!quantity){if(paise!==0)throw Error("Zero stock must have zero opening value.");return 0;}
 const value=Math.round(paise/quantity);
 if(value<=0||value>200000000)throw Error("Opening value is too low or too large for the current paise-per-base-unit ledger.");
 return value;
}
// RFC-style comma-separated rows with quoted values; no formulas or executable spreadsheet content.
export function parseStockCsv(raw:string):OpeningStock[]{
 if(raw.length>100000)throw Error("CSV is too large.");
 const rows:string[][]=[];let row:string[]=[],cell="",quoted=false;
 for(let i=0;i<raw.length;i++){const c=raw[i];if(quoted){if(c==='"'&&raw[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"'&&!cell)quoted=true;else if(c===","){row.push(cell);cell="";}else if(c==="\n"){row.push(cell.replace(/\r$/,""));rows.push(row);row=[];cell="";}else cell+=c;}
 if(quoted)throw Error("Unclosed CSV quote.");if(cell||row.length){row.push(cell.replace(/\r$/,""));rows.push(row);}
 const header=rows.shift()?.map(x=>x.trim().replace(/^\uFEFF/,"").toLowerCase()).join(",");
 if(header!=="name,unit,quantity,opening_value_rupees,reorder_at")throw Error("Use the supplied CSV template.");
 const result=rows.filter(r=>r.some(x=>x.trim())).map(r=>{
 if(r.length!==5)throw Error("Each row needs five columns.");
 const [name,unit,qty,value,reorder]=r.map(x=>x.trim());
 if(!name||name.length>80||/^[=+@-]/.test(name)||!["ml","g","pcs"].includes(unit)||!/^\d+$/.test(qty)||!/^\d+$/.test(reorder))throw Error("Invalid CSV stock row.");
 const base=unit as BaseUnit,quantity=convertQuantity(qty,base,base),reorderAt=convertQuantity(reorder,base,base);
 return {name,unit:base,quantity,unitCostPaise:openingCost(value,quantity),reorderAt};
 });
 if(!result.length||result.length>100||new Set(result.map(r=>r.name.toLowerCase())).size!==result.length)throw Error("Use 1–100 distinct stock names.");return result;
}
