# Architecture — Parahyba Padel

Concise English technical specification derived from the validated Canvas concept (`prototype/concept-v0.9.12.tsx`).

## 1. Overview & Locales

- **Goal:** Zero-cost, mobile-first, offline-capable Padel tournament web app for club play (single-day Americano & Mexicano in Phase 1).
- **Locales:** Brazilian Portuguese (`pt-BR`, default) and German (`de`) in Phase 1; English (`en`) and Spanish (`es`) planned for Phase 3.

## 2. User Roles & Access Model

1. **Spectators & Players (Read-Only):**
   - Public tournament link (`/t/<slug>`), live standings, round schedule, accent- and case-insensitive player filter, and 16:9 **Club TV Mode** (`/tv/<slug>`, unfiltered). Live updates use same-origin WebSockets when the companion Worker is bound, with automatic ETag polling fallback.
   - Accessible directly under the active tournament card in the menu (7-day active window rule).
2. **Organizers (Main & Co-Organizers):**
   - No mandatory email or password. Access uses **personal one-time invite links** (24h TTL) and **live QR codes** (15m TTL) generated per organizer.
   - **Security flow:** Token is passed in the URL fragment (`#token=...`) so it is never sent in HTTP `Referer` headers or server access logs. Opening the link triggers a read-only confirmation view (so WhatsApp/Telegram/Gmail link previewers never burn the token); clicking Confirm performs an atomic `POST` consume, marks the invite used, and sets a signed `HttpOnly; Secure; SameSite=Lax` session cookie.
   - Supports sharing via WhatsApp, `mailto:`, and copy; supports revoking active links/devices and issuing replacement links.
3. **Admin accounts (test-tournament management):**
   - Operate and test the app directly on the live deployment. The user interface never labels this role; it shows a neutral **Login** (`Anmelden` / `Entrar`).
   - **Neutral email + password login:** `POST /api/admin/session` (alias `POST /api/auth/login`) accepts `{ email, password }`. The email is trimmed and lowercased before comparison.
   - **Primary admin from environment:** `ADMIN_EMAIL` plus `ADMIN_PASSWORD`, falling back to the previously configured `SUPER_ADMIN_SECRET` when `ADMIN_PASSWORD` is unset. The password must be at least 12 bytes (the earlier 32-byte minimum silently rejected normal strong passwords). Email and password are both compared with constant-time HMAC digests (`secretsMatch`) against dummy values when unset, so timing does not reveal configuration.
   - **D1 accounts:** `user_accounts` rows (`role` `organizer` or `admin`, `disabled_at IS NULL`) store PBKDF2-HMAC-SHA-256 hashes (`pbkdf2_sha256$100000$<salt>$<hash>`, 100,000 iterations, 16-byte salt, 32-byte key) verified with `timingSafeEqual`. A dummy PBKDF2 verification runs when no account matches. Passwords need at least 12 characters.
   - Failed attempts are rate-limited per IP and per normalized email hash with `429`, `Retry-After`, and `Cache-Control: no-store`. Login fails closed when `SESSION_SIGNING_KEY` or `DB` is missing, and every `POST`/`DELETE` requires same-origin.
   - Admin-role logins set the signed `HttpOnly; Secure; SameSite=Lax; Path=/` cookie `pp_admin_session` using `SESSION_SIGNING_KEY`. Environment-admin sessions are revoked through `super_admin_sessions.session_version`; D1 admin sessions through `user_accounts.session_version`. Organizer-role account logins set the signed organizer cookie `pp_org_session` with `src: "account"`, verified against `user_accounts.session_version`, and act as an owner for tournaments whose `created_by_organizer_id` equals the account id.
   - `GET /api/admin/session` returns `{ isSuperAdmin, signedIn, role, email, displayName }` without revealing whether login is configured. `GET /api/auth/session` returns the same identity fields for admin and organizer sessions. `DELETE /api/admin/session` revokes the current admin or account-organizer session server-side and clears both cookies.
