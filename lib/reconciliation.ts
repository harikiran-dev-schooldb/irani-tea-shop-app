export type StatementRow={date:string;reference:string;amountPaise:number};
export type Credit={id:string;account:string;reference:string;date:string;amountPaise:number;excludedReason:string|null;saleId:string|null};
export type Sale={id:string;date:string;amountPaise:number;orderNo:number|null;creditId:string|null;refund:boolean};
export type ReconciliationEvent={id:string;kind:string;detail:Record<string,unknown>;createdAt:string};
export type ReconciliationReport={month:string;today:string;credits:Credit[];sales:Sale[];events:ReconciliationEvent[]};
export function accountAlias(value:unknown){const alias=typeof value==="string"?value.trim().toLowerCase():"";if(!/^[a-z0-9][a-z0-9 _-]{0,39}$/.test(alias))throw Error("Use a stable account nickname, 1–40 letters, digits, spaces, hyphens or underscores.");return alias;}
export function statementDate(value:unknown,today:string){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"2000-01-01"||value>today||!Number.isFinite(Date.parse(value+"T00:00:00Z"))||new Date(value+"T00:00:00Z").toISOString().slice(0,10)!==value)throw Error("Use a valid YYYY-MM-DD date, not in the future.");return value;
}
export function statementReference(value:unknown){const ref=typeof value==="string"?value.trim().toUpperCase():"";if(!/^[A-Z0-9][A-Z0-9._:/-]{0,79}$/.test(ref))throw Error("Enter a unique bank/UPI reference (1–80 letters, digits, . _ : / -).");return ref;}
export function statementAmount(value:unknown){if(typeof value!=="string"||!/^\d{1,8}(\.\d{1,2})?$/.test(value.trim()))throw Error("Amount must be a positive rupee value with up to two decimal places.");const [whole,fraction=""]=value.trim().split(".");const n=Number(whole)*100+Number(fraction.padEnd(2,"0"));if(n<=0||n>2000000000)throw Error("Amount outside supported range.");return n;}
function csvFields(line:string){
 const fields:string[]=[];let i=0;
 while(i<=line.length){let value="";if(line[i]==='"'){i++;let closed=false;while(i<line.length){if(line[i]==='"'){if(line[i+1]==='"'){value+='"';i+=2;}else{i++;closed=true;break;}}else value+=line[i++];}if(!closed||i<line.length&&line[i]!==",")throw Error("Invalid quoted CSV field.");}else{while(i<line.length&&line[i]!==","){if(line[i]==='"')throw Error("Invalid CSV quote.");value+=line[i++];}}fields.push(value.trim());if(i===line.length)break;i++;}
 return fields;
}
export function parseStatement(text:string,today:string):StatementRow[]{
 if(text.length>150000)throw Error("CSV exceeds 150 KB.");
 const lines=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(l=>l.trim());
 if(lines.length<2||lines.length>251)throw Error("Import 1–250 credit rows at a time.");
 const header=csvFields(lines[0]).map(x=>x.toLowerCase());if(header.join(",")!=="date,reference,amount")throw Error("Expected CSV header: date,reference,amount.");
 return lines.slice(1).map((line,i)=>{try{const fields=csvFields(line);if(fields.length!==3)throw Error("Expected exactly 3 columns.");return {date:statementDate(fields[0],today),reference:statementReference(fields[1]),amountPaise:statementAmount(fields[2])};}catch(e){throw Error("Row "+(i+2)+": "+(e instanceof Error?e.message:"Invalid credit"));}});
}
export function candidateSales(credit:Credit,sales:Sale[]){if(credit.saleId||credit.excludedReason)return [];return sales.filter(s=>!s.creditId&&!s.refund&&s.amountPaise===credit.amountPaise&&Math.abs(Date.parse(s.date+"T00:00:00Z")-Date.parse(credit.date+"T00:00:00Z"))<=86400000);}
export function dailyReconciliation(report:ReconciliationReport){
 const map=new Map<string,{date:string;gross:number;refunds:number;credits:number;matched:number;unmatchedCredits:number;unmatchedSales:number;excluded:number}>();
 const get=(date:string)=>{let d=map.get(date);if(!d){d={date,gross:0,refunds:0,credits:0,matched:0,unmatchedCredits:0,unmatchedSales:0,excluded:0};map.set(date,d);}return d;};
 for(const c of report.credits){const d=get(c.date);if(c.excludedReason)d.excluded+=c.amountPaise;else{d.credits+=c.amountPaise;if(c.saleId)d.matched+=c.amountPaise;else d.unmatchedCredits+=c.amountPaise;}}
 for(const s of report.sales.filter(s=>s.date.startsWith(report.month+"-"))){const d=get(s.date);if(s.refund)d.refunds+=Math.abs(s.amountPaise);else{d.gross+=s.amountPaise;if(!s.creditId)d.unmatchedSales+=s.amountPaise;}}
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
