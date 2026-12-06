"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { SignIn, useAuth } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import {
  ArrowRight,
  BarChart3,
  Check,
  Clock3,
  LoaderCircle,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import Image from "next/image";
import SessionLoading from "@/components/SessionLoading";
import {authScreen} from "@/lib/auth-screen";

type Step = "phone" | "code" | "accounts";
type Account = { id: string; name?: string; role?: string };
type VerifyResponse = {
  error?: string;
  token?: string;
  requiresAccountSelection?: boolean;
  challengeId?: string;
  accounts?: Account[];
};

async function readResponse(response: Response): Promise<VerifyResponse> {
  const result = (await response.json().catch(() => ({}))) as VerifyResponse;
  if (!response.ok) {
    if (response.status === 404 && result.error === "School not found.") {
      throw new Error("WhatsApp sign-in is unavailable because the linked SchoolDB workspace no longer exists. Use direct account sign-in instead.");
    }
    throw new Error(result.error || "Could not complete sign in.");
  }
  return result;
}

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Could not complete sign in. Please try again.";
}

export default function WhatsAppAuthGate({ children }: { children: ReactNode }) {
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { isLoaded: signInLoaded, signIn, setActive } = useSignIn();
  const [step, setStep] = useState<Step>("phone");
  const [loginMethod, setLoginMethod] = useState<"clerk" | "whatsapp">("clerk");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(
      () => setResendSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const screen = authScreen(authLoaded, isSignedIn, signInLoaded, activating);
  if (screen === "workspace") return children;
  if (screen === "loading") return <SessionLoading activating={activating}/>;

  async function activateTicket(ticket: string) {
    if (!signInLoaded || !signIn || !setActive) {
      throw new Error(
        "Secure sign-in is not ready on this domain. Open the shop’s schooldb.co.in web address and try again.",
      );
    }
    const attempt = await signIn.create({ strategy: "ticket", ticket });
    if (attempt.status !== "complete" || !attempt.createdSessionId) {
      throw new Error("Clerk could not create your session.");
    }
    setActivating(true);
    try {
      await setActive({ session: attempt.createdSessionId });
      // Do not retain an old OTP challenge or activation state for a later sign-out.
      changeNumber();
      setPhone("");
    } finally {
      setActivating(false);
    }
  }

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await readResponse(
        await fetch("/api/auth/whatsapp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone }),
        }),
      );
      setOtp("");
      setStep("code");
      setResendSeconds(60);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit WhatsApp code.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await readResponse(
        await fetch("/api/auth/whatsapp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "VERIFY", phone, otp }),
        }),
      );
      if (result.token) {
        await activateTicket(result.token);
        return;
      }
      if (result.requiresAccountSelection && result.challengeId) {
        setChallengeId(result.challengeId);
        setAccounts(result.accounts ?? []);
        setStep("accounts");
        return;
      }
      throw new Error("The sign-in response was incomplete.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function chooseAccount(accountId: string) {
    setLoading(true);
    setError("");
    try {
      const result = await readResponse(
        await fetch("/api/auth/whatsapp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "SELECT", challengeId, accountId }),
        }),
      );
      if (!result.token) throw new Error("The sign-in response was incomplete.");
      await activateTicket(result.token);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  function switchLoginMethod(method: "clerk" | "whatsapp") {
    changeNumber();
    setLoginMethod(method);
  }

  function changeNumber() {
    setStep("phone");
    setOtp("");
    setAccounts([]);
    setChallengeId("");
    setResendSeconds(0);
    setError("");
  }

  return (
    <main className="auth-page premium-auth">
      <div className="premium-auth-shell">
        <aside className="premium-auth-story">
          <div className="premium-auth-brand-row">
            <section className="auth-brand" aria-label="Irani Tea">
              <Image src="/icon.svg" width={96} height={96} alt="Irani Tea logo" priority />
              <div>
                <p>Shop manager</p>
                <h1>Irani Tea</h1>
                <span>Counter & business workspace</span>
              </div>
            </section>
            <span className="premium-auth-live"><i /> Ready for service</span>
          </div>

          <div className="premium-auth-copy">
            <p className="premium-auth-kicker">Built for the daily rush</p>
            <h2>Run the counter.<br /><span>Know the numbers.</span></h2>
            <p>Orders, stock and daily performance—clear, connected and ready when the shutters open.</p>
          </div>

          <div className="premium-auth-features">
            {[
              { Icon: ShoppingBag, title: "Counter", description: "Faster billing and receipts" },
              { Icon: Package, title: "Stock", description: "Ingredients under control" },
              { Icon: BarChart3, title: "Insights", description: "A clearer view of every day" },
            ].map(({ Icon, title, description }) => (
              <div key={title}>
                <span><Icon size={19} /></span>
                <div><strong>{title}</strong><p>{description}</p></div>
              </div>
            ))}
          </div>

          <div className="premium-auth-story-foot">
            <small className="premium-auth-credit">Irani Tea · Powered by SchoolDB</small>
            <span><Clock3 size={14} /> Built for every shift</span>
          </div>
        </aside>

        <section className="auth-card">
        <div className="premium-auth-mobile-brand"><Image src="/icon.svg" width={48} height={48} alt="" priority /><div><strong>Irani Tea</strong><small>Counter & business workspace</small></div></div>
        <div className="auth-heading">
          <span><ShieldCheck size={19} /></span>
          <div>
            <p>{loginMethod === "clerk" || step === "phone" ? "Secure staff sign in" : "Identity verification"}</p>
            <h2>
              {(loginMethod === "clerk" || step === "phone") && "Welcome back"}
              {loginMethod === "whatsapp" && step === "code" && "Check your WhatsApp"}
              {loginMethod === "whatsapp" && step === "accounts" && "Choose your workspace"}
            </h2>
            <p className="premium-auth-description">{loginMethod === "clerk" ? "Sign in with your existing authorized account. Use your registered shop email." : step === "phone" ? "Use your registered mobile number to open the shop workspace." : step === "code" ? "Enter the 6-digit code sent to your registered number." : "Select the Irani Tea account you want to open."}</p>
          </div>
        </div>

        {loginMethod === "clerk" ? (
          <div className="auth-direct-signin">
            <SignIn routing="hash" forceRedirectUrl="/" appearance={{ elements: { rootBox: { width: "100%" }, cardBox: { width: "100%", maxWidth: "100%", boxShadow: "none" } } }} />
            <div className="auth-links">
              <button type="button" onClick={() => switchLoginMethod("whatsapp")}>Use WhatsApp sign-in instead</button>
            </div>
          </div>
        ) : (
          <>
          <div className="auth-links auth-method-link">
            <button type="button" disabled={loading} onClick={() => switchLoginMethod("clerk")}>Use direct account sign-in</button>
          </div>
        {step === "phone" ? (
          <form onSubmit={sendCode} className="auth-form">
            <label htmlFor="phone">Mobile number</label>
            <div className="auth-phone-field">
              <Phone size={19} />
              <span>+91</span>
              <input
                id="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="98765 43210"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value.replace(/\D/g, "").slice(-10));
                  setError("");
                }}
              />
            </div>
            <p className="auth-help">We’ll send a 6-digit code to your registered WhatsApp number.</p>
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <button className="auth-submit" disabled={loading}>
              {loading ? <LoaderCircle className="spinning" /> : <MessageCircle />}
              Continue with WhatsApp
              {!loading ? <ArrowRight className="auth-submit-arrow" /> : null}
            </button>
          </form>
        ) : null}

        {step === "code" ? (
          <form onSubmit={verifyCode} className="auth-form">
            <p className="auth-sent">Code sent to <strong>+91 {phone}</strong></p>
            <label htmlFor="otp">WhatsApp code</label>
            <input
              id="otp"
              className="auth-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={otp}
              onChange={(event) => {
                setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              autoFocus
            />
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <button className="auth-submit" disabled={loading}>
              {loading ? <LoaderCircle className="spinning" /> : <Check />}
              Verify and sign in
            </button>
            <div className="auth-links">
              <button type="button" onClick={changeNumber}>Change number</button>
              <button
                type="button"
                disabled={loading || resendSeconds > 0}
                onClick={() => void sendCode()}
              >
                {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend code"}
              </button>
            </div>
          </form>
        ) : null}

        {step === "accounts" ? (
          <div className="auth-form">
            <p className="auth-help">This number has more than one account. Select the Irani Tea account.</p>
            <div className="auth-accounts">
              {accounts.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void chooseAccount(account.id)}
                >
                  <span>{account.name || "Shop account"}</span>
                  <small>{account.role?.replaceAll("_", " ") || "Staff"}</small>
                </button>
              ))}
            </div>
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            {loading ? <LoaderCircle className="auth-account-loader spinning" /> : null}
            <div className="auth-links"><button type="button" onClick={changeNumber}>Use another number</button></div>
          </div>
        ) : null}
          </>
        )}
          <div className="premium-auth-trust">
            <span><ShieldCheck size={15} /> Secure access</span>
            <i aria-hidden="true" />
            <span>Authorized staff only</span>
          </div>
          <p className="premium-auth-mobile-credit">Irani Tea · Powered by SchoolDB</p>
        </section>
      </div>
    </main>
  );
}
