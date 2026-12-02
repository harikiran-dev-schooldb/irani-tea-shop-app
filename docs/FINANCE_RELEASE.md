# Finance release checklist (migration 0005)

1. Verify the Neon project/database and current migration journal. Back up or branch the production database before applying migrations. Test `npm run db:migrate` on a non-production branch first.
2. Require successful finance unit tests and the PostgreSQL 16 CI migration/concurrency integration test (partial, duplicate, overpayment, date validation) before enabling the production feature.
3. Configure server-only `SHOP_OWNER_USER_IDS` (comma-separated Clerk user IDs) or `SHOP_OWNER_EMAILS` (comma-separated verified emails). An owner must already pass existing shop authorization. SchoolDB admin role alone and Sites ingress do not grant owner finance access. Local-development bypass is unchanged.
4. Apply migration 0005 to the correct production database after approval; deploy the validated code. Verify that owner GET/POST succeeds and an authorized non-owner receives 403. Test on a disposable invoice, not actual financial records.
5. Register existing ingredient purchases only if genuinely unpaid. Registering a purchase does not increase inventory or create an operating expense. Record any actual partial payment separately. The picker shows the latest 200 unregistered purchases.
6. Owner investments, withdrawals and supplier payments do not change existing sales, expense, inventory or daily cash closing totals. A separate monthly ledger cash movement is displayed; reconcile manually until cash closing integration ships. Current supplier balances are lifetime/current, not historical snapshots.
7. Entries are append-only through this API. Corrective and reversal workflows are not yet provided. Do not change or delete ledger records directly. Retrying an unconfirmed save in the same open form reuses its ID; closing/reloading the browser loses that in-memory retry ID, so check records before retrying after a reload.
8. No payment processor is connected. Paytm is deferred.
