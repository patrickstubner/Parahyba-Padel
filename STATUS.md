# Status — Parahyba Padel

> **Agent note:** Read the top sections first. Search older entries with `rg` only when needed.

## Current State (2026-12-25)

- **Repository bootstrapped (`v0.1.0`):** Public GitHub repository `patrickstubner/Parahyba-Padel` initialized with Rsbuild 2, Rstest 0.12.6, React 19, TypeScript (strict), `pnpm` 4-day supply-chain policy (`minimumReleaseAge: 5760`, `ignore-scripts=true`), GitHub Actions CI (lint, typecheck, unit tests, build, `pnpm audit`, pinned `gitleaks` 8.30.1), Dependabot (4-day cooldown), and Cursor Cloud Agent setup (`.cursor/environment.json` with Graphify allowlist + `.cursor/install-dev-tools.sh`).
- **Prototype archived:** Validated Canvas prototype `v0.9.12`, concept snapshot, mobile screenshots, and icon variants are archived under `prototype/`, and production PWA icons are in `public/icons/`.
- **Issue `#1` foundation landed:** Wrangler Pages + D1 config, initial expand-only migration, `/api/health`, parameterized query helpers, `https://` livestream validation, CSP/`_headers`, and staging/rollback docs. Cloudflare projects and D1 databases are **not** created from this repository change; the owner replaces placeholder IDs in `wrangler.jsonc` during one-time setup.
- **Issue `#2` tournament engine:** Pure client-side TypeScript engine in `src/engine/` for Americano (Team default, Individual, Mixed) and Mexicano (ranked, random, rematch avoidance, balanced, court-priority, Super 8), with flexible scoring, standings/tie-breakers, bye compensation, late joiners, court priority without forced rotation, and open or grouped tournaments. Covered by deterministic Rstest unit tests.
- **Issue `#5` setup and live match UI:** Mobile-first organizer UI wired to `src/engine/`, with compact header, `pt-BR`/`de` dropdown, 7-day menu card, templates, score entry, independent group rounds, live standings, landscape layout, and `localStorage` persistence.
- **Issue `#17` prototype UI/UX parity:** `prototype/proto-v0.9.12.tsx` is the binding visual and UX specification. The organizer app now follows that prototype for theme, compact header, flag language popover, menu, setup/templates, player cards, pointer drag-and-drop, live match view, score picker, standings, round animations, and landscape layout. Later-issue pages (`#4`, `#11`) remain prototype-looking placeholders.
- **Issue `#7` spectator view and Club TV mode:** Public read-only route `/t/<slug>`, accent- and case-insensitive spectator player filter, 16:9 Club TV mode under the current tournament (menu + live header, no back button, always unfiltered), and 15s ETag refresh with local `storage` fallback. Prototype-only offline test toggles are removed; connectivity uses real `navigator.onLine` events.
- **Issue `#9` system status and version history:** Dedicated System Status / Free-tier Limits page with local-browser reset time (timezone label), traffic-light warnings, and safe `https://` action links. Menu footer `Version X.Y.Z ›` opens Version History. Read-only `GET /api/status` reports D1 size and free-tier caps without secrets; static hosting falls back to local storage metrics without error noise. Prototype demo toggles are not ported.
- **Issue `#6` OCR player import:** Setup and late-join can import players from a screenshot or photo. Tesseract.js is lazy-loaded and runs entirely in the browser with self-hosted worker, WASM core, and `por`+`deu` traineddata. The file picker uses `accept="image/*"` without `capture`. Parsed names go through an editable checklist with duplicate/noise flags, select-all, optional group assignment, and a paste fallback. Images never leave the device.
- **Issue `#8` offline-first PWA:** Web App Manifest, same-origin Service Worker with app-shell caching, network-only `/api/*`, lazy `/tesseract/*` caching, IndexedDB persistence with `localStorage` migration and fallback, offline mutation queue with reconnect flush, and a prototype-styled organizer online/pending-sync banner driven by real `navigator.onLine` events. Spectator `/t/<slug>` and `/tv/<slug>` routes never write IndexedDB or `localStorage`. Service Worker updates do not force a mid-tournament reload; the previous shell cache is retained as `N-1`.
- **Issue `#3` organizer invite auth:** Personal one-time invite links (24h) and live QR codes (15m) with fragment-only tokens, two-step GET confirm + atomic POST consume, signed `HttpOnly; Secure; SameSite=Lax` cookies, revoke/replace, WhatsApp/`mailto:`/copy sharing, local QR rendering, and a static-hosting fallback when invite APIs are not deployed.
- **Issue `#24` spectator and Club TV live sync:** Companion Worker `workers/live-sync/` with SQLite Durable Object `TournamentRoom` and the WebSocket Hibernation API. Same-origin `/ws/t/<slug>` proxy, read-only published-tournament sockets, internal publish auth, jittered reconnect, ETag polling fallback, and a bilingual live-connection indicator replace the 15s countdown. Spectator `/t/<slug>` and `/tv/<slug>` still never write IndexedDB or `localStorage`. The owner deploys the Worker and binds `LIVE_SYNC`; this change does not create Cloudflare resources.
- **Next:** Remaining Phase 1 issues (`#4`, `#10`).

## Open Readiness Decisions (Tracked in Issue #10)

Before public club launch, confirm:
1. **Organizer device session TTL** after redeeming a one-time link (proposed default: until 7 days after tournament end).
2. **Super-Admin login method** (Cloudflare Worker secret passphrase vs. dedicated admin setup link).
3. **LGPD (Brazil) privacy defaults:** Full player names vs. first name + initial on public spectator links, plus brief photo consent notice for Phase 2 (GPS is already hidden by default).
4. **Final app icon variant** selection from `public/icons/` and `prototype/icon-variants/`.

## Roadmap Summary

- **Phase 1 (MVP — Issues #1–#10):** Cloudflare Pages/Workers/D1 foundation, Americano/Mexicano engine, one-time link & QR organizer auth, Super-Admin `is_test` isolation, setup & live match UI, Tesseract.js OCR player import, spectator & 16:9 TV mode, offline-first PWA, System Status/Limits, and launch readiness decisions.
- **Phase 2 (Issue #11):** Compressed WebP tournament photo upload to Cloudinary Free, EXIF extraction into D1, `show_gps_public` toggle (default off), and photo deletion page.
- **Phase 3 (Issue #12):** Gripo copy-paste/CSV import, English & Spanish locales, Instagram Story flyer export, and multi-day team tournaments.
