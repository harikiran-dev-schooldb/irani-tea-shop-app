export type Profile={id:string;name:string;clerkUserId:string|null;role:"employee"|"cashier";active:boolean;monthlySalaryPaise:number;shiftStart:string;shiftEnd:string};
export type Attendance={id:string;staffId:string;businessDate:string;checkIn:string;checkOut:string|null;recordedBy:string};
export type Payroll={id:string;staffId:string;kind:"salary"|"advance";amountPaise:number;payMonth:string;businessDate:string;paymentMode:"cash"|"online";note:string};
export type Audit={id:string;actorId:string;action:string;targetId:string;createdAt:string};
export type StaffData={profiles:Profile[];attendance:Attendance[];payroll:Payroll[];audit:Audit[];staffAccessEnabled:boolean};
export function validShift(start:unknown,end:unknown){
 const valid=(x:unknown):x is string=>typeof x==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 if(!valid(start)||!valid(end)||start===end)throw new Error("Choose distinct valid shift times.");
 return {shiftStart:start,shiftEnd:end};
}
export function workedMinutes(inTime:string,outTime:string|null){
 if(!outTime)return null;
 return Math.max(0,Math.floor((Date.parse(outTime)-Date.parse(inTime))/60000));
}
export function payrollTotals(entries:Payroll[],staffId:string){
 return entries.filter(x=>x.staffId===staffId).reduce((acc,x)=>({...acc,[x.kind]:acc[x.kind]+x.amountPaise}),{salary:0,advance:0});
}
