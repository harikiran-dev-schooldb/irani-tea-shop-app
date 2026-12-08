# Stock and cash-flow release (no AI)
- Apply revised migration 0021 only after CI and fresh isolated Neon validation. Previous trial migration included AI usage and was not applied to production.
- Opening stock creates new ingredients and records actual valuation, not a cash expense. Excel-compatible CSV is supported, not native XLSX. Existing recipes are not overwritten.
- Supplier invoices are manually entered and attached through the existing private receipt workflow. No external AI calls or AI environment variables.
- Daily summary scheduler archives purchase suggestions using reorder levels and historical demand. No automatic purchases or payments.
