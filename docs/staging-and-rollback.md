# Staging, deployment, and rollback

This project stays on the Cloudflare Free Tier. Cloud Agents must not create Pages projects, D1 databases, or paid add-ons. The owner performs the one-time Cloudflare setup.

## Environments

| Surface | Git branch | Pages environment | URL |
| --- | --- | --- | --- |
| Production | `main` | production | `https://parahyba-padel.pages.dev` |
| Staging | `staging` | preview | `https://staging.parahyba-padel.pages.dev` |
| Pull request preview | feature branch | preview | `https://<branch-alias>.parahyba-padel.pages.dev` |

Cloudflare Pages maps every non-production branch to the preview environment. The `staging` branch receives a stable alias, so testers can keep one bookmark. Pages Wrangler config supports only `env.preview` and `env.production`; staging therefore uses the preview D1 binding.

## One-time owner setup

1. Create two D1 databases on the Free plan: `parahyba-padel-staging` and `parahyba-padel-production`.
2. Replace the placeholder `database_id` values in `wrangler.jsonc`.
3. Connect the GitHub repository to a Cloudflare Pages project named `parahyba-padel`.
4. Set the production branch to `main`.
5. Create and push a long-lived `staging` branch from `main`.
6. Build command: `pnpm install --frozen-lockfile --ignore-scripts && pnpm run build`.
7. Output directory: `dist`.
8. Apply migrations to each database after IDs are in place.
9. Optional live sync: deploy `workers/live-sync/` on the Free Tier, set `LIVE_SYNC_INTERNAL_SECRET` (at least 32 bytes), bind the same D1 database, and add a Pages service binding named `LIVE_SYNC`. Keep CSP `connect-src 'self'` while the browser uses the same-origin `/ws/t/<slug>` proxy. If a separate Worker origin is required later, add that exact `wss://` host to `public/_headers` and `functions/lib/headers.ts`.

Local development uses `.dev.vars` copied from `.dev.vars.example`. `.dev.vars` stays gitignored.

## Deployment workflow

1. Land changes on `main` through a squash-merged pull request after CI passes.
2. Promote a known-good `main` commit to `staging` for club-side checks.
3. Production deploys from `main` through Pages Git integration.

Do not deploy from a Cloud Agent VM unless the owner explicitly requests it.

## Instant server rollback

Pages can restore a previous **production** deployment immediately:

1. Open the Pages project in the Cloudflare dashboard.
2. Go to **Deployments**.
3. Choose a successful production deployment and select **Rollback to this deployment**.

Rollback restores Pages Functions and static assets only. D1 schema and data stay on the current migrated state. That is why every migration must remain compatible with release `N-1` until a later contract step. See `migrations/README.md`.

Preview deployments, including `staging`, are not production rollback targets. To undo staging, push or reset the `staging` branch to the last known-good commit.
