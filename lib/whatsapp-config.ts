type Env=Record<string,string|undefined>;
// Explicit legacy names remain supported. Conflicting values fail closed.
function credential(env:Env,primary:string,alias:string){
 const a=env[primary]?.trim(),b=env[alias]?.trim();
 return a&&b&&a!==b?null:a||b||null;
}
export function dailyWhatsAppConfig(env:Env){
 const token=credential(env,"WHATSAPP_ACCESS_TOKEN","META_WA_TOKEN"),phoneId=credential(env,"WHATSAPP_PHONE_NUMBER_ID","META_PHONE_NUMBER_ID");
 const version=env.WHATSAPP_GRAPH_VERSION??"",recipient=env.WHATSAPP_OWNER_RECIPIENT??"",template=env.WHATSAPP_DAILY_TEMPLATE??"",language=env.WHATSAPP_TEMPLATE_LANGUAGE??"";
 if(env.SHOP_WHATSAPP_REPORTS_ENABLED!=="true"||env.SHOP_WHATSAPP_OWNER_CONSENT!=="true"||!token||!phoneId||!/^\d{5,30}$/.test(phoneId)||!/^v\d+\.\d+$/.test(version)||!/^\d{8,15}$/.test(recipient)||!/^[a-z0-9_]{1,100}$/.test(template)||! /^[a-z]{2,3}(_[A-Z]{2})?$/.test(language))return null;
 return {token,phoneId,version,recipient,template,language};
}

function customerOtpWhatsAppBaseConfig(env:Env){
 const token=credential(env,"WHATSAPP_ACCESS_TOKEN","META_WA_TOKEN"),phoneId=credential(env,"WHATSAPP_PHONE_NUMBER_ID","META_PHONE_NUMBER_ID");
 const version=env.WHATSAPP_GRAPH_VERSION?.trim()??"",template=env.WHATSAPP_CUSTOMER_OTP_TEMPLATE?.trim()??"",language=env.WHATSAPP_CUSTOMER_OTP_LANGUAGE?.trim()||"en_US";
 if(!token||!phoneId||!/^[0-9]{5,30}$/.test(phoneId)||!/^v\d+\.\d+$/.test(version)||!/^[a-z0-9_]{1,100}$/.test(template)||!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language))return null;
 return {token,phoneId,version,template,language};
}
export function customerOtpWhatsAppConfig(env:Env){
 return env.WHATSAPP_CUSTOMER_OTP_READY==="true"?customerOtpWhatsAppBaseConfig(env):null;
}

export function customerOtpTemplateAdminConfig(env:Env){
 const messaging=customerOtpWhatsAppBaseConfig(env),wabaId=credential(env,"WHATSAPP_BUSINESS_ACCOUNT_ID","META_WABA_ID");
 if(!messaging||!wabaId||!/^[0-9]{5,30}$/.test(wabaId))return null;
 return {...messaging,wabaId};
}