4. **User management and one-time password links (admin role only):**
   - Signed-in admin-role accounts (environment admin or D1 `admin`) see a neutral **Benutzer** / **Usuários** menu entry. The UI never labels the role.
   - `GET /api/users` lists D1 `user_accounts` as `{ id, email, displayName, role, createdAt, disabledAt, hasPendingReset }` and never returns `password_hash`. `POST /api/users` creates an account (`email`, `displayName`, `role` `organizer` or `admin`) with the email trimmed and lowercased; duplicates return `409 { error: 'email_exists' }`. The new row stores an unguessable locked placeholder (`locked$<random 256-bit>`), which `verifyPassword` always rejects, so the account cannot sign in until its owner sets a password.
   - Creating an account and `POST /api/users/:id/reset-link` return `{ ok: true, resetLink, expiresAt }`. The link is `<origin>/#reset=<token>`: the 256-bit token lives only in the URL fragment, so it is never sent to servers or in `Referer` headers. Only a domain-separated HMAC-SHA-256 digest (`password-reset:<token>` keyed with `tokenHashSecret`) is stored in `password_reset_tokens`. Links expire after 60 minutes and work once. Issuing a new link marks earlier unconsumed links of that user as consumed. Reset links are refused for disabled accounts (`409`).
   - `POST /api/users/:id/status` with `{ disabled: boolean }` disables or re-enables an account. Disabling sets `disabled_at`, bumps `user_accounts.session_version` (revoking active sessions), and consumes pending links. An admin cannot disable their own account or a D1 account with their own email (`409 { error: 'cannot_disable_self' }`).
   - All `/api/users*` endpoints require an admin-role session (`401` otherwise, without user data), require same-origin on mutations, are rate-limited per IP, and answer with `Cache-Control: no-store`.
   - Public consumption: `POST /api/auth/password-reset/preview` validates `{ token }` from the JSON body without consuming it and returns `{ ok: true, valid: true, email, displayName, purpose, expiresAt }`. `POST /api/auth/password-reset` accepts `{ token, password }` (12 to 256 UTF-8 bytes), consumes the token atomically (`UPDATE ... SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ?` plus an enabled-user check, requiring `changes = 1`) before storing the PBKDF2-SHA-256 hash, bumps `session_version` to revoke old sessions, and consumes any other pending links of that user. Invalid, expired, consumed, or disabled-account tokens return `404`/`410 { error: 'invalid_or_expired' }`. Both endpoints require same-origin and are rate-limited per IP. The browser removes `#reset=...` from the address bar with `history.replaceState` right after reading it, then sends the user to the neutral login with the email prefilled.
   - The unobtrusive login form is available from the app menu and `/admin`. Test tournaments carry `is_test = 1`. Pages Functions and the live-sync Worker enforce `WHERE is_test = 0` server-side on every spectator, TV, photo, club-organizer, listing, and WebSocket query so test data is never visible to clubs or spectators. Non-admin callers receive `404` for guessed test IDs or slugs.

## 3. Tournament Formats & Pairing Engine

- **Engine location:** Pairing, scoring, and standings live in `src/engine/` as a pure, deterministic TypeScript module with no network I/O. Random paths accept an injectable seed/RNG.
- **Americano:**
  - Individual Americano and **Team-Americano (fixed pairs, default)** selectable in setup and on tournament day. Mixed / 2-pool Americano is also supported.
  - Supports flexible scoring: `score_unit` (`games` default or `points`), `score_mode` (`total` or `target` up to `1..99`, default `6`).
- **Mexicano (+ 6 Options):**
  - Dynamic round generation based on current standings (1st+4th vs 2nd+3rd, or configurable variants).
  - Six pairing options: `ranked`, `random` (including a random first round), `rematch_avoidance`, `balanced`, `court_priority`, and `super8` (exactly 8 players). Prototype aliases (`classic`, `rotation`, `swiss`, `rei`) and optional Elo pairing are accepted at the engine boundary.
- **Operational rules:**
  - **Late joiners:** Assigned `joined_from_round` and enter from the next round without corrupting prior rounds.
  - **Bye compensation:** Fair average/compensation scoring for sitting-out players when player count is not divisible by 4.
  - **Court priority without forced rotation:** Higher-ranked matches stay on priority courts without mandatory court cycling.
  - **Optional groups:** Tournaments can run open (`group_id = NULL`) or split into renameable groups (e.g., *Iniciante*, *Intermediario*, *Avancado*).

## 4. Zero-Cost Architecture & Backend

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend PWA | Rsbuild + React 19 + TypeScript | Static SPA deployed on Cloudflare Pages |
| API & Auth | Cloudflare Pages Functions | REST/JSON API, ETag caching, cookie auth, server-side `is_test = 0` filter |
| Live sync | Companion Cloudflare Worker + SQLite Durable Object | Read-only spectator/TV WebSockets with Hibernation API; internal HMAC/Bearer publish |
| Database | Cloudflare D1 (SQLite) | Tournaments, groups, courts, players, rounds, matches, organizers, photo metadata |
| Photos (Phase 2) | Cloudinary Free | Client-side WebP compression before upload; EXIF metadata stored in D1 |
| OCR Import | Tesseract.js (client-side) | Camera/screenshot player list extraction with manual selection checklist |

