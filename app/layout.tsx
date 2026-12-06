import type { Metadata, Viewport } from "next";
import Script from "next/script";

import ClerkAppProvider from "@/components/ClerkAppProvider";
import "./globals.css";
import "./premium.css";
import "./business.css";
import "./pwa.css";
import "./schooldb-workspace.css";
import "./charcoal-workspace.css";
import "./ui-upgrade.css";

export const metadata: Metadata = {
  applicationName: "Irani Tea",
  title: "Irani Tea — Shop Manager",
  description: "Irani Tea POS, ingredient inventory, recipe costing and business profit reports.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Irani Tea",
  },
  icons: {
    icon: [{ url: "/icons/irani-premium-32.png", sizes: "32x32", type: "image/png" }, { url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: "/favicon.svg",
    apple: "/icons/irani-premium-180.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#faf7f2",
  colorScheme: "light dark",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <ClerkAppProvider>{children}</ClerkAppProvider>
        <Script id="vercel-speed-insights" strategy="afterInteractive">{`window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };`}</Script>
        <Script src="/_vercel/speed-insights/script.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
