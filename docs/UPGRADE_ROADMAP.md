# Irani Tea upgrade roadmap

## Phase 1 (this change)
- Complete month-specific reporting from authenticated database queries, no 500-transaction/250-order cap.
- Annual sales and expense comparison, monthly growth, average sale entry, estimated profit/margin, cash and UPI splits, daily closing discrepancy totals, CSV.
- Hourly and product analytics, supplier purchase history and 28-day ingredient consumption forecast.
- Existing inventory/recipe/COGS system retained. No migrations or changes to checkout.

## Phase 2A (this change, pending migration and CI)
- Explicit owner-only capital and supplier ledger, separate from operating reports. One payable per existing purchase, partial payments with atomic balance update, retry IDs, due and overdue amounts.
- Migration 0005 must be applied to a verified database before finance is enabled. Configure SHOP_OWNER_USER_IDS or SHOP_OWNER_EMAILS for existing authorized accounts. Never expose Clerk secrets.
- Cash movements are not automatically included in existing cash closing totals; historical month-end balances, accounting reconciliation, and reversal workflows remain pending. Purchases must be explicitly registered as unpaid; no inferred debt.

## Phase 2B (this change, pending migration and CI)
- Owner-only staff directory, assigned shift times, server-recorded attendance, salary and advance payments, staff activity log. Explicit linked cashier role limits server access to verified POS checkout and menu snapshot.
- Migration 0006, isolated database tests, and opt-in SHOP_STAFF_ACCESS_ENABLED required. No staff-account creation or self-clock-in, no automated payroll deductions or payroll-to-profit integration, no full legacy audit. See docs/STAFF_RELEASE.md.

## Phase 3A (pending migration and CI)
- Immutable checkout request acknowledgements, atomic retry protection, one persisted pending checkout per authenticated user/device, manual reconnect/retry, receipt widths 58/80 mm and sharing error handling. Migration 0007. New confirmed POS receipts cannot use legacy edit/delete. See docs/POS_RELEASE.md.

## Phase 3B (pending migration and CI)
- Owner-only full refund against immutable POS receipt, separate signed sale reversal in the original payment mode, single atomic refund/restock/audit operation, optional unopened packaged return, refund history and net sales reports. Migration 0008. No automated transfer or partial refund. See docs/REFUNDS_RELEASE.md.

## Platform scope
- Web and installable PWA only. Native mobile builds, store distribution and platform-specific parity work are discontinued. Test responsive layouts, installation and checkout recovery on mobile and desktop browsers.

## Phase 5 — Recovery verification (2026-12-02)
- Neon point-in-time history: 24 hours; daily snapshots configured with seven-day retention.
- Pre-upgrade snapshot restored to an isolated branch; migrations 0005–0008 applied there and aggregate data preservation verified. Production not migrated. The two earlier production journal records have been recovered from the pilot branch and hash-matched against the restored copy; fresh-install CI and schema verification remain release gates. See docs/DATABASE_RECOVERY.md.

## Phase 6A — Integrated accounting (pending CI and migration 0009)
- Owner-only consolidated monthly statement and exact paise cash closing, including capital, supplier payments, salary and advance payments. Historical POS-only closings remain separate. Salary-paid adjusted estimated result, CSV and stale-cash-preview check. See docs/ACCOUNTING_RELEASE.md.

## Phase 6B — Customer loyalty (pending CI and migration 0010)
- Voluntary random membership codes, optional nickname, protected receipt claim, refund-adjusted points, free standard Irani Tea redemption with atomic stock and recipe consumption, recent history, owner deactivation. Owner/manager only; no direct customer portal, QR scan, or cashier enrollment yet. See docs/LOYALTY_RELEASE.md.

## Phase 7 — Customer QR ordering (pending CI and activation)
- Recovered pilot customer storefront, SMS verification, private tracking, manager inbox and QR; paid orders use protected POS receipts and stock deduction. Original migration SQL recovered; journal order reconciled. See docs/ONLINE_ORDERING_RELEASE.md.

## Phase 8 — Smart intelligence (pending CI and release)
- Seven-day gross sales and demand estimates, sparse-history checks, walk-forward WAPE, observed peak hours, product and ingredient replenishment, waste and stock alerts, completed-day statement and internal daily summary archives. Migration 0013 and Vercel cron require controlled release and CRON_SECRET. See docs/SMART_INTELLIGENCE.md.

## Phase 9 — Ingredient batch inventory (pending CI and release)
- Opt-in batch tracking, owner-confirmed opening lot, receipt/expiry labels, earliest-expiry-first and FIFO ties, database guard across POS/rewards, targeted disposal, expiry and usable-stock alerts, smart replenishment using usable stock. Migration 0014; see docs/BATCH_INVENTORY.md.

## Phase 10 — Supplier purchase orders (pending CI and release)
- Owner-only multi-ingredient drafts, explicit issue, partial delivery and remaining-balance cancellation; retry-safe stock receipt through batch inventory or legacy stock, optional actual payable registration, supplier balances and demand suggestions net of issued incoming quantity. Migration 0015; see docs/PURCHASE_ORDERS.md.

## Phase 11 — Individual bank/UPI credit reconciliation (pending CI and release)
- Owner-only normalized CSV import, duplicate-reference checks, exact-amount/date candidate suggestions, explicit one-to-one matches, audited unmatch/exclude/restore, daily differences and CSV export. Migration 0016; see docs/RECONCILIATION.md. Not live payment verification or full bank settlement reconciliation.

## Phase 12–18 bundled owner suite (pending validation and release)
- Advanced operating result and break-even simulator, current recipe contribution, cost-inflation and pricing scenarios, owner action centre, 20-entry offline cash queue, gated daily WhatsApp template delivery, isolated-deployment branch directory, and gated Paytm QR pilot with signed payment checks and protected checkout. Provider approval, actual credentials, owner authorization and real browser/provider tests remain required. Multi-branch centralized consolidation is not implemented. See docs/BUSINESS_SUITE_RELEASE.md.

## Next implementation phases (not shipped)
1. Finance: historical payable snapshots, ledger corrections/reversals, expense matching, bank statement reconciliation, accrual payroll and break-even classification. Consolidated owner cash closing is implemented; existing duplicate expense entries require review.
2. Staff: invitations/provisioning, employee self-service, schedule editing, payroll adjustments and statutory deductions, broader audit trail and mobile browser compatibility.
3. Counter: partial and legacy bill refunds, pre-payment voids, rejected-queue conflict resolution, multi-order offline queue/cold start, cross-browser PWA testing, and real thermal printer hardware verification.
4. PWA: verify installation, update notifications, mobile layouts, permission enforcement and interrupted checkout on supported browsers.
5. Inventory: batch expiry, actual stocktake, supplier balances, historical forecast validation and wastage analysis. Add data migrations and safe adjustments.
6. Data protection: reconcile missing production migration history, verify first scheduled snapshot, confirm branch protection and recovery costs, add encrypted independent exports, and periodically repeat isolated restoration tests. No untested live restore.
7. Customer tools: opt-in loyalty, customer QR orders with abuse protection, consent-aware WhatsApp receipts; confirm provider credentials and template approval.
8. Automated summaries: verify first scheduled archive and scheduler logs; owner delivery channel remains optional and no notifications until recipient and channel configured. Multi-shop requires tenant isolation before exposing data to additional branches.

Paytm QR/status pilot is gated pending merchant approval, staging validation and explicit live enablement; Soundbox hardware mapping and webhook integration remain pending.