## 5. Core D1 Schema Overview

- `tournaments`: `id`, `slug` (unique), `created_by`, `created_by_organizer_id`, `title`, `event_date`, `format` (`americano`|`mexicano`), `score_unit`, `score_mode`, `target_value` (`1..99`), `start_time`, `end_time`, `min_players`, `max_players`, `status`, `version` (ETag), `revision` (organizer-wins sync), `is_test` (indexed as `idx_tournaments_is_test`), `created_at`.
- `groups`: `id`, `tournament_id`, `name`, `court_count`.
- `courts`: `id`, `tournament_id`, `position`, `name`, `livestream_url` (strictly `https://` only).
- `players`: `id`, `tournament_id`, `group_id` (nullable for open tournaments), `name`, `active`, `joined_from_round`.
- `rounds`: `id`, `tournament_id`, `group_id` (nullable), `round_number`, `pairing_mode`, `created_at`.
- `matches`: `id`, `tournament_id`, `group_id` (nullable), `round_number`, `court_number`, `team_a_p1`, `team_a_p2`, `team_b_p1`, `team_b_p2`, `score_a`, `score_b`, `status` (`scheduled`|`live`|`done`), `revision`, `updated_at`, `updated_by`.
- `tournament_organizers`: `id`, `tournament_id`, `role` (`owner`|`co_organizer`), `name`, `note`, `token_hash`, `token_expires_at`, `status` (`open`|`active`|`revoked`), `session_expires_at`, `redeemed_at`, `session_version`, `invite_kind`, `qr_token_hash`, `qr_expires_at`.
- `photos` (Phase 2): `id`, `tournament_id`, `cloudinary_id`, `url`, `taken_at`, `camera_model`, `gps_lat`, `gps_lng`, `show_gps_public` (default `0`), `created_at`.
- Initial schema lives in `migrations/0001_init.sql`. Organizer auth columns and `auth_rate_limits` are added in expand-only `migrations/0002_organizer_auth.sql`. Super-Admin session revocation lives in expand-only `migrations/0003_super_admin.sql`. Email + password accounts live in expand-only `migrations/0004_user_accounts.sql` (`user_accounts` with a unique email and an index on `email`). One-time password setup and reset tokens live in expand-only `migrations/0005_password_reset_tokens.sql` (`password_reset_tokens` with `user_id` referencing `user_accounts(id) ON DELETE CASCADE`, a unique `token_hash`, `purpose` `setup` or `reset`, `expires_at`, `consumed_at`, and indexes on `(user_id, consumed_at)` and `expires_at`). Child rows use foreign keys so deleting a tournament removes its groups, courts, players, rounds, matches, and organizers.
- Invite redemption: `POST /api/auth/invite/preview` never consumes a token; `POST /api/auth/invite/redeem` atomically activates the organizer and sets the session cookie. `GET /api/auth/session` and `POST /api/auth/logout` verify or clear that cookie. `GET /api/auth/session` also reports `isSuperAdmin` when a valid admin cookie is present.
- Tournament overview APIs: `GET /api/tournaments` lists the session club tournament for a co-organizer, the session tournament plus tournaments whose `created_by_organizer_id` matches the owner id, and every tournament for Super-Admin. Authorization never uses display names. `POST /api/tournaments` is limited to owners and Super-Admin, always writes `is_test = 0` for non-admin callers, and only Super-Admin may set `is_test = 1`. `DELETE /api/tournaments/:id` removes a club tournament owned by the current owner id. `DELETE /api/admin/tournaments/:id` lets Super-Admin delete `is_test = 1` rows, cascade child records, and ask the live-sync Worker to disconnect spectators when that binding is configured.

## 6. Offline-First PWA & Sync

