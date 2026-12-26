# Parahyba Padel

Free, offline-first Padel tournament web app (Americano & Mexicano) with live Club TV mode and personal one-time organizer links.

## Highlights

- **Formats:** Americano (Individual & Team-Americano default) and Mexicano with 6 pairing options, late joiners, bye compensation, and court priority without forced rotation.
- **Three layers:** Public spectator & 16:9 Club TV view (WebSocket live sync with ETag polling fallback, accent-insensitive player filter), Organizer tournament management via personal one-time invite links & QR codes, and Super-Admin test-tournament isolation (`is_test = 1`).
- **Offline-first PWA:** Runs in the browser with IndexedDB persistence, revision-based sync queue, and local previous-version fallback.
- **Zero-cost architecture:** Cloudflare Pages + Cloudflare Workers + Cloudflare D1 (SQLite), plus Cloudinary Free in Phase 2 for compressed WebP tournament photos.
- **Locales:** Portuguese (Brazil, `pt-BR`) and German (`de`) in Phase 1; English and Spanish planned for Phase 3.

## Stack

- **Build:** Rsbuild 2 + React 19 + TypeScript (strict)
- **Tests:** Rstest + Testing Library (jsdom)
- **Package manager:** `pnpm` only (4-day minimum release age: `minimumReleaseAge: 5760`, `ignore-scripts=true`)

## Quick Start

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Start Rsbuild dev server |
| `pnpm run build` | Production build to `dist/` |
| `pnpm run preview` | Preview production build |
| `pnpm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `pnpm run lint` | TypeScript + ESLint |
| `pnpm test` | Run Rstest unit & component tests |
| `pnpm audit --audit-level=high` | Check dependencies for high/critical vulnerabilities |
| Copy `.dev.vars.example` to `.dev.vars` | Local Pages Functions secrets (gitignored) |

## Repository Map

- `src/` — Production web app source code
- `functions/` — Cloudflare Pages Functions (`/api/health`, `/api/status`, `/ws/t/:slug` live-sync proxy, and shared server helpers)
- `workers/live-sync/` — Companion Free Tier Worker with the `TournamentRoom` Durable Object
- `migrations/` — Numbered D1 SQLite migrations (expand-and-contract)
- `docs/` — Current English concept (`docs/CONCEPT.md`), plus staging, rollback, and migration procedures
- `public/` — Static assets, PWA manifest, Service Worker, app icons, `_headers`, and `_redirects`
- `prototype/` — Archived clickable Canvas prototype (`v0.9.12`), concept snapshot, screenshots, and icon variants (read-only reference, excluded from build/lint/typecheck)
- `ARCHITECTURE.md` — Technical architecture, roles, D1 schema, offline sync, and design tokens
- `AGENTS.md` — Agent workflow, security rules, supply-chain rules, and Cloud Agent setup
- `STATUS.md` — Current repository status and open readiness decisions
- `SECURITY.md` — Security posture and dependency audit log
- `CHANGELOG.md` — Release and milestone history
