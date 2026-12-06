// A pending/unknown Clerk session is never evidence of a signed-out user.
export function authScreen(authLoaded:boolean|undefined,signedIn:boolean|undefined,signInLoaded:boolean|undefined,activating=false):"workspace"|"loading"|"login" {
 if(authLoaded===true&&signedIn===true)return "workspace";
 if(authLoaded!==true||signedIn!==false||signInLoaded!==true||activating)return "loading";
 return "login";
}
