export function authoritativeGoogleEmail(claims:{email?:unknown;email_verified?:unknown;hd?:unknown}):string|null{
 if(claims.email_verified!==true||typeof claims.email!=="string")return null;
 const email=claims.email.trim().toLowerCase();
 if(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
 const domain=email.split("@")[1];
 return domain==="gmail.com"||(typeof claims.hd==="string"&&claims.hd.toLowerCase()===domain)?email:null;
}
export function uniqueExistingGoogleAccount<T extends {emailAddresses:{emailAddress:string;verification?:{status:string}|null}[]}>(accounts:readonly T[],email:string):T|null{
 const matches=accounts.filter(account=>account.emailAddresses.some(entry=>entry.verification?.status==="verified"&&entry.emailAddress.toLowerCase()===email));
 return matches.length===1?matches[0]:null;
}
