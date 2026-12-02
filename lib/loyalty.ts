export function normalizeMembershipCode(value:unknown){
 if(typeof value!=="string")throw new Error("Enter a membership code.");
 const code=value.trim().toUpperCase().replaceAll("-","");
 if(!/^[A-F0-9]{12}$/.test(code))throw new Error("Enter the 12-character membership code.");
 return code;
}
export function pointsForSale(rupees:number){return Math.max(0,Math.floor(rupees/10));}
export function availablePoints(earned:number,refunded:number,spent:number){return earned-refunded-spent;}
export type Member={id:string;code:string;nickname:string;active:boolean;createdAt:string};
export type Purchase={orderNo:number;total:number;points:number;refunded:boolean;createdAt:string};
export type Reward={id:string;itemName:string;points:number;createdAt:string};
export type Membership={member:Member;points:number;purchases:Purchase[];rewards:Reward[]};
