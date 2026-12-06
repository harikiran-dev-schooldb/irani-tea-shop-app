# Irani Tea Shop Manager

An installable, responsive PWA for running a tea shop: counter orders, kitchen status, menu availability, sales, cashflow, and expenses. Data is stored in Neon PostgreSQL with access controlled by Clerk. The web app is the sole maintained client.

## Local setup

Requires Node.js 22.13 or newer.

1. Copy `.env.example` to `.env.local`.
2. Add the pooled Neon URL as `DATABASE_URL` and the direct Neon URL as `DIRECT_DATABASE_URL`.
3. Install packages with `npm install`.
4. Apply the schema with `npm run db:migrate`.
5. Start the app with `npm run dev`.

Staff authentication uses direct Google OAuth and short-lived Clerk sign-in tickets for existing authorized shop accounts. Production Google sign-in is restricted to `https://tea.schooldb.co.in`. Configure `SHOP_GOOGLE_CLIENT_ID`, `SHOP_GOOGLE_CLIENT_SECRET`, and the authorized Google redirect URI `https://tea.schooldb.co.in/api/auth/google/callback`, together with the production Clerk credentials. The web/PWA is the sole maintained application; no native mobile build is required.

The menu seeds itself with the standard Irani Tea items the first time the empty database is opened.

## Commands

- `npm run dev` — local development server
- `npm run build` — production build
- `npm run lint` — lint the codebase
- `npm run db:generate` — generate migrations after schema changes
- `npm run db:migrate` — apply migrations with `DIRECT_DATABASE_URL` (falling back to `DATABASE_URL` locally)

## API security and counter integrity

The shop requires a valid, authorised Clerk session. A caller-provided `oai-authenticated-user-id` header alone no longer grants access. A dedicated Sites integration must set the server-only `SHOP_SITES_AUTH_SECRET` and have its **trusted server ingress** provide `x-shop-sites-secret`. Never put this secret in client-side code.

Counter checkout now verifies prices, stock and item counts server-side. The order, payment, item lines and stock deductions are saved as one Neon HTTP batch transaction so failures roll back together. A relative `stock-adjust` action avoids lost updates when adding or subtracting menu stock.

**Reporting:** Monthly and annual reports use date-scoped database queries. Recent activity screens still have a bounded history (250 orders / 500 transactions).

## Web and PWA only

The app includes an install manifest, standard 192px and 512px icons, iOS web-app metadata, safe-area-aware mobile navigation, and a service worker. The installed PWA requires online authorization. An already-open counter can keep one pending cash order for manual retry; fresh offline launches show a reconnect page.

## PWA update and privacy model

The standalone PWA now exposes **Counter**, **Inventory**, and **Profit reports** launcher shortcuts. Updated installations receive an in-app refresh banner when a new service worker activates.

The service worker caches only public static assets and the generic offline page. It **never caches authenticated API responses, financial reports, session pages, or shop HTML**. The app stores only the menu cache and, when needed, a single account-scoped pending checkout with a retry ID. It does not restore private financial snapshots after an authorization failure. Pending checkout is not a confirmed sale; reconnect and retry the same request. Other financial writes require a connection.

On supported desktop browsers, use the install option in the address bar or menu. On iPhone open the site in Safari, tap Share, and choose Add to Home Screen. Fresh offline launches show a privacy-safe reconnect page instead of reusing another staff member's authenticated page.
