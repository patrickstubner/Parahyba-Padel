# Security — Parahyba Padel

## Security Posture

- **Package supply-chain:** `pnpm` only, `minimumReleaseAge: 5760` (4 days) in `pnpm-workspace.yaml`, `ignore-scripts=true` in `.npmrc`, and 4-day cooldown in `.github/dependabot.yml`.
- **Static & secret scanning:** ESLint forbids `dangerouslySetInnerHTML`, `eval`, `new Function`, and `javascript:` URLs; GitHub Actions runs SHA-256-verified `gitleaks 8.30.1` across full git history.
- **Runtime design rules:** Parameterized D1 queries only, server-side `WHERE is_test = 0` isolation for non-admin queries, URL-fragment one-time organizer tokens with two-step GET confirm + atomic POST consume, signed `HttpOnly; Secure; SameSite=Lax` cookies, strict `https://` validation on `livestream_url`, and GPS hidden by default for Phase 2 photos.
- **OCR import:** Player-list photos stay in the browser. Uploads are limited to JPEG/PNG/WebP/GIF and 10 MB, object URLs are revoked, Tesseract worker/core/language files are served same-origin, and CSP adds only `'wasm-unsafe-eval'` plus `img-src blob:` for local previews.
- **Offline PWA:** Service Worker caches only same-origin static assets, never `/api/*` or authenticated responses. IndexedDB stores non-secret tournament state only. Public spectator and TV routes do not write browser storage.
- **Organizer invites:** Tokens are 256-bit, stored only as HMAC-SHA-256 digests, transported in the URL fragment, previewed without consume, and redeemed with an atomic `status = 'open'` update. Session cookies are HMAC-signed, `HttpOnly; Secure; SameSite=Lax`, and fail closed when `SESSION_SIGNING_KEY` is missing or shorter than 32 bytes. Invite APIs set `Cache-Control: no-store`, enforce same-origin POSTs, and rate-limit with `429` plus `Retry-After`. QR codes are rendered locally; invite tokens are never sent to a third-party QR service.

## Audit Log

| Date | Scope | Checks | Result |
| --- | --- | --- | --- |
| 2026-12-25 | Initial repository bootstrap (`v0.1.0`) | `pnpm audit --audit-level=high`, 4-day release age check on all lockfile packages, `gitleaks`, PII review of `prototype/` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 real PII |
| 2026-12-25 | Issue `#1` Pages + D1 foundation | Parameterized D1 helpers, `https://` `livestream_url` validation, CSP/`_headers`, health endpoint error hygiene, `.dev.vars` gitignore, no new dependencies, `pnpm audit --audit-level=high`, `gitleaks` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
| 2026-12-25 | Issue `#2` tournament engine | Strict input/score validation, typed errors, no network I/O, no new dependencies, `pnpm audit --audit-level=high`, injection/XSS scan of `src/engine/` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
| 2026-12-25 | Issue `#5` setup and live match UI | Plain React text rendering, `https://` livestream validation via `validateLivestreamUrl`, CSP-safe CSS (no inline styles/scripts), `localStorage` parse guards, no new dependencies, `pnpm audit --audit-level=high` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
| 2026-12-25 | Issue `#9` system status and version history | Read-only `/api/status` without secrets or internals, allowlisted `https://` warning links with `rel="noopener noreferrer"`, JSON parse guards, local fallback without error leakage, no new dependencies, `pnpm audit --audit-level=high` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
| 2026-12-25 | Issue `#6` OCR player import | Client-only image processing, MIME/magic/size checks, object URL cleanup, self-hosted Tesseract assets, CSP `'wasm-unsafe-eval'` + `img-src blob:`, 4-day release age on `tesseract.js@7.0.0` and transitive packages, `pnpm audit --audit-level=high` | Clean — 0 high/critical vulnerabilities, 0 secrets |
| 2026-12-25 | Issue `#8` offline-first PWA | Same-origin SW GET-only caching, `/api/*` never cached, no new dependencies, CSP `worker-src 'self'` / `manifest-src 'self'`, spectator storage isolation, `pnpm audit --audit-level=high` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
| 2026-12-25 | Issue `#3` organizer invite auth | Fragment tokens, two-step confirm, atomic consume, HMAC cookies, rate limits, local QR, no new dependencies, `pnpm audit --audit-level=high` | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
| 2026-12-25 | Issue `#3` review fixes | Owner-only mutations, logout session bump, single-owner unique index, auth before rate limit, atomic rate-limit upsert | Clean — 0 high/critical vulnerabilities, 0 secrets, 0 new packages |
