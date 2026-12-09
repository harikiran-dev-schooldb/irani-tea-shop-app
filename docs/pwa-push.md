# Phase 37 — PWA push delivery

- Owner only, signed-in Clerk accounts; notification contents are generic and use the existing service worker.
- Orders use the existing post-commit owner order alert hook. Daily summary uses the existing authenticated cron. Stock and payment details remain in Operations centre; no immediate stock threshold alert or guaranteed delivery queue.
- Generate a stable P-256 VAPID key once using `node scripts/generate-pwa-vapid.mjs`. Store output as a sensitive server-only Vercel environment variable `PWA_VAPID_PRIVATE_JWK`; set `PWA_VAPID_SUBJECT` to an operator-controlled mailto address. Never commit or log the production key. Changing it requires re-enrollment.
- Apply migration 0022 using the normal Drizzle migration process after CI and isolated DB validation. Do not enable live push without migration and production key.
- Run `node --experimental-strip-types --test tests/pwa-push.test.mjs` and existing build/lint. Verify iOS installed PWA (iOS 16.4+), Android and desktop: enable, test, disable, sign out, revoked owner, expired subscription, no private lock-screen content, cash order and verified online order.
- Provider acceptance is not proof of device delivery. Subscriptions expire from eligibility after 90 days; saving preferences renews them. The event claim prevents duplicate attempts, notifies up to 20 active owner subscriptions; temporary failures are not retried.
