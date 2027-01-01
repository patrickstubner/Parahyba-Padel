# AGENTS.md — Parahyba Padel

## Project

Parahyba Padel is a free, offline-first Padel tournament web app (Americano & Mexicano) built with **Rsbuild**, **Rstest**, **React 19**, **TypeScript**, and **pnpm**. Target backend: **Cloudflare Pages + Workers + D1 (SQLite)**.

## Commands

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm run lint          # tsc --noEmit + eslint
pnpm test              # rstest run
pnpm run build         # rsbuild build
pnpm audit --audit-level=high
```

## Core Rules

### Language on GitHub
- Everything checked into GitHub must be in **English**: code, comments, identifiers, docs (`README.md`, `ARCHITECTURE.md`, `STATUS.md`, `AGENTS.md`, `CHANGELOG.md`, `SECURITY.md`), issues, PR titles/bodies, and commit messages.
- Never use the German sharp-s (Eszett) character in any newly authored file (for German UI strings in `de`, use `ss`).
- **All 11 app languages together:** Whenever UI copy is added, changed, or removed, update all 11 languages in `src/i18n/` (`pt-BR`, `de`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`) in the same change, with 100% key and placeholder parity and no empty values; use Swiss `ss` (never `ß`) in `de`, and never write "Super Admin" in any UI string.
- The archived reference files under `prototype/` preserve the original DE/PT Canvas phase as historical artifacts.