- The installable PWA uses `public/manifest.webmanifest` (`display: standalone`, `start_url: /`, theme/background `#051338`) and registers `public/sw.js` in production.
- The Service Worker intercepts same-origin `GET` requests only. `/api/*` is always network-only and is never cached. App-shell and hashed static assets use a versioned cache (`parahyba-shell-vX.Y.Z`) with old shell cache cleanup on `activate`, while the previous shell cache is retained as `N-1`. `/tesseract/*` is cached lazily on first OCR use and is not precached on install. Navigations fall back to the cached `/index.html` shell when offline.
- All pairing calculations, standings, and score edits run locally in the browser and persist immediately to **IndexedDB** (`parahyba-padel`), with a `localStorage` fallback when IndexedDB is unavailable. Existing organizer `localStorage` sessions migrate into IndexedDB on first load.
- Pending mutations queue in an outbox (`pendingMutations`) with unique operation IDs, timestamps, retry counts, and per-tournament coalescing. The queue flushes on reconnect using revision numbers and organizer-wins conflict handling. Missing sync endpoints (`404`/`405`) are treated as unconfigured and do not retry in a loop.
- Organizer UI shows the prototype online / pending-sync banner from real `navigator.onLine` plus `online`/`offline` events. Prototype demo toggles are not ported.
- Public spectator and TV routes (`/t/<slug>`, `/tv/<slug>`) never write IndexedDB or `localStorage`.
- The Tournament Overview keeps a local catalog of organizer tournaments in IndexedDB (`tournaments` store) with a `localStorage` fallback, so listing, switching, creating, and deleting still work on the static Pages preview before D1 is bound.
- **Live sync (Free Tier):** Spectator and Club TV clients open a same-origin WebSocket at `/ws/t/<slug>`. Pages Functions proxy that upgrade to the companion Worker `workers/live-sync/` when the `LIVE_SYNC` service binding is configured. The Worker hosts one SQLite-backed Durable Object (`TournamentRoom`) per tournament slug and uses the WebSocket Hibernation API (`ctx.acceptWebSocket`, `ctx.setWebSocketAutoResponse` for `ping`/`pong`). Connecting costs 1 request; outgoing pushes cost 0 requests; an idle hibernating room costs 0 GB-s. Example: 50 spectators over 3 hours is about 150 connect/publish requests instead of about 36,000 fifteen-second polls. Sockets are read-only and accepted only for published tournaments (`status IN ('live', 'completed', 'archived')`, `is_test = 0`). Draft or unknown slugs return `404` before upgrade. Client mutation messages are rejected. `POST /internal/t/:slug/publish` is protected by a constant-time Bearer or HMAC check against `LIVE_SYNC_INTERNAL_SECRET` (fail closed if missing or shorter than 32 bytes). HMAC signatures cover the uppercase method, pathname, and raw body, separated by newlines, so a signature for one tournament path cannot be replayed against another slug. The endpoint broadcasts `{ type: 'update', slug, version, updatedAt, snapshot }`. Pages WebSocket upgrades pass through `_middleware.ts` unchanged so `101` responses keep `response.webSocket`. Cross-origin `Origin` headers on `/ws/t/:slug` are rejected with `403`. Unpublishing to `draft` disconnects every socket in that room. If WebSockets are blocked or the Worker is not deployed, the client reconnects with jittered exponential backoff and falls back to `GET /api/t/:slug` ETag polling. CSP keeps `connect-src 'self'` because the browser talks only to the Pages origin. If a separate Worker origin is ever configured, add that exact `wss://` host to both `public/_headers` and `functions/lib/headers.ts` with no wildcards.
- **No forced mid-tournament updates:** Service Worker updates never reload an active tournament session mid-match; users can switch versions cleanly and fall back locally to the previous stable version (`N-1`).

## 7. System Status, Limits & Staging

- Dedicated **System Status / Free-Tier Limits** page showing D1 reads/writes, Worker requests, and Cloudinary usage (Phase 2), with local browser reset timestamps and direct action links on warnings.
- **Status endpoint:** `GET /api/status` is read-only. It returns the app version, D1 ping/size when measurable, free-tier reference caps, and the next UTC midnight reset instant. Daily Cloudflare analytics counters stay `null` until a server-side metrics source exists. The payload never includes account IDs, API tokens, or billing secrets. If Functions are unavailable, the client falls back to local browser storage metrics and the same reference caps.
- **Staging & Rollback:** Cloudflare Pages branch previews. The long-lived `staging` branch is aliased at `https://staging.parahyba-padel.pages.dev`. Production is `main` at `https://parahyba-padel.pages.dev`. Pages preview deployments share `env.preview` and the staging D1 database; production uses `env.production` and a separate D1 database. Instant rollback restores a previous production Pages deployment and does **not** rewind D1, so migrations follow **expand-and-contract**. Details: `docs/staging-and-rollback.md` and `docs/migrations.md`.
- **Health check:** `GET /api/health` pings D1 with a parameterized `SELECT 1` and returns `{ status, database }` without internal error details.
- **Version History:** The menu footer (`Version X.Y.Z ›`) opens a dedicated history page. The version string comes from `package.json`.
- **OCR import:** Tournament setup and late join can read a player list from a screenshot or photo with lazy-loaded Tesseract.js. Recognition stays in the browser; worker, WASM core, and Portuguese/German traineddata are copied to `/tesseract/` at build time.
- **Security headers:** `public/_headers` sets a same-origin Content-Security-Policy (no `unsafe-eval`, no third-party origins) plus `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy`. Script sources allow `'wasm-unsafe-eval'` so the self-hosted Tesseract WASM core can compile. `img-src` allows `blob:` for local screenshot previews. `connect-src` stays `'self'` for same-origin live-sync WebSockets. Pages Functions attach the same headers because `_headers` does not apply to Function responses.

