# Expand-and-contract migrations

Cloudflare Pages rollbacks restore application code without rolling back D1. A contracted schema would break the restored `N-1` server.

## Rules

- Expand first: add new tables, columns, indexes, or nullable fields.
- Keep old columns readable and writable until `N-1` is no longer a rollback target.
- Contract later in a dedicated `NNNN_contract_*.sql` migration after the owner confirms the rollback window is closed.
- Never edit or reorder an applied migration.
- Unit tests reject expand migrations that drop or rename schema objects.

## Compatibility window

While production can roll back from `N` to `N-1`:

- `N` may write new columns.
- `N-1` must keep working if those columns exist.
- `N` must keep working if a rollback happens before a contract migration.

## Enforcement

`functions/lib/migrations.ts` validates filenames, sequence numbers, and expand-only SQL. `tests/unit/migrations.test.ts` applies every migration to an in-memory SQLite database and asserts the required tables, indexes, and constraints.
