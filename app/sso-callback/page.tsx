"use client";

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";
import SessionLoading from "@/components/SessionLoading";

export default function GoogleCallbackPage() {
  return <>
    <AuthenticateWithRedirectCallback
      transferable={false}
      signInUrl="/login-unavailable"
      signUpUrl="/login-unavailable"
      continueSignUpUrl="/login-unavailable"
      firstFactorUrl="/login-unavailable"
      secondFactorUrl="/login-unavailable"
      verifyEmailAddressUrl="/login-unavailable"
      verifyPhoneNumberUrl="/login-unavailable"
      resetPasswordUrl="/login-unavailable"
      signInForceRedirectUrl="/"
      signUpForceRedirectUrl="/login-unavailable"
    />
    <SessionLoading activating/>
  </>;
}