## 8. Design Tokens

The binding visual source is `prototype/proto-v0.9.12.tsx`. Current tokens:
- **Background gradient:** `linear-gradient(165deg, #040E2B 0%, #071947 52%, #0B2563 100%)`
- **Background Navy:** `#051338` (deep) to `#0A1F56` (mid)
- **Primary Accent Orange:** `#F78812` / `#FF9B1A`
- **Highlight Lime:** `#D8F028`
- **Text:** `#FFFFFF` (primary), `#C9D8F5` (secondary)
- **Cards:** `rgba(5, 19, 56, 0.86)`, `1.5px solid #F78812`, radius 16, shadow `0 8px 24px rgba(0,0,0,0.28)`

## 9. Launch Decisions (Issue #10)

The owner confirmed these four launch decisions on 2026-12-26. They are locked for the public launch.

1. **Organizer device session TTL (#3):** A redeemed organizer device stays signed in for **24 hours** (`SESSION_TTL_SECONDS=86400`, already configured in production on Cloudflare Pages). This replaces the earlier proposal of expiry 7 days after the tournament ends. The 24-hour invite-link TTL and the 15-minute live QR TTL are unchanged.
2. **Super-Admin login method (#4):** Super-Admin signs in with the **Cloudflare secret passphrase** `SUPER_ADMIN_SECRET` via `POST /api/admin/session`, as implemented in PR #27: constant-time HMAC comparison, per-IP rate limits, a signed `HttpOnly` admin cookie, and server-side `session_version` revocation. A dedicated one-time admin setup link is not used. **Update 2026-12-26:** the owner asked for a neutral email + password login instead of a visible Super-Admin login. The login now takes `ADMIN_EMAIL` plus `ADMIN_PASSWORD` or the already saved `SUPER_ADMIN_SECRET` (at least 12 characters), or a D1 `user_accounts` row; see section 2. `SUPER_ADMIN_SECRET` stays intentionally unset in Cloudflare, so Super-Admin login remains fail-closed until the owner sets a personal passphrase.
3. **LGPD (Brazil) privacy defaults (#7, #11):** Public spectator and Club TV views (`/t/<slug>`, `/tv/<slug>`) show **full player names as entered by the organizer**. Photo GPS metadata stays hidden by default (`show_gps_public = 0`). Phase 2 (#11) shows a brief photo consent notice before upload. Draft notice (English specification):
   > Uploaded tournament photos may be visible to players and spectators through the public tournament link. GPS location metadata is stripped or hidden unless it is explicitly enabled.

   Reference wording for the Phase 2 UI:
   - German (`de`): "Hochgeladene Turnierfotos können für Spieler und Zuschauer über den öffentlichen Turnierlink sichtbar sein. GPS-Standortdaten werden entfernt oder ausgeblendet, sofern sie nicht ausdrücklich freigegeben werden."
   - Brazilian Portuguese (`pt-BR`): "As fotos do torneio enviadas podem ficar visíveis para jogadores e espectadores pelo link público do torneio. Os metadados de localização GPS são removidos ou ocultados, a menos que sejam ativados explicitamente."
4. **Final PWA app icon:** Keep the **Full** icon set currently active in `public/icons/` (`icon-192.png`, `icon-512.png`, `maskable-512.png`, and `apple-touch-icon-180.png`), matching `prototype/icon-variants/icon-512-full.png`. The emblem variants remain archived under `prototype/icon-variants/` and are not used in production.
