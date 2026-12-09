import {createHash,createPrivateKey,createPublicKey,sign} from "node:crypto";

// Restrict outbound requests to known browser push providers; no arbitrary hosts or redirects.
export function pushEndpoint(value:unknown):string|null{
 if(typeof value!=="string"||value.length>2048)return null;
 try{
 const u=new URL(value),host=u.hostname;
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||u.pathname==="/")return null;
 if(!["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(host)&&!/^([a-z0-9-]+\.)+notify\.windows\.com$/.test(host))return null;
 return u.href;
 }catch{return null;}
}
export const endpointHash=(endpoint:string)=>createHash("sha256").update(endpoint).digest("hex");
const encode=(value:object)=>Buffer.from(JSON.stringify(value)).toString("base64url");
export function pushConfig(env:NodeJS.ProcessEnv=process.env){
 try{
 const key=createPrivateKey({key:JSON.parse(env.PWA_VAPID_PRIVATE_JWK??""),format:"jwk"});
 const pub=createPublicKey(key).export({format:"jwk"});
 if(pub.kty!=="EC"||pub.crv!=="P-256"||!pub.x||!pub.y)return null;
 const publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(pub.x,"base64url"),Buffer.from(pub.y,"base64url")]).toString("base64url");
 const subject=env.PWA_VAPID_SUBJECT?.trim();
 if(!subject)return null;
 const contact=new URL(subject);if(!["https:","mailto:"].includes(contact.protocol)||contact.username||contact.password||contact.hash||(contact.protocol==="mailto:"&&!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject)))return null;
 return {key,publicKey,subject};
 }catch{return null;}
}
export function vapidAuthorization(endpoint:string,config:NonNullable<ReturnType<typeof pushConfig>>,now=Date.now()){
 const claims=encode({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+3600,sub:config.subject});
 const input=encode({typ:"JWT",alg:"ES256"})+"."+claims;
 const sig=sign("sha256",Buffer.from(input),{key:config.key,dsaEncoding:"ieee-p1363"}).toString("base64url");
 return "vapid t="+input+"."+sig+", k="+config.publicKey;
}