### App Version & Version History
- Whenever a pull request ships user-visible features or notable fixes, bump the `version` in `package.json` (the single source of `APP_VERSION` in `src/version.ts`).
- In the same pull request, prepend a matching entry to `VERSION_HISTORY` in `src/lib/versionHistory.ts` (newest first, same version number, date as `DD.MM.YYYY`, `kind: 'feature' | 'tech'`), with the title and items translated into all 11 supported languages (`pt-BR`, `de`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`). Use Swiss `ss` (never `ß`) in `de`, and never write "Super Admin" in version history text.
- Also add a matching version section to `CHANGELOG.md` (English). `VERSION_HISTORY[0].version` must always equal `APP_VERSION`; `src/versionHistory.test.ts` checks this and the 11-language coverage.

### Prototype Boundary
- `prototype/` (`v0.9.12`, `prototype/proto-v0.9.12.tsx`) is the **binding UI/UX source of truth**. Port its visual design, layout, copy, and interaction patterns 1:1 into `src/`. Do not invent a simplified or alternative UI.
- `prototype/` stays read-only. Never import from `prototype/` in `src/` or `tests/`, never include it in `tsconfig.json`, ESLint, or production builds, and do not modify archived prototype snapshots.
- Do not port the grey prototype debug/control bar (role/phase switcher). Features owned by later issues stay as prototype-looking placeholders or disabled entries until those issues land.
- Prototype-only test/demo toggles (such as "Offline testen" / "Testar offline" and the grey role/phase switcher bar) must NOT be ported into the production app. Keep only real product controls and genuine runtime state (for connectivity: `navigator.onLine` plus `online`/`offline` events).

### Package & Supply-Chain Policy (Mandatory)
- **Use `pnpm` only** — never `npm` or `yarn`.
- **4-day minimum release age (96 hours):** `pnpm-workspace.yaml` enforces `minimumReleaseAge: 5760` (minutes), and `.github/dependabot.yml` enforces `cooldown: default-days: 4`. Never lower or remove either setting.
- **No lifecycle scripts:** `.npmrc` sets `ignore-scripts=true`.
- Before adding or updating any dependency, verify that every direct and transitive version was published at least 4 days ago. The only allowed exception is an urgent security fix with no 4-day-old alternative, explicitly listed under `minimumReleaseAgeExclude` with CVE/GHSA ID, date, and reason, and removed once 4 days old.
- Keep pre-1.0 `@rstest/core` and `@rstest/adapter-rsbuild` pinned (and `jsdom` `< 31.3.0` while on `@rstest/core 0.12.6`).

### Security Check After Every Code Change
After every code addition or modification, run a focused security check before proceeding:
1. **Input validation:** Validate all user, URL, fragment, file, and network inputs.
2. **Injection & XSS:** No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, or `javascript:` URLs; parameterized SQL queries only in D1; validate `livestream_url` strictly to `https://`.
3. **Secrets & PII:** Never commit keys, tokens, passwords, or real personal emails/phone numbers. Run `gitleaks` and never log secrets or tokens.
4. **Auth & isolation:** Enforce `WHERE is_test = 0` server-side for organizer and spectator queries; organizer invite tokens belong in the URL fragment (`#token=...`), require two-step GET confirm + atomic POST consume, and issue signed `HttpOnly; Secure; SameSite=Lax` cookies.
5. **Dependencies:** Run `pnpm audit --audit-level=high` and verify 4-day release age. Record audit findings in `SECURITY.md`.
6. **Error handling:** Never leak stack traces or internal details to clients.

### Git, Branches & PRs
- One task, one branch, one agent; all changes go through pull requests.
- `main` is protected by the active `protect-main` ruleset: never commit directly to `main`, never force-push to `main`, and never delete `main`. Merge pull requests by squash only after `Lint, Tests, Build & Audit` and `Secret Scan (gitleaks)` pass.
- Delete merged branches immediately (`delete_branch_on_merge` is enabled on GitHub).
- Commit author/committer: `Patrick Stubner <691837+patrickstubner@users.noreply.github.com>`, clean English commit messages, zero trailers (no `Co-authored-by`, no `Signed-off-by`).
- Keep `AGENTS.md` lean (rules & workflow only). Put milestone history in `STATUS.md` and technical specs in `ARCHITECTURE.md`.

### Before Starting Work
1. Read `AGENTS.md`, `ARCHITECTURE.md`, and the top sections of `STATUS.md`.
2. Verify scope against the target GitHub issue; if requirements are ambiguous, ask before implementing.
3. Never trigger paid services or external cloud resource creation without explicit owner approval.

---

## Cursor Cloud Specific Instructions

Cloud Agents run in an isolated Ubuntu VM without the shared local machine.

### Read First
- Read `AGENTS.md`, `ARCHITECTURE.md`, and the top sections of `STATUS.md` (search older entries with `rg` instead of reading the whole file).

### Tools in This Environment
`.cursor/install-dev-tools.sh` installs pinned binaries under `~/.local/bin`:
- `rg` (ripgrep 14.1.1) for text search
- `ast-grep` (0.51.2) for structural code search (use `ast-grep`, not `sg`)
- `codebase-memory-mcp` (0.12.1) for callers, impact, and architecture queries (index under `~/.cache/codebase-memory-mcp/`)

If a binary is missing from `PATH`, run `export PATH="$HOME/.local/bin:$PATH"`. Never run `codebase-memory-mcp install` or `update`, and never commit `.codegraph/`, `graphify-out/`, `.serena/`, or `.codebase-memory/`.

### Order for Structure Questions
1. `STATUS.md` (top) and `ARCHITECTURE.md`.
2. Index tool before reading full files (`codebase-memory-mcp cli --quiet ...`).
3. `ast-grep` or `rg -l` / `rg -c` to narrow targets.
4. Read only the specific files and line ranges needed.

### Graphify MCP & Lean MCP Allowlist
- `.cursor/environment.json` allowlists only the hosted `graphify` MCP (`https://api.graphify.com/mcp`) to keep tool-schema token overhead low.
- Use Graphify when connected (`list_repositories`, `graphify_find`, `graphify_callers`, `graphify_impact`), noting that it reflects the indexed GitHub state rather than uncommitted local edits. Fall back to `codebase-memory-mcp` for local changes.
- Do not add additional MCP servers to `mcpServerAllowlist` without measuring token impact and getting owner approval.

## Prompt cache stability (token saving)

Keep the shared instructions for Parahyba Padel stable during an agent session to preserve the prompt cache. According to the [HOpt study](https://ut-infraai.github.io/2026/12/22/hopt/), cached input tokens can cost about 20 times less than fresh ones, and breaking the cache can make the same work up to 5 times more expensive.

- During a running agent session, do not edit `AGENTS.md`, `ARCHITECTURE.md` or `STATUS.md` used as agent context, agent rules or skills, or the MCP tool and server configuration (including the allowlist in `.cursor/environment.json`). Collect such changes and apply them at the end of the session or in a separate session.
- Keep stable instructions at the top of prompts and put variable content last.
- Avoid switching models or enabling and disabling tools in the middle of a session.
