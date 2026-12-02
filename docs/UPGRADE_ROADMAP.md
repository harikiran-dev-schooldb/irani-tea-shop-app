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

## Phase 4A (pending CI and production API)
- Native indigo/slate light/dark theme, live current-month dashboard, annual/finance/staff/refund read-only reports, server role-filtered navigation, account-bound durable checkout and confirmed receipt sharing. Owner mutations remain on web. Native device/auth tests and signed release pending.

## Next implementation phases (not shipped)
1. Finance: integrate approved cash movements into daily cash closing with explicit reconciliation, historical balance reporting, correction/reversal entries and break-even classification. Reconcile inventory purchase expenses to avoid double counting.
2. Staff: invitations/provisioning, employee self-service, schedule editing, payroll adjustments and statutory deductions, broader audit trail and Android compatibility.
3. Counter: partial and legacy bill refunds, pre-payment voids, rejected-queue conflict resolution for rejected queued orders, multi-order offline queue/cold start, native parity, and real thermal printer hardware verification.
4. Android: parity for reporting, staff and finance after APIs stabilize; native UI tests and release signing. No claim that Android already supports new web features.
5. Inventory: batch expiry, actual stocktake, supplier balances, historical forecast validation and wastage analysis. Add data migrations and safe adjustments.
6. Data protection: review Neon backup/PITR settings, test restore in isolated branch, verify access scope and retention; no untested live restore.
7. Customer tools: opt-in loyalty, customer QR orders with abuse protection, consent-aware WhatsApp receipts; confirm provider credentials and template approval.
8. Automated summaries: authenticated daily aggregate and owner delivery channel; no notifications until recipient and channel configured. Multi-shop requires tenant isolation before exposing data to additional branches.

Paytm Soundbox and automatic payment verification remain deferred as requested.
