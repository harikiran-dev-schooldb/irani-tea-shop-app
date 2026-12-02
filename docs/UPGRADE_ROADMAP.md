# Irani Tea upgrade roadmap

## Phase 1 (this change)
- Complete month-specific reporting from authenticated database queries, no 500-transaction/250-order cap.
- Annual sales and expense comparison, monthly growth, average sale entry, estimated profit/margin, cash and UPI splits, daily closing discrepancy totals, CSV.
- Hourly and product analytics, supplier purchase history and 28-day ingredient consumption forecast.
- Existing inventory/recipe/COGS system retained. No migrations or changes to checkout.

## Next implementation phases (not shipped)
1. Finance: owner capital/drawings ledger, supplier invoices and payments, accounting reconciliation and break-even classification. Separate non-revenue and non-expense cash transfers from operating results. Add migrations and integration tests; reconcile inventory purchase expenses to avoid double counting.
2. Staff: authenticated shop-specific roles, owner-only management, clock-in/out, shifts, payroll, append-only audit records. Authorize server endpoints first, then UI. Test all roles and Android compatibility.
3. Counter: durable idempotency keys before offline checkout; transactional stock/receipt writes; refund/void reversals and audit trail. No automatic replay of ambiguous failed requests without idempotency. Test real printer hardware; use print/share receipts until hardware support verified.
4. Android: parity for reporting, staff and finance after APIs stabilize; native UI tests and release signing. No claim that Android already supports new web features.
5. Inventory: batch expiry, actual stocktake, supplier balances, historical forecast validation and wastage analysis. Add data migrations and safe adjustments.
6. Data protection: review Neon backup/PITR settings, test restore in isolated branch, verify access scope and retention; no untested live restore.
7. Customer tools: opt-in loyalty, customer QR orders with abuse protection, consent-aware WhatsApp receipts; confirm provider credentials and template approval.
8. Automated summaries: authenticated daily aggregate and owner delivery channel; no notifications until recipient and channel configured. Multi-shop requires tenant isolation before exposing data to additional branches.

Paytm Soundbox and automatic payment verification remain deferred as requested.
