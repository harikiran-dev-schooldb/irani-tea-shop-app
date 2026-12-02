# Database recovery and release runbook

## Verified on 2 December 2026

- Neon project: irani-tea; PostgreSQL 18.7. Production has a 24-hour point-in-time history window; branch protection was disabled when inspected.
- Created a manual pre-upgrade snapshot named irani-pre-upgrade-2026-12-02, expiring 9 December 2026 12:00 UTC.
- Restored into irani-recovery-validation-2026-12-02 with finalize=false; the original production branch was not replaced. Validation branch expires on the same date.
- Applied the exact repository migration SQL for 0005–0008 in a transaction on the restored branch, with matching Drizzle journal timestamps and SHA-256 hashes. All 26 statements succeeded.
- Compared production, restored copy and migrated copy: existing orders, transactions, menu, ingredients, purchases, closings and gross recorded sales/expenses aggregates matched. This is an aggregate smoke test, not a row-by-row checksum or authenticated application test.
- Configured daily automatic snapshots at hour 0 with seven-day retention; read back the schedule successfully. The first scheduled snapshot has not yet been observed. Confirm account pricing and snapshot storage periodically.

## Important release blocker

The production Drizzle journal has seven entries, including two timestamps (1795600000000 and 1795629800000) absent from this repository's journal. Production also has online_orders and online_rate_limits tables. Do not delete those tables or edit applied migration history to force a match. Find the original migration sources and compare the deployed schema and any outstanding online-order functionality. The four new migrations were additive and succeeded in the restored copy, but this does not establish that the repository contains all previous production functionality.

## Before release

1. Verify project, database and deployment target against the production environment without printing connection strings. Confirm the latest web CI and preview.
2. Reconcile the two untracked production migration entries and check schema compatibility. Keep existing data and functionality.
3. Create a fresh pre-release snapshot. Restore into a separate branch, run the migration script against that branch and exercise actual owner/manager/cashier logins, reports, checkout, refunds, and browser retry paths.
4. Verify actual owner allowlist and staff access configuration; keep cashier access disabled until role tests pass.
5. Obtain explicit approval for production migration, verify the target database, migrate during a quiet period, deploy, and smoke-test. Keep the original snapshot available throughout.
6. Consider enabling production branch protection after reviewing its effects on deployments. Never expose backup data or database credentials.

## Recovery procedure

1. Stop or restrict writes during an incident; record the incident time and identify the last known good recovery point. Preserve a snapshot of the current state if possible.
2. Restore the selected snapshot or point-in-time state into a separate branch without finalizing. Never restore over production as a test.
3. Check migration journal, schema, row counts, financial aggregates, constraints and authenticated app flows. Compare against expected records. Document any transactions after the selected recovery point that would be lost.
4. Plan reconciliation of later payments and orders. Obtain explicit approval before any live cutover, restore finalization, or production connection-string change.
5. Validate production again and monitor errors; preserve a rollback path. Never delete a recovery branch before confirming it is no longer needed.

## Remaining protection work

Neon snapshots and short point-in-time history are not independent off-provider backups. Add an encrypted logical export stored in a separately controlled location, with access and retention policies, before relying on it for disaster recovery. Do not commit customer, staff, financial exports or credentials to GitHub. Test recovery periodically, monitor successful scheduled backups and cost, and document actual recovery time and data loss. Daily schedule configuration alone does not guarantee successful future backups.
