import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Irani Tea Shop Manager",
  description: "Privacy policy for the Irani Tea Shop Manager web application and installable PWA.",
};

const sectionStyle = {
  marginTop: "2rem",
} as const;

export default function PrivacyPolicyPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "clamp(24px, 6vw, 72px) 20px",
        background: "var(--ir-bg)",
      }}
    >
      <article
        style={{
          width: "min(760px, 100%)",
          margin: "0 auto",
          padding: "clamp(24px, 5vw, 56px)",
          color: "var(--ir-text)",
          background: "var(--ir-surface)",
          border: "1px solid var(--ir-border)",
          borderRadius: 24,
          boxShadow: "var(--ir-shadow)",
          lineHeight: 1.7,
        }}
      >
        <p style={{ color: "var(--ir-primary-strong)", fontWeight: 700, letterSpacing: ".08em" }}>
          IRANI TEA
        </p>
        <h1 style={{ margin: "0 0 .35rem", fontSize: "clamp(2rem, 6vw, 3.5rem)" }}>
          Privacy Policy
        </h1>
        <p style={{ color: "var(--ir-subtle)" }}>Last updated: 2 December 2026</p>

        <p>
          Irani Tea Shop Manager is a business application used by authorised tea-shop staff to
          manage menu items, stock, orders, sales, expenses, daily cash records, supplier balances, and staff records. It does not
          display advertising and does not use data for behavioural tracking.
        </p>

        <section style={sectionStyle}>
          <h2>Information processed</h2>
          <p>The app may process the following information when staff enter it:</p>
          <ul>
            <li>optional customer names; for online orders, a verified mobile number, name and delivery address if delivery is requested;</li>
            <li>order items, quantities, totals, status, date, and time;</li>
            <li>payment method labels such as cash or online (not card or bank credentials);</li>
            <li>menu, inventory, expense, and daily-closing records; and</li>
            <li>staff account identifiers, attendance, salary and advance records, owner capital, supplier invoices and refund records; and</li>
            <li>technical error information needed to show connection failures.</li>
          </ul>
        </section>

        <section style={sectionStyle}>
          <h2>How information is used and stored</h2>
          <p>
            Information is used only to provide shop-management features. Operational records are
            sent over an encrypted connection to the shop&apos;s hosted database. The web app uses browser storage for preferences, a menu cache and a single pending checkout scoped to the signed-in account. A pending checkout must be confirmed by the server before it becomes a sale. The service worker caches public static assets, not authenticated financial reports or API responses.
          </p>
        </section>

        <section style={sectionStyle}>
          <h2>Sharing and retention</h2>
          <p>
            Information is not sold and is not shared for advertising. SMS verification uses Twilio only when online ordering is enabled; the provider processes the mobile number and verification request. Infrastructure providers may
            process it only as needed to host the application and database. Shop records are retained for business operations. Some financial records are protected against deletion to preserve accounting history; access and deletion requests can be made through the contact below.
          </p>
        </section>

        <section style={sectionStyle}>
          <h2>Permissions and children</h2>
          <p>
            The web application does not require location, contacts, camera or microphone permissions for its core shop-management features. This business tool is
            not directed to children.
          </p>
        </section>

        <section style={sectionStyle}>
          <h2>Your choices and contact</h2>
          <p>
            Shop staff can correct or delete supported records inside the app. For access, deletion,
            or privacy questions, contact the developer at{
            " "}
            <a href="mailto:harikiran.dev.schooldb@gmail.com">
              harikiran.dev.schooldb@gmail.com
            </a>
            .
          </p>
          <p>
            <a href="https://github.com/harikiran-dev-schooldb">Developer profile</a>
          </p>
        </section>
      </article>
    </main>
  );
}
