"use client";

import { useState, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import { BarChart3, Clock3, LoaderCircle, Package, ShieldCheck, ShoppingBag } from "lucide-react";
import Image from "next/image";
import SessionLoading from "@/components/SessionLoading";
import { authScreen } from "@/lib/auth-screen";

export default function WhatsAppAuthGate({ children }: { children: ReactNode }) {
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { isLoaded: signInLoaded, signIn } = useSignIn();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const screen = authScreen(authLoaded, isSignedIn, signInLoaded);
  if (screen === "workspace") return children;
  if (screen === "loading") return <SessionLoading activating={false}/>;

  async function googleSignIn() {
    if (loading || !signIn) return;
    setLoading(true);
    setError("");
    try {
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: new URL("/sso-callback", window.location.origin).href,
        redirectUrlComplete: new URL("/", window.location.origin).href,
      });
    } catch {
      setError("Google sign-in could not start. Please try again or contact the shop owner.");
      setLoading(false);
    }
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
          <span><ShieldCheck size={19}/></span>
          <div><p>Secure staff sign in</p><h2>Welcome back</h2><p className="premium-auth-description">Use your registered Google account to access the shop workspace.</p></div>
        </div>
        <div className="auth-form auth-google-only">
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="button" className="auth-google-button" disabled={loading || !signInLoaded} onClick={() => void googleSignIn()}>
            {loading ? <LoaderCircle className="spinning" size={20}/> : <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.43h11a9.4 9.4 0 0 1-4.08 6.17v5.13h6.61c3.87-3.57 6.08-8.84 6.08-14.81z"/><path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.51-4.96l-6.61-5.13c-1.84 1.23-4.19 1.96-6.9 1.96-5.32 0-9.83-3.59-11.44-8.42H5.74v5.29A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.56 27.45a12 12 0 0 1 0-6.9v-5.29H5.74a20 20 0 0 0 0 17.48z"/><path fill="#EA4335" d="M24 12.13c3 0 5.69 1.03 7.82 3.05l5.86-5.86A19.24 19.24 0 0 0 24 4 20 20 0 0 0 5.74 15.26l6.82 5.29c1.61-4.83 6.12-8.42 11.44-8.42z"/></svg>}
            {loading ? "Connecting to Google…" : "Continue with Google"}
          </button>
          <p className="auth-help">Only authorized shop accounts can access business data. No shop OTP or password is required.</p>
        </div>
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
