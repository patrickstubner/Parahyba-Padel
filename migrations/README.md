# D1 migrations

Numbered SQL files in this directory are the source of truth for the Cloudflare D1 schema.

## Naming

- Files use `NNNN_description.sql` with a four-digit sequence (`0001_init.sql`).
- Apply them in filename order. Never edit an already-applied migration; add a new file instead.

## Expand-and-contract

Server rollbacks on Cloudflare Pages restore previous application code while leaving D1 schema and data in place. Migrations therefore follow expand-and-contract:

1. **Expand:** add tables, columns, indexes, or constraints that both the current release (`N`) and the previous release (`N-1`) can ignore or use.
2. **Deploy and observe:** ship `N` and keep `N-1` rollback-safe.
3. **Contract:** only after `N-1` is no longer a rollback target, remove unused columns or tables in a later migration named `NNNN_contract_description.sql`.

Forbidden in expand migrations:

- `DROP TABLE`
- `DROP COLUMN`
- `DROP INDEX`
- `ALTER TABLE ... RENAME`
- rewriting a column to a narrower type or a stricter meaning that `N-1` still writes

Allowed in expand migrations:

- `CREATE TABLE`, `CREATE INDEX`, `CREATE UNIQUE INDEX`
- `ALTER TABLE ... ADD COLUMN` with a default or nullable type
- new `CHECK` constraints on newly added columns

Contract migrations are exceptional. They require an explicit owner decision after the rollback window has closed.

## Local apply

After the owner installs a 4-day-old Wrangler release and replaces placeholder D1 IDs:

```bash
pnpm exec wrangler d1 migrations apply parahyba-padel-local --local
```

Remote apply is an owner action and is never run from Cloud Agent VMs.
