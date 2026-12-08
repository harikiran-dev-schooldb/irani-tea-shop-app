export type ShopRole="owner"|"manager"|"cashier";
export type LinkedStaff={role:string;active:boolean};
export function resolveShopRole(input:{legacyAllowed:boolean;explicitOwner:boolean;staffEnabled:boolean;staff?:LinkedStaff}):ShopRole|null{
 if(input.legacyAllowed&&input.explicitOwner)return "owner";
 if(input.staffEnabled&&input.staff)return input.staff.active&&input.staff.role==="cashier"?"cashier":null;
 return input.legacyAllowed?"manager":null;
}
export function canUseShopAction(role:ShopRole,kind:string){return role!=="cashier"||kind==="order";}
export function canUseView(role:ShopRole|undefined,view:string){
 if(!role)return false;
 if(role==="cashier")return view==="storefront";
 if(view==="cash-register"||view==="business-setup"||view==="paytm"||view==="owner-suite"||view==="reconciliation"||view==="purchase-orders"||view==="staff"||view==="finance"||view==="refunds"||view==="accounting")return role==="owner";
 return true;
}
