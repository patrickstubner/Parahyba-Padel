# Changelog

All notable changes to Parahyba Padel are documented in this file.

## [Unreleased]

## [0.13.29] (2027-01-02)

### Added
- **Move games in the Americano schedule (#154, part 2):** Organizers can move unplayed group-phase games before the start and during a running Americano tournament, both via drag and drop and via a dedicated "Move" button opening a slot/court picker.
- **Mandatory confirmation popup:** Every move (including drag and drop) requires confirmation (Yes / Cancel; Cancel changes nothing). The dialog explains concretely what will happen (target court, day and approximate time), states clearly that the schedule will be changed, and on occupied slots offers **Swap** (preselected) or **Push later** (shifting only the same-court chain from that slot onward, listing every affected game with new times).
- **Overflow warning & conflict blocking:** Warns when shifting runs past the planned end of the day, and blocks any move that would double-book a player or a court in the same round.
- **Engine & live sync ("displayed == played"):** Moves are stored as persisted `scheduleOverrides` on `TournamentState` and honoured by both `projectAmericanoSchedule` and `generateRound`. Includes expand-only D1 migration `migrations/0015_schedule_overrides.sql` with missing-column fallback only when overrides are empty (failing closed on non-empty overrides until migration 0015 is applied) so spectators and TV receive the moved schedule via the existing snapshot/live-sync path.
- **Schedule view polish:** Added a preview note ("Preview: may shift if the player list changes") and deferred computing the live-tournament schedule projection until the collapsible `<details>` section is opened. No new dependencies.

## [0.13.28] (2027-01-02)

### Added
- **Full Americano schedule before the start (#154, part 1):** Before the start, Americano tournaments (individual, fixed-team and Mixed, open or grouped) show the full group-phase schedule instead of only the first matches. Each game shows day and approximate time, court, both teams and the group colour. A toggle switches between "Chronological" (all groups by time slot and court) and "Per group" (each group's games in time order).
- The schedule is produced by replaying the engine's own round generation on a copy of the tournament, so the displayed games, courts and rounds are exactly those played when the groups advance normally. Mexicano keeps the previous "First matches" view.
- During a running Americano tournament, the full schedule is available as a collapsible section below the current matches and marks played games.
- Final rounds are not listed because their pairings depend on the standings; a note explains this when finals are enabled.
- Moving games (part 2) is not included. No database migration and no new dependencies.

## [0.13.27] (2027-01-02)

### Changed
- **System status position in the main menu (#150):** Moved "System status / Limits" to appear directly before "Sign in" or "Sign out" for every role and state that shows it. All other menu entries keep their existing order.
- **Finals team count in Mixed groups:** In Setup, modes with changing partners, such as Individual Americano, count all players for the finals team count. Only fixed-team modes use the Mixed pairing count.
- No database migration and no new dependencies.

## [0.13.26] (2027-01-02)

### Fixed
- **Fixed teams in Mixed groups (#152):** Team Americano and Team Mexicano pair each player with the first free later player of the opposite gender. Random pairing matches men with randomly chosen women. Setup preview, player badges, live roster, presence changes, group moves, substitutions, team standings and finals use the same teams.
- Manual same-gender pairs are rejected with a clear error. Players without gender and surplus players remain unpaired and are named in the preview. Other group categories are unchanged.
- Published Mixed fixed-team order keeps teams adjacent so public and TV views show the correct teams without exposing player gender. No database migration and no new dependencies.

## [0.13.25] (2027-01-02)

### Changed
- **Single dropdown for finals (#147):** Removed the finals checkbox in Setup. The dropdown starts with "No final round", the default for new groups; selecting a format enables finals with that format. The tournament-wide setting uses the same control.
- The team count is shown to the right of the finals dropdown, and the nested finals box and its extra row were removed. Minimum team hints remain in the dropdown options, with a compact fallback warning.
- The display name preview now appears directly above the group row and name input, and updates live when the name or category changes. Groups open to all categories still show no separate preview.
- Existing stored settings remain compatible. No database migration and no new dependencies.

## [0.13.24] (2027-01-02)

### Changed
- **Finals in the group editor (#147):** Each active Americano group now shows its finals checkbox, finals format dropdown, team count and minimum team hints directly below the group row and above the gender options. The separate "Final rounds per group" section and its translation key are removed.
- Existing per-group values and defaults are unchanged. The shared seeding hint appears once below the group list. Tournaments without active groups keep the tournament-wide finals setting. No database migration and no new dependencies.

## [0.13.23] — 2027-01-02

### Changed
- **Unified group color palette:** Removed rose, coral, indigo and teal, along with the separate "Previous colors" section and its translations.
- Added a fifth row of six dark colors with white text: rust, raspberry, purple, denim blue, pine green and moss green. The picker now offers 30 colors in a single grid. Used-color numbers and the legend remain unchanged.
- Stored retired color ids are mapped to current colors when read by the client or server: rose to raspberry, coral to rust, indigo to purple and teal to pine green. The server stores only current palette ids; unknown values are still discarded. No database migration and no new dependencies.

### Fixed
- **Published group gender categories:** Client snapshots now include `genderCategory` for every group (`all` when unset), so the server stores each category, enforces the gender rules for published players, and returns the category to public `/t` and `/tv` views and live-sync. Individual player gender remains hidden from public responses. Added round-trip regression tests covering publishing, persistence, public rendering, imports, and rejected opposite-gender assignments.

## [0.13.22] — 2027-01-02

### Added
- **Group gender categories & optional player gender (#142):** Each group on the Setup screen has two checkboxes, Women and Men, on one line (wrapping only on very narrow screens), with a translated explanation underneath. Neither checked means `all`, only Women means `women`, only Men means `men`, and both means `mixed`. Categorized groups display a localized suffix such as `Avançado (Mixed)` in setup, live and public views, standings, TV, the tournament overview, flyers, and results graphics; the stored name is unchanged, and an equivalent existing trailing tag is not duplicated. The previous separate category badge is removed. The lightweight `M` / `F` toggle on players is hidden when all groups are `all` and appears automatically when any group uses `men`, `women`, or `mixed`. Multi-group linked entries share the same gender.
- **Strict Mixed pairing across Americano & Mexicano:** `Mixed` groups enforce 1 male + 1 female per team in Americano (`planMixedAmericano` with Berger pairings), Mexicano (`planMixedMexicano` supporting ranked, random, rematch avoidance, balanced, court priority, Super Mexicano, Super 8, Elo, and fixed-team modes), Smart Americano pull-forward, and Finals seeding (`#1M + #1F`, `#2M + #2F`, …). Untagged players sit out in Mixed instead of being guessed into a pool.
- **Opposite-gender move guards (client + server):** Players with a set gender (`male` or `female`) cannot be moved into an opposite single-gender group via Setup drag-and-drop (red rejection cue + toast), the multi-group "Groups for …" dialog (disabled option with reason), Live move-to-group, Live late-arrival, or server-side snapshot publish (`400 group_gender_mismatch`).
- **Organizer-only emergency substitution override:** During live substitutions, the organizer can toggle an explicit opt-in checkbox ("Allow any gender for this substitution (emergency)") with a warning. It applies only to that single substitution, never relaxes group membership moves or the two-courts-at-once multi-group clash rule, and is recorded as `kind: 'gender_substitution'` in the append-only `multiGroupOverrides` log with server-side author attribution (hidden from public API responses).
- **Import gender mapping & inference:** CSV/Excel/paste imports (`src/lib/gripoImport.ts`) recognize gender/sex columns and inline `(M)` / `(F)` markers, leave gender unset when absent, and infer group categories from `(M)` / `(F)` / `(Mix)` in new group headings.
- **Expand-only D1 migration (`migrations/0014_group_gender_categories.sql`):** Adds nullable `groups.gender_category` and `players.gender` columns, with automatic fallback in `functions/lib/tournaments.ts` and `functions/lib/publicTournament.ts` when running before migration 0014 is applied.
- **All 11 locales & tests:** Added 31 translated i18n keys across all 11 languages plus unit, persistence, migration-fallback, import, and UI tests (`tests/unit/engine/genderCategories.test.ts`, `tests/unit/genderPersistence.test.ts`, `src/groupGenderUi.test.tsx`).
### Fixed
- Public `/t` and `/tv` responses and live-sync snapshots no longer include individual player gender; group categories remain public.
- The engine rejects fixed teams in Mixed groups that are not 1 man + 1 woman, and every generated Mixed round is checked, including Smart Americano and duplicate-person repairs.
- An emergency gender substitution is authorized only for the exact substitute, replaced player, group, and matches recorded in the append-only log, which is saved atomically with the snapshot.
- Players without an allowed group, including imported players, remain unassigned with a hint instead of entering an opposite-gender group. Linked entries share one gender check, and incompatible group merges are rejected.

## [0.13.21] — 2027-01-02

### Changed
- **Expanded group color palette:** The main picker offers 24 colors chosen for perceptual distinctness in OKLCH on the dark navy background, all with WCAG AA contrast for dark badge text. All 14 previous colors retain their original values; four previous colors that closely resemble other colors remain available in a separate "Previous colors" section.
- **Used color marking:** In setup and live tournaments, colors used by other groups show a numbered marker linked to a legend of group names. Tooltips and accessible labels name those groups. The current group's color retains its white selection ring, and used colors remain selectable.
- **Default colors:** New tournaments, built-in templates, manually added groups, and imported new groups use a new default order whose first nine colors are highly distinct. Existing saved groups and saved custom templates keep their colors.
- New strings and version history are available in all 11 languages. No migration and no new dependencies.
- Tests: src/groupColorExpansion.test.tsx, src/groupColors.test.ts, src/groupColorsUi.test.tsx.

## [0.13.20] — 2027-01-01

### Security
- **Override log removed from the public tournament response (functions/lib/publicTournament.ts):** GET /api/t/:slug (and the live-sync snapshots built from the same loader) no longer include multiGroupOverrides, so the log of rest-rule overrides and the organizer name stored in by are not exposed publicly. The log stays stored in tournaments.multi_group_overrides and visible to the organizer on the organizer's own device. No schema change.
- **Append-only override log (functions/lib/tournaments.ts):** storeMultiGroupOverrides no longer replaces the stored log with the client's list. Stored entries are kept exactly as recorded (content, author and order); incoming entries are matched by a stable key (at, kind, groupId, roundNumber, sorted matchIds, person) and ignored when already stored, so a publisher cannot erase or rewrite entries. New entries are appended and still attributed to the authenticated actor on the server. Size cap: stored entries are never dropped; new entries are appended only while the log is below MAX_MULTI_GROUP_OVERRIDES (200).
- Tests: tests/unit/multiGroupServer.test.ts (public response without the log, anonymous and with the organizer cookie; empty or partial client list keeps stored entries; deduplication and no rewrite; size cap keeps stored entries).

## [0.13.19] — 2027-01-01

### Added
- **Players in several groups (setup multi-select):** The player menu in tournament setup ("«Name» move") is now "Groups for «Name»". Every group row is a toggle (`role="checkbox"`) with a check mark when active; the person's current groups start active. "Apply" commits the selection and "Cancel" or the X discards it. Applying with no group selected shows an inline hint and changes nothing. New strings are translated in all 11 languages.
- **Linked per-group entries:** A player record still belongs to one group. Each additional group gets its own record with the same name and the id `<rootId>__mg<n>`. `personOf()` maps linked ids (and substitution aliases of them) to the root record, so duplicate-person guards, substitution checks and renaming treat all entries as one person. No player column changes. Dragging an entry into a group where the person already plays is ignored, and removing or deactivating a group drops extra entries of the same person in one group.
- **Multi-group rules (`src/engine/multiGroup.ts`):**
  - **Rule (a), hard:** a person is never in two unfinished matches at the same time, anywhere. This is checked when a group round is generated (including `generateAllGroupRounds` and round recalculation), on every substitution (client engine; the snapshot API also rejects a live snapshot where one person has unfinished matches in two different groups with HTTP 409), when a finished or annulled match is reopened (reset to 0:0 or restore), and after live group moves and late-arrival / re-enable changes. Reopening is refused with a translated reason, and `finish_seq` is cleared when a match is reopened.
  - **Rule (b), rest:** between a person's match in one group and their next match in another group, at least one other actually played match (not involving that person) must have finished in the live completion order (`matches.finish_seq`). An annulled match that was never played does not count. Legacy fallback: finished matches without `finish_seq` count as finished before every match that has one; if no finished match has a sequence number at all, the order is unknown and the rest counts as done when at least one other played match exists, so legacy data never blocks forever.
  - **No automatic stall exception.** When a round or substitution is held back only by the rest rule and nothing else can progress (no unfinished match anywhere and no other group can start an allowed round), the organizer sees a translated explanation and an explicit "Start anyway" / "Substitute anyway" confirmation with a warning. The override never bypasses rule (a). Every override is logged durably with who, when, the round or matches and the person (`tournaments.multi_group_overrides`, JSON), and the log is shown to the organizer on the Live screen. Only authenticated organizers can publish snapshots; the server attributes new log entries to the authenticated actor.
  - Regenerating a round that already exists (move, presence change, recalculation) checks rule (a) but does not re-apply the rest rule to persons who were already scheduled in that round.
  - Migration `migrations/0013_match_finish_seq.sql` (expand-only) adds nullable `matches.finish_seq` and nullable `tournaments.multi_group_overrides`. Reads and writes fall back gracefully when it is not applied yet.
  - Limitation: the rest rule holds back the whole next round of a group, not a single match.
- Tests: `tests/unit/multiGroupPlayers.test.ts`, `tests/unit/multiGroupReviewFixes.test.ts`, `tests/unit/multiGroupServer.test.ts`, `src/multiGroupDialog.test.tsx`.

## [0.13.18] — 2027-01-01

### Changed
- **Consistent layout for tournament dates and times:** Every day in tournament setup, including day 1, now uses the shared `TournamentDayFields` component. The date spans the full first row, and the start time and optional end time appear below it in two equal columns on both mobile and desktop. Existing labels, translations, validation, and day removal are unchanged.

## [0.13.17] — 2026-12-30

### Added
- **Multi-day tournaments with persistent teams & cumulative standings (Issue `#115`):**
  - **Expand-only D1 schema & snapshot API (`migrations/0012_tournament_days.sql`, `src/lib/scheduleDays.ts`, `functions/lib/tournaments.ts`, `functions/lib/publicTournament.ts`):** Added nullable `tournaments.schedule_days TEXT` (`NULL` for single-day and older rows) storing up to 14 validated chronological `TournamentDay` entries (`dayNumber`, `date`, `startTime`, `endTime`). Both snapshot publishing (for single-day payloads) and public reads gracefully fall back when migration `0012` is not yet applied. Zero LiveSync Worker changes required.
  - **Deterministic multi-day scheduler & per-day standings (`src/engine/scheduleEta.ts`, `src/engine/standings.ts`):** Added `computeMultiDayRoundSchedule()` (works for both Americano and Mexicano, maps rounds across explicit day end times or splits open-ended days evenly, and keeps day-bucket boundaries deterministic across organizer, spectator, and TV), plus `computeDayStandings()` and `computeTeamDayStandings()`. Single-day tournaments keep 100% identical ETA and standings behavior.
  - **Setup, Live, Spectator, Pre-Start Preview, TV & Flyer/Results Graphics (`src/ui/SetupScreen.tsx`, `src/ui/LiveScreen.tsx`, `src/ui/StandingsTable.tsx`, `src/ui/PreStartPreview.tsx`, `src/ui/TvScreen.tsx`, `src/lib/flyerGenerator.ts`, `src/lib/resultsGraphic.ts`, `src/lib/tournamentDate.ts`):** Organizers can add/remove extra tournament days (`Day 2`, `Day 3`, …) in Setup while keeping fixed teams intact across all days; Live, Spectator, and Club TV show the active `Day X of N` badge, planned day + approximate start time per round, and cumulative overall standings with optional `[ Overall ] [ Day 1 ] [ Day 2 ] ...` filter pills; Pre-Start Preview lists every scheduled day and time window; Flyers and 9:16 Results Graphics render localized multi-day date ranges (`formatFlyerMultiDayDate`); and `isAfterTournamentDate()` stays active through the final scheduled day.
  - Added all 10 new UI strings and the `v0.13.17` version history entry across all 11 languages (`pt-BR`, `de` with Swiss `ss`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`); covered by `tests/unit/multiDaySchedule.test.ts` and `src/multiDayTournament.test.tsx`.

## [0.13.16] — 2026-12-29

### Added
- **Club & tournament sponsors data model and API (Issue `#121`):** Added expand-only D1 migration `migrations/0011_sponsors.sql` (`sponsors` and `tournament_sponsor_visibility`), server-side validation/signing in `functions/lib/sponsors.ts` and `functions/lib/sponsorApi.ts`, and Pages Function endpoints under `/api/sponsors/*` (admin-only writes) and `/api/t/:slug/sponsors/*` (organizer/admin tournament manager auth with 401-before-lookup anti-oracle and private/test isolation). Sponsor links are strictly validated to `https://` without credentials (`validateLivestreamUrl`); logos accept only JPEG/PNG/WebP re-encoded to WebP via canvas (`prepareSponsorLogo`) and stored via signed Cloudinary upload under `parahyba-padel/sponsors/` (no SVG, no arbitrary external URLs, CSP unchanged).
- **Public delivery & sponsor-aware ETag (`functions/lib/publicTournament.ts`):** `GET /api/t/:slug` now returns only public fields of active sponsors (`id`, `name`, `url`, `tagline`, `linkUrl`, `width`, `height`), omitting hidden sponsors and management metadata, gracefully falling back to `[]` if migration `0011` is not yet applied, and appending a deterministic sponsor fingerprint to the ETag whenever active sponsors exist so club sponsor edits reach spectators automatically.
- **Spectator bar, TV mode fixed footer & all-7 flyer templates (`src/ui/SponsorBar.tsx`, `src/ui/TvSponsorFooter.tsx`, `src/lib/flyerTemplates.ts`, `src/ui/FlyerGeneratorCard.tsx`):** Quiet non-sticky bottom sponsor bar on `/t/:slug` (pre-start, live, completed; zero horizontal overflow at 320 px / 390 px; respects `prefers-reduced-motion`); narrow fixed TV mode footer with 18s rotation and locally generated QR code (`qrEncode`) without covering standings or matches; automatic `«Patrocínio / Apoio»` row below `FOOTER_Y` on all seven flyer templates (template-matched accent tint, CORS-safe logo loading, optional export toggle, zero QR collision). Renders nothing when no sponsor is active.
- **Sponsor management & Setup controls (`src/ui/SponsorManagePage.tsx`, `src/ui/SetupSponsorsPanel.tsx`, `src/ui/AppMenu.tsx`):** Menu page to add, edit, reorder, and delete club sponsors (including Cloudinary asset cleanup) with a live spectator + TV preview, plus a Setup panel for one-click per-tournament enable/hide and optional tournament-specific sponsors. Includes a local in-browser preview mode with fictional example sponsors when migration `0011` is not yet applied.
- Added all 39 new sponsor UI strings and the `v0.13.16` version history entry across all 11 languages (`pt-BR`, `de` with Swiss `ss`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`); covered by `tests/unit/sponsorsApi.test.ts` and `src/sponsors.test.tsx`.

## [0.13.15] — 2026-12-29

### Added
- **Optional custom multi-line flyer text across all seven templates (`src/ui/FlyerGeneratorCard.tsx`, `src/lib/flyerGenerator.ts`, `src/lib/flyerTemplates.ts`):** Added a `<textarea>` (`data-flyer-note="1"`, up to `MAX_FLYER_NOTE_LENGTH = 240` characters with live counter) and pure `sanitizeFlyerNote()` helper (strips control characters, normalizes horizontal whitespace per line, preserves explicit line breaks). Every template (`classic`, `angled`, `court`, `coastal`, `arena3d`, `grandslam`, `palmcourt`) renders the custom note via `maybePushCustomNoteBlock()` in its own matching design language (frosted glass, orange accent bar, editorial side rules, or chamfered/rounded 3D bevel plaques) with automatic wrapping, compact vertical budgeting above `CONTENT_BOTTOM`, and zero overlap with groups or the QR card. Updated all 11 locales, version history, CSS (0 px mobile overflow at 390 px), and `src/flyerTemplates.test.tsx`.

## [0.13.14] — 2026-12-29

### Added
- **Three new 3D-depth flyer & results templates (`Arena 3D`, `Grand Slam`, `Palm Court`):** Extended `FLYER_TEMPLATE_IDS` (`src/lib/flyerGenerator.ts`) and `src/lib/flyerTemplates.ts` from 4 to 7 templates, available in both the tournament flyer generator (`src/ui/FlyerGeneratorCard.tsx`) and the 9:16 results graphic (`src/lib/resultsGraphic.ts`, `src/ui/ResultsShareCard.tsx`):
  - **Arena 3D (`arena3d`, `public/flyer-bg/arena3d.webp`):** Floodlit indoor glass-box arena with volumetric beam, chamfered 14 px beveled glass hero stage, 8-step extruded metallic typography, sculpted orange date banner, chamfered glass info plaques, and corner-bracketed 3D QR showcase card.
  - **Grand Slam (`grandslam`, `public/flyer-bg/grandslam.webp`):** Symmetrical golden championship stadium with double-bezel obsidian-and-gold hero crest, 9-step brushed-gold extruded title, overlapping Z-depth gold date plaque casting a shadow onto the recessed time/format bar beneath, and gold-bezel 3D QR showcase card.
  - **Palm Court (`palmcourt`, `public/flyer-bg/palmcourt.webp`):** Coastal Brazilian twilight padel court with foreground palm silhouettes, open-air 3D extruded typography, glowing turquoise-to-coral horizon accent bar, coral & frosted-teal 3D bevel pills, and 3D frosted QR showcase card.
- Added 3D CSS miniature swatches in `src/App.css`, 3D-perspective offline fallback backgrounds, and localized template names across all 11 supported languages (`pt-BR`, `de`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`).

### Fixed
- **Flyer calendar icon proportions (`src/lib/flyerTemplates.ts`):** Fixed `drawIcon('calendar')` height (`size * 1.7` -> `s * 1.7`) so the calendar icon stays cleanly centered inside date pills across all seven flyer templates.

## [0.13.13] — 2026-12-29

### Added
- **Setup team-pairing tool for fixed teams (Issue `#112`):** Added `src/ui/TeamPairingTool.tsx` and pure list-order helpers (`isFixedTeamDraft`, `pairOrSwapTeamPlayers`, `shuffleTeamPairs`, `restoreTeamOrder`) in `src/state/draftOps.ts`. Shown in Setup below `PlayerBoard` whenever fixed teams are active (both Team Americano and Team Mexicano, ungrouped or per active group). Organizers can tap two players to pair them or swap partners via a single symmetric swap (including trailing unpaired odd players), click **Random pairs** to shuffle within a group, or click **Reset order** to restore the pre-edit list order. `PlayerBoard` now shows live `T1`/`T2` badges in both ungrouped and grouped mode; untouched drafts preserve the default `(1+2, 3+4, …)` order.
- **Team Mexicano mode (Issue `#112`):** Added `'team'` (`mexicano_team`, zero D1 schema migrations) as a Mexicano variant in Setup, live Mexicano switching, public snapshots, InfoDialogs, and `"How we play here"`. Fixed pairs stay intact for the entire tournament (including random rounds, substitutions, presence toggles, and group moves); `planTeamMexicano()` in `src/engine/mexicano.ts` orders teams by current team standings (`#1 vs. #2` on Court 1, `#3 vs. #4` on Court 2, etc.), swaps `#2` and `#3` on 2+ courts when that avoids an immediate rematch, prioritizes teams with fewer played matches, and grants automatic bye compensation in `computeTeamStandings()` (`0` bonus). Odd player counts are rejected on creation and live switch with a clear warning.
- **Fixed-team parity across Spectator, Club TV, Winner Archive & 9:16 Results Graphic:** Updated `StandingsTable`, `TvScreen`, `LiveScreen`, `src/lib/podium.ts`, `src/lib/resultsGraphic.ts`, and `functions/lib/tournaments.ts` to use `isFixedTeamConfig()`, and updated `functions/lib/publicTournament.ts` to query `players` with `ORDER BY rowid ASC` so configured fixed pairs match identically across organizer, spectator (`/t/:slug`), and Club TV (`/tv/:slug`).
- Added all 17 new UI strings and the `v0.13.13` version history entry across all 11 supported languages (`pt-BR`, `de` with Swiss `ss`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`); covered by `tests/unit/engine/teamMexicano.test.ts` and `src/teamPairingTool.test.tsx`.

## [0.13.12] — 2026-12-29

### Fixed
- **Fair grouped court sharing when courts are locked or shared (`src/engine/engine.ts`):** `generateRound()` now applies a fair court cap (`groupedFairCourtLimit`) when no explicit `courtLimit` is passed and splits court availability into hard-occupied (unfinished match of another group, never stealable), truly free (preferred first), and soft-occupied (another group's already-finished round, used only as fallback when a group's own court is closed or shared) via `availableCourtsForGroupRound()`. Larger groups no longer grab 2+ shared courts and starve other active groups when courts are blocked or all matches finish simultaneously, while surplus courts are still allocated fairly once courts exceed active groups (or after another group completes finals). Also removed the redundant post-pass `assignCourtsByPriority()` call in `generateRound()` so soft-occupied courts are never stolen and `match.id` always stays aligned with `match.courtNumber`.
- **Closing a finished group round when no open court is free & court-move queue indicator (`src/engine/engine.ts`, `src/ui/LiveScreen.tsx`, `src/ui/TvScreen.tsx`):** Added optional `TournamentState.waitingGroups` (zero D1 schema migrations; sanitized on load in `src/state/storage.ts`) and `closeGroupRound()`. When all open courts are busy (including when an open match from a blocked court was moved onto an already-occupied court), organizers can still click **"Finish round (Group)"** (`groupFinishRound`, added in all 11 languages) on any already-scored group to move its finished round into Past Rounds and put the group into a clean waiting state (`noFreeCourt` + disabled `groupWaitingCourt`) without incrementing `groupRounds[groupId]`. Moving an open match onto an occupied court now marks target buttons with `· afterMatch`, tracks `queuedMatchIds`, and displays `⏳ courtWaiting` until the active match on that court finishes. As soon as a court finishes or a blocked court is reopened, the waiting group switches immediately to **"Start round (Group) →"** and generates the next sequential round. Covered by `tests/unit/engine/groupedCourtSharing.test.ts` and `src/groupedCourtSharing.test.tsx`.

## [0.13.11] — 2026-12-28

### Added
- **Public pre-start preview page on `/t/:slug` (`#118`):** `functions/lib/publicTournament.ts` now serves non-test, non-private tournaments in `draft` status with pre-start metadata only (`slug`, `title`, `eventDate`, `startTime`, `endTime`, `format`, `scoreUnit`, `scoreMode`, `targetValue`, format details, colored `groups`, `courts` names without unstarted livestream URLs, and registered `players`), stripping pre-generated `matches` and `groupRounds` while preserving strict `is_test = 0` and `is_private_test = 0` isolation.
- **Spectator "Starting soon" screen:** New `src/ui/PreStartPreview.tsx` renders a mobile-safe pre-start preview (zero horizontal overflow at 320 px and 390 px) showing the tournament title, localized date/time, format & scoring summary, colored group badges, and registered players — without empty round tables, standings, score inputs, or organizer actions. When the organizer starts the tournament (`draft` -> `live`), viewers already on `/t/:slug` automatically transition into the live tournament view via live sync / ETag polling.
- **Synced share-link guards:** `src/state/useOfflineSync.ts` exposes confirmed `syncedSlugs`; `src/App.tsx`, `src/ui/LiveScreen.tsx`, `src/ui/InvitePanel.tsx`, and `src/ui/FlyerGeneratorCard.tsx` never copy a placeholder `/t/torneio` or `window.location.href` fallback, and show honest offline or unsynced notices instead of silently copying a broken link.
- Added all 7 new pre-start preview and share-link guard labels across all 11 supported languages (`pt-BR`, `de`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`) plus API and E2E tests in `tests/unit/publicTournamentApi.test.ts` and `src/livePublishE2E.test.tsx`.

## [0.13.10] — 2026-12-28

### Security
- **ZIP central directory pre-check for `.xlsx` imports (#110):** `validateXlsxZipArchive()` in `src/lib/gripoImport.ts` parses the ZIP End Of Central Directory, Central Directory, and local file headers without decompressing any entry before invoking `read-excel-file`. Archives exceeding declared uncompressed size caps (`GRIPO_MAX_XLSX_UNCOMPRESSED_BYTES` = 20 MB total, `GRIPO_MAX_XLSX_ENTRY_UNCOMPRESSED_BYTES` = 10 MB per entry) or entry count (`GRIPO_MAX_XLSX_ENTRIES` = 256), as well as truncated, malformed, ZIP64, encrypted, multi-disk, overlapping, or size-inconsistent archives, are rejected cleanly with `invalid_xlsx`.
- **Prototype-safe group heading normalization (#110):** `CANONICAL_CATEGORY_NAMES` in `src/lib/gripoImport.ts` is now a `ReadonlyMap<string, string>` looked up via `.get()`, and `cleanGroupHeading()` preserves non-wrapping underscores so headings like `"Nível constructor"`, `"Categoria __proto__"`, and `"Level toString"` keep their literal text and never resolve inherited `Object.prototype` properties.
- Covered by unit tests in `src/gripoImport.test.tsx` (proving `read-excel-file` is never invoked on rejected archives) and end-to-end unmocked `.xlsx` tests in `src/xlsxHardening.test.ts`.

## [0.13.9] — 2026-12-28

### Added
- **Shareable 9:16 podium / results graphic for Instagram Stories (Issue `#114`):** Added `src/lib/resultsGraphic.ts` and `src/ui/ResultsShareCard.tsx`, mounted on the finished tournament view (`phase === 'finished'`) directly below the podium card in `src/ui/LiveScreen.tsx`.
- **1080 × 1920 client-side HTML5 Canvas export:** Reuses the four Parahyba Padel club templates (`Stadium`, `Torneio`, `Sunset`, `Night Court`), court background photos, club logo, group colors, and the live standings engine (honoring fixed-team Americano pairs, multi-group podiums, voided matches, player substitutions, and knockout finals). Includes optional final standings toggle and optional public results QR code with a 4-module quiet zone (`validateFlyerLink`), plus PNG download and Web Share API file sharing when supported.
- **Privacy & spectator policy:** Available read-only to both organizers and spectators on finished public `/t/<slug>` pages (never writes `localStorage` or IndexedDB in spectator mode). Private test and test tournaments never attach a public QR code or leak `#key=...` fragments.
- **Multilingual & tests:** Added all 6 `resultsShare*` labels and the `v0.13.9` version history entry across all 11 languages (`pt-BR`, `de` with Swiss `ss`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`); covered by `src/resultsShare.test.tsx`.

## [0.13.8] — 2026-12-28

### Added
- **Super Mexicano variant (Issue `#116`):** Added `super_mexicano` (`mexicano_super_mexicano`) as a Mexicano variant selectable in Setup and switchable live during a tournament. Pairings follow Classic Mexicano ranked order (top-ranked players on the top court), while wins on the round's top courts earn deterministic bonus points whenever at least 2 courts play in that round/group: **+2** per winning player on the top court, **+1** per winning player on the 2nd court, and **+0** on lower courts.
- **Standings, tie-breaks & edge cases (`src/engine/standings.ts`):** Added `superMexicanoCourtBonus()` and `StandingRow.bonus`. Total points include `realPoints + bonus + compensation`, while score difference (`+/−`) remains pure match score difference for fair tie-breaking. Draws, voided matches, bye compensation, and 1-court rounds/groups earn `0` bonus; score corrections and match voids/restores recalculate bonuses immediately; group court priorities and player substitutions are honored.
- **Transparent UI, spectator & TV display:** Added a `Bonus` column (`bonusShort`) and rule note (`superMexicanoBonusNote`) to `StandingsTable` (organizer live & public spectator `/t/:slug`) and `TvScreen` (16:9 Club TV), compact `⭐ +2` / `⭐ +1` badges on top-court match headers in `LiveScreen`, a clear 1-court hint (`superMexicanoOneCourtHint`) when fewer than 2 courts are open, and a dedicated **Super Mexicano** tab and comparison card in `InfoDialogs` and `"How we play here"` (`src/lib/howWePlay.ts`).
- **API, public snapshot parity, multilingual & tests:** Enabled `mexicano_super_mexicano` and persisted group `court_priorities` via expand-only `migrations/0010_group_court_priorities.sql` in `functions/lib/tournaments.ts`, `functions/lib/publicTournament.ts`, `src/lib/tournamentApi.ts`, and `src/lib/publicTournament.ts` so organizer, spectator (`/t/:slug`), and Club TV (`/tv/:slug`) compute identical bonuses and standings; added all 16 copy keys and the `v0.13.8` version history entry across all 11 languages (`pt-BR`, `de` with Swiss `ss`, `en`, `es`, `fr`, `it`, `nl`, `pl`, `ru`, `sv`, `ht`); covered by `tests/unit/engine/superMexicano.test.ts` and `src/variantInfo.test.tsx`.

## [0.13.7] — 2026-12-28

### Added
- **Winner archive in the tournament overview (Issue `#117`):** Completed and archived tournaments now display their top-3 podium directly in `src/ui/TournamentOverview.tsx` (per colored group via `GroupBadge`, or as a single podium for ungrouped tournaments, supporting both individual and fixed-team standings). Added shared `src/lib/podium.ts` reused on both client (`src/state/tournamentCatalog.ts`) and server (`functions/lib/tournaments.ts`) with zero D1 schema migrations, honoring voided matches, substitutions, and knockout finals while keeping strict `WHERE is_test = 0` and private-test isolation. Added a `🏆 Winners` chronological filter pill (`overviewFilterWinners`) and a direct `↗ Results page` link (`overviewPublicLink`) to `/t/<slug>` in all 11 languages.
- **Unchecked `Suplentes` / `Reservas` section in Gripo / WhatsApp import (Issue `#113`):** `src/lib/gripoImport.ts` now routes players listed under reserve / waiting-list headings (`Suplentes`, `Reservas`, `Lista de espera`, `Waitlist`, `Warteliste`, etc.) into `ParsedRoster.reserves` across text, OCR, CSV, and Excel inputs until the next real group heading. `src/ui/GripoImportCard.tsx` renders them in a dedicated dashed section unchecked by default (`gripoReservesLabel`, `gripoReservesHint` in all 11 languages) so organizers can opt in individual reserves before applying.

### Changed
- **Lighter `400×300` Cloudinary thumbnails in photo grids (Issue `#111`):** Added `PHOTO_THUMB_TRANSFORM = 'c_fill,w_400,h_300,f_auto,q_auto'` and hardened `photoThumbnailUrl()` / `isCloudinaryDeliveryUrl()` in `src/lib/photoApi.ts` (rejecting raw-URL `..`/`\` traversal before `new URL()`), wired into `src/ui/PhotoGallery.tsx` and `src/ui/PhotoManagePage.tsx` with one-time `onError` fallback to the original `photo.url`, while keeping the full-resolution WebP in the lightbox.

### Fixed
- **4-module QR quiet zone on pro flyer templates (Issue `#109`):** Raised `QR_QUIET_MODULES` to `4` in `src/lib/flyerGenerator.ts` (`drawQr`) and `src/lib/flyerTemplates.ts`, ensuring reliable full-poster QR scanning across all four pro flyer templates (`Stadium`, `Torneio`, `Sunset`, `Night Court`).

## [0.13.6] — 2026-12-28

### Fixed
- **Group deactivation reassignment selects on narrow phones (#108):** Stacked `.pp-group-deactivate-player` to a single full-width column below `480 px` in `src/App.css`, giving every closed `<select>` full dialog width so `"Nenhum grupo"` (`pt-BR`) and the equivalent `"No group"` labels in all 11 languages stay fully visible at `320 px` and `390 px` while keeping the `1280 px` desktop layout and single-row Setup group rows unchanged.
- **Long group name pills and badges without horizontal overflow (#108):** Constrained `.pp-pill`, `.pp-pills`, `.pp-tv-group-pills`, `.pp-group-badge`, and their flex header wrappers in `src/App.css`, `src/ui/GroupBadge.tsx`, `src/ui/PlayerBoard.tsx`, `src/ui/StandingsTable.tsx`, `src/ui/LiveScreen.tsx`, and `src/ui/TvScreen.tsx` so 45-character group names (including unbroken words) wrap or truncate cleanly with `title` tooltips and zero horizontal scrolling at `320 px`, `390 px`, and `1280 px`.

## [0.13.5] — 2026-12-27

### Fixed
- **Import recall for emoji-decorated player lines:** `src/lib/gripoImport.ts` no longer skips a line just because it contains an emoji. Leading and trailing emojis, keycap numbers ("1️⃣"), regional-indicator flags ("Otávio🇧🇪"), ZWJ sequences and decorative bullets are stripped before a line is classified, so "🎾 Viktor", "Ana 🎾", "🔥 Bruno", "👤 Carla" and "14- SERGIO 🍷" are recognized as players. Only emoji-only lines are skipped as decoration.
- **Status notes and OCR timestamps:** Trailing parenthetical notes such as "(confirmada)" or "(pago)" are removed from player names, and a trailing message time that OCR puts on the same line ("24-Beto 11:03") is stripped. Numbered items without a space after the separator ("19-Caio") keep working.
- **"Nível intermediário." as a group:** Harmless trailing punctuation (".") is stripped from short group headings, and "Nível <category>" / "Categoria <category>" headings are normalized to the built-in category ("Intermediário"), so they match the Setup group. Non-category levels such as "Nível 2" stay unchanged. Chat prose, greetings, prices ("R$ 35,00 + um brinquedo:") and list titles still do not become groups.

### Changed
- **Group color palette order:** Purple (`violet`, `#B197FC`) and yellow (`amber`, `#FCC419`) swapped places, so the palette order is emerald, sky, violet, amber, ... The third default group (Avançado) is now purple when it has no saved color.
- **Duplicate yellow replaced:** The gold swatch (`gold`, third from last, `#F5C542`), which looked almost identical to the yellow, is now orange (`#FD7E14`) and labeled "Orange" in all 11 languages. The palette id `gold` is kept so saved groups and published snapshots stay valid.
- **Import card title:** `gripoImportTitle` is now "Importar Gripo / WhatsApp" (and the matching phrasing in all 11 languages).
- Version history updated in all 11 languages; new recall tests in `src/gripoImport.test.tsx`.

## [0.13.4] — 2026-12-27

### Fixed
- **Stricter Gripo / WhatsApp OCR group detection:** `src/lib/gripoImport.ts` only treats a line as a tournament group when it is structurally a group or category label, such as an explicit keyword ("Grupo A", "Nivel 2", "Cat. B") or a known padel category ("Iniciante", "Feminino"). Lines ending with a colon, chat intros, sentences and reserve headings ("Suplentes", "Reservas", "Lista de espera") no longer become groups. Short decorated custom labels (for example "--- Turma da Noite ---") are still accepted.
- **WhatsApp noise filtering:** Chat chrome from screenshots and pasted text is skipped: the chat title above the status line, day separators ("Hoje", "Ontem"), media labels, status texts ("online", "digitando...", "12 participantes"), deleted-message notices, emoji-only lines, questions and sentences of six or more words. WhatsApp chat exports (iOS "[date, time] Sender:" and Android "date, time - Sender:") are detected, the timestamp and sender are stripped, and their commas are no longer mistaken for CSV separators.

### Changed
- **Reversible checkboxes in the import preview:** `src/ui/GripoImportCard.tsx` replaces the destructive remove buttons with checkboxes for each group and each player. Unchecked rows stay visible, dimmed and struck through, and can be checked again before importing. Unchecking a group excludes the group and its players.
- **"Players only (ignore groups)" option:** When groups were detected, a toggle imports all checked players without creating or assigning groups. New labels `gripoPlayersOnly`, `gripoIncludeGroup` and `gripoIncludePlayer` are added in all 11 languages.
- Covered by new tests in `src/gripoImport.test.tsx`; version history updated in all 11 languages.

## [0.13.3] — 2026-12-27

### Changed
- **Smart photo compression to about 300 KB:** `src/photos/compress.ts` now optimizes tournament photos towards about 300 KB (soft bound 350 KB) at up to 1600 px on the longest edge (previously up to 4096 px at WebP quality 0.95), with high-quality canvas smoothing (`imageSmoothingQuality = 'high'`).
- **Gentle path for small sources:** Sources of 300 KB or less keep their resolution up to 1600 px and are encoded at quality 0.92, stepping down through 0.88, 0.84 and 0.80 only while the result exceeds 350 KB. The canvas re-encode still strips the original EXIF data and keeps the WebP-only contract.
- **Adaptive path for larger sources:** Larger sources start at 1600 px with qualities 0.82, 0.76, 0.70 and 0.64 and stop at the first result of at most 350 KB; if none fits, 1280 px is tried at 0.76, 0.70 and 0.64. If nothing reaches 350 KB, the smallest result is kept.
- **5 MB upload limit restored:** `MAX_UPLOAD_BYTES` and backend `MAX_PHOTO_BYTES` return from 10 MB to 5 MB. If the smallest result is still above 5 MB, last-resort qualities 0.6 and 0.5 are tried, and the photo is rejected with `compressed_too_large` if it is still above 5 MB.
- **Backend edge limit aligned:** `MAX_PHOTO_EDGE` in `functions/lib/photos.ts` returns from 4096 to 1600. URL, MIME, auth and rate-limit checks are unchanged.
- **Updated hints:** The gallery, compression, system status and "too large after compression" messages in all 11 languages, `docs/CONCEPT.md` and `STATUS.md` describe the new target.

## [0.13.2] — 2026-12-27

### Changed
- **Near-original tournament photo quality:** Photos now keep up to 4096 px on the longest edge (previously 2048 px), so standard 12 MP phone photos such as 4032 x 3024 are uploaded at their native resolution, and are encoded as WebP at quality 0.95 (previously 0.90). Larger photos are scaled to 4096 px with high-quality canvas smoothing (`imageSmoothingQuality = 'high'`). In headless Chrome, three 4000 x 3000 sample photos encoded to about 3.7 to 5.4 MB.
- **10 MB upload limit:** `MAX_UPLOAD_BYTES` in `src/photos/compress.ts` and `MAX_PHOTO_BYTES` in `functions/lib/photos.ts` rise from 5 MB to 10 MB, matching the 10 MB per-image limit of the Cloudinary Free tier.
- **Gentle size fallback:** If the 0.95 encode is larger than 10 MB, the encoder steps down through qualities 0.92, 0.88, 0.84 and 0.78 and stops at the first step that fits (previously 0.84, 0.78 and 0.72 against a 5 MB limit).
- **Backend edge limit aligned:** `MAX_PHOTO_EDGE` in `functions/lib/photos.ts` rises from 2048 to 4096 so full-resolution uploads are accepted by `POST /api/t/:slug/photos`. URL, MIME, auth and rate-limit checks are unchanged.
- **Updated hints:** The gallery, compression, system status and "too large after compression" messages in all 11 languages, `docs/CONCEPT.md` and `STATUS.md` describe the new limits.

## [0.13.1] — 2026-12-27

### Changed
- **Higher tournament photo quality:** Photos are now scaled down in the browser to at most 2048 px on the longest edge (previously 1600 px) and encoded as WebP at quality 0.90 (previously 0.78), with high-quality canvas smoothing (`imageSmoothingQuality = 'high'`). Faces and fine details stay noticeably sharper. Typical phone photos now become roughly 0.7 to 2 MB depending on detail, still well within the Cloudinary Free tier.
- **Gentle size fallback:** If the 0.90 encode is larger than the 5 MB upload limit, the encoder now steps down gradually through qualities 0.84, 0.78 and 0.72 and stops at the first step that fits, instead of dropping straight to 0.6.
- **Backend limit aligned:** `MAX_PHOTO_EDGE` in `functions/lib/photos.ts` rises from 1920 to 2048 so 2048 px uploads are accepted by `POST /api/t/:slug/photos`. Upload validation, signed Cloudinary uploads and the 5 MB size limit are otherwise unchanged.
- **Updated hints:** The gallery, compression and system status notes in all 11 languages, `docs/CONCEPT.md` and `STATUS.md` describe the new limits.

## [0.13.0] — 2026-12-27

### Added
- **Unified Gripo / tournament roster import:** New client-side import card placed directly before manual group definition in Setup. Supports CSV/TSV, Excel (`.xlsx` via lazy-loaded `read-excel-file/universal-single-thread`), Copy & Paste (sectioned Gripo/WhatsApp lists, tabular rows, or plain player lists), and screenshot OCR reusing the existing same-origin Tesseract.js setup.
- **Interactive preview & confirmation:** Organizers can review and edit detected groups (showing existing vs. new groups with their assigned palette colors) and players, choose between **Merge with existing** and **Replace groups & players**, or cancel with zero draft changes.
- **Hardened import limits:** Enforces file-size caps (1 MB text/CSV, 2 MB `.xlsx`, 10 MB image), row/column/group/player limits, name normalization, prototype-pollution guards, and a clear localized prompt when a legacy binary `.xls` file is uploaded.

### Changed
- **Unified Setup import entry:** Removed the duplicate player-only screenshot button from `PlayerBoard` in Setup so all roster imports flow through the single Gripo Import card before manual groups (late-player `ScanPanel` in Live view remains intact).
- **Flyer background loader cleanup:** Removed duplicate JSDoc above `drawFlyer` and stopped caching transient `null` background load failures in `loadFlyerBackground`.

## [0.12.1] — 2026-12-27

### Added
- Optional groups on the tournament flyer: when the tournament has active groups, the tournament flyer card shows a "Show groups on flyer" checkbox right below the template picker. It is off by default, so the flyer is created without the groups heading and without the colored group badges. Checking it draws the colored group badges exactly as in v0.12.0. Without groups, the date, time and format are spaced evenly above the QR card in all four templates. The label is available in all 11 languages.

### Fixed
- A court background photo that failed to load (for example because of a short network hiccup) is no longer cached as missing, so the next flyer render tries to load it again. Successful loads are still cached.
- Removed a duplicate documentation comment above `drawFlyer`.

## [0.12.0] — 2026-12-27

### Changed
- Pro flyer designs: the four selectable 9:16 (1080 x 1920) tournament flyer templates were redesigned in the style of the Parahyba Padel club posters. Each template draws a same-origin court photo background from `public/flyer-bg/` (`stadium.webp`, `sunset.webp`, `nightcourt.webp`, about 46-85 KB each) and falls back to a rich canvas gradient when the image cannot be loaded. No external request and no new dependency.
- Stadium (`classic`): floodlit night court background, an orange corner slash, the club logo in a circular badge at the top, a slightly skewed dark glass hero frame with a glowing orange double border and a bold italic two-tone title (white + orange), a glossy orange slanted date pill with a calendar icon, dark time and format pills with a clock icon, colored group badges and a glowing dark QR card.
- Torneio (`angled`): club tournament poster style with diagonal orange corner slashes, a stacked skewed dark ribbon and glossy orange hero banner tilted by -6 degrees, a flying padel ball with speed lines in the top-right corner, two-column glowing info cards for date, time, venue and format, colored group badges and a slanted QR card with orange corner brackets.
- Sunset (`court`): sunset background with the ball on the net, a large two-tone display title, a glowing orange parallelogram date ribbon, a time and format pill, colored group badges and a translucent QR card above the net.
- Night Court (`coastal`): midnight court background, an editorial oversized two-tone headline (warm off-white + orange), solid orange date and time pills with calendar and clock icons, colored group badges and a minimal glowing QR card above the illuminated court.
- The template ids (`classic`, `angled`, `court`, `coastal`) are unchanged, so saved template choices in `localStorage` keep working. The template names are now Stadium, Torneio, Sunset and Night Court in all 11 languages, and the small picker previews match the new designs.
- The QR card sits just above the net and ball, and the footer sits directly under the QR card, so the bottom of the poster stays open for the court. If there is not enough room, the spacing above the QR card shrinks so group badges never run into the QR card.

## [0.11.0] — 2026-12-27

### Changed
- Setup group rows: each group in the setup group list now stays on one single line at every screen width, including 320 px and 390 px phones: checkbox, group name, color button and the move-up and move-down arrows. On screens up to 480 px the gaps and icon buttons are more compact, and the name input shrinks as needed.
- The × button that removed a group from the setup group list was removed. Unchecking a group leaves it out, groups can be renamed freely, and extra groups are added with "+ Group".

### Added
- Reassignment dialog when deactivating a group: unchecking a group without players deactivates it immediately. If one or more players are assigned to the group, the group stays active and an accessible modal dialog (`role="dialog"`, `aria-modal="true"`, focus kept inside, Escape closes) names the group and lists every affected player.
- Each listed player has a dropdown with the remaining active groups plus "No group", which is the default, so groups can be deactivated one after another. When at least one other active group exists, a "Move all to" dropdown sets the target for all listed players at once.
- "Reassign & deactivate" moves each player to the chosen group (or leaves the player without a group) and deactivates the group in one state update through the new pure helper `deactivateGroupWithReassignment`. Targets that are not another active group fall back to no group. "Cancel", the close button, a click on the backdrop and Escape abort without changing the group or any player.
- All new texts are available in all 11 languages.

## [0.10.0] — 2026-12-27

### Added
- Flyer templates: the "Tournament flyer" card in tournament setup has a compact template picker with four clearly different 9:16 (1080 x 1920) templates: Classic Club (the refined dark navy club layout), Dynamic Poster (diagonal accent ribbons, a hero title banner tilted by -6 degrees with a lime accent bar, an asymmetric date, time and venue block, and a QR block with bold angled corner brackets), Court Split (blueprint-style padel court lines, a dark header band with the club logo, a left-aligned oversized title, a two-column info grid for date, time, venue and format, and a bottom QR strip) and Coastal Light (warm sand background, sun and ocean waves, turquoise and ocean-blue accents, deep navy text, white cards and a high-contrast QR card).
- The picker is an accessible radio group with a small color preview for each template and localized names. It uses two columns on narrow screens and four columns on wider screens. Switching a template immediately regenerates the live preview, and the selected template is used for "Download PNG" and "Share".
- The last selected template is remembered in `localStorage` on the same device. The stored value is checked against the template allowlist (`classic`, `angled`, `court`, `coastal`); unknown or unreadable values fall back to Classic Club.
- All templates use each group's assigned color, show the club logo inside a circular badge, and handle long tournament names, an optional subtitle, an optional venue, one to eight groups and flyers with or without a QR code. Rendering stays fully client-side with HTML5 Canvas and adds no dependency. All new texts are available in all 11 languages.

### Fixed
- Classic flyer: the club logo now sits inside a clean circular badge filled with the logo's own backdrop color and outlined with an orange ring, so the darker square edge of the logo image is no longer visible.

## [0.9.0] — 2026-12-27

### Added
- Group colors: each group automatically gets its own color from a curated palette of 14 easy-to-read default colors (emerald, sky, amber, violet, rose, cyan, lime, coral, indigo, teal, fuchsia, gold, slate and red; every badge text meets WCAG AA contrast). Groups store only a palette id, never raw CSS.
- Color picker: in tournament setup (group list) and in the "Players and groups" section of the live view (organizers only), a compact color button next to each group opens the 14 palette swatches as an accessible radio group. A newly added group gets the first palette color that is not yet used.
- Colored group badges: the group color is shown consistently wherever groups appear: standings group headers and group filter pills, court cards of current matches, current-round group headings, past-round group headings and filter pills, the TV mode group filter, TV standings and TV court badges (live and "Up next"), the setup player board group sections and move targets, the merge dialog, court priority headings, and the group chips of the 9:16 tournament flyer.
- Persistence: the group color is stored locally, in saved templates and in D1 (new nullable `groups.color` column, migration `0009_group_colors.sql`). Snapshot publishing validates the color against the palette allowlist (unknown values are stored as no color), and the public tournament endpoint returns it. Older tournaments and rows without a saved color get deterministic colors based on the group position. All texts are available in all 11 languages.

## [0.8.0] — 2026-12-27

### Added
- Tournament flyer generator: tournament setup has a new collapsible "Tournament flyer" card that creates a 9:16 (1080 x 1920) PNG flyer in the Parahyba Padel club style (deep navy background with subtle court lines, club emblem, orange and lime accents) for Instagram Stories, WhatsApp status or email. It uses the tournament name (with a localized placeholder when empty), the date and start time localized for the active interface language (plus the end time when set), the format with its active variant (the same label as the "How we play here" card), and the active groups from setup as chips. It works before any players are added.
- Optional info or registration link: the organizer can paste a WhatsApp group, Gripo, Instagram or club link. Only absolute `http://` or `https://` links without credentials are accepted; other schemes such as `javascript:` or `data:` are rejected with a hint. A valid link adds a locally generated QR code and the short display link to the flyer.
- The card shows a live scaled preview, a "Download PNG" button (`parahyba-padel-<tournament-slug>-flyer.png`) and, when the browser supports sharing files, a "Share" button that uses the Web Share API. Everything is generated in the browser; nothing is uploaded. All texts are available in all 11 languages.

## [0.7.0] — 2026-12-27

### Changed
- Spectator menu sign-in: on shared tournament links (/t/<slug>) and public TV links, the menu entry "Organizer access (one-time link or QR code)" is replaced by "Sign in" (sign in with email and password). It opens the email + password login page as a dedicated menu page on the shared URL, with exactly one active menu entry; back and cancel return to the shared tournament. After a successful sign-in the app opens the normal organizer view with the recognized administrator or organizer session. One-time invite links (/t/<slug>/einladen) keep working unchanged. The unused organizer access help page and its translation keys were removed.
- "Install app" in the hamburger menu is now functional instead of showing a "Coming soon" notice. When the browser provides an install prompt (Chrome and Edge on desktop and Android), the entry opens the browser's install dialog directly. Otherwise it opens a dedicated "Install app" page with a "Back to tournament" button and short instructions: on iPhone and iPad "Share" and then "Add to Home Screen", in other browsers the browser menu option "Install app" or "Add to Home screen". The instructions are available in all 11 languages.
- The "Install app" menu entry is hidden completely when the app already runs as an installed app (standalone display mode, iOS home-screen mode, or after installation), and an open install page closes in that case.
- TV mode header: the separate "TV mode" status row below the app header is removed to save vertical space. The live-sync indicator (for example "Live") now sits in the app header actions, next to the language selector, while TV mode is open; on narrow screens (520 px and below) only its colored status dot is shown, and the status text stays available to screen readers.
- TV mode group filter: with more than one group, the group filter ("All groups" plus each group, in group setup order) moved out of the "Current standings" card to directly below the app header, because it filters the whole TV page (standings, live matches and "Up next"). With up to three groups on a wide screen it is shown as horizontal pills. With more than three groups, or on screens up to 700 px wide, it is shown as a direct "All groups" button plus a single-group dropdown, so one click always returns to all groups. Knockout stage badges stay visible next to the filter; tournaments with at most one group keep the stage and random-round badges where needed.

### Added
- Login hint: a subtle note below the email + password login form explains that additional organizers can also join with a one-time link or QR code shared by an organizer, translated into all 11 languages.

### Fixed
- "How we play here" explains the active tournament variant: the expandable card in the live view (organizer and spectator) previously described only classic ranked Mexicano or rotating-partner Americano. It now shows the format and the active variant in its heading (for example `Mexicano · Swiss mix`) and explains that variant's pairing rules with the same texts as the variant info dialogs: Mexicano ranked (Classic), balanced (Swiss mix), rematch avoidance (Partner rotation), court priority (Rei da Quadra), Super 8 and random, the hidden Elo rating when Elo pairing is enabled, and Americano Team, Individual and Mixed / 2 pools. The dynamic scoring, winner, group and schedule lines are unchanged.
- Rating-Elo pairing: Mexicano tournaments with Rating-Elo (`useElo: true`, stored option `ranked`) generated their next rounds with the classic standings-based ranked pairing, because `planMexicano` returned early for `ranked` and `court_priority` before reaching the Elo branch. Rating-Elo now pairs players by their hidden Elo rating (after the games-played fairness selection), including when the stored option is `court_priority` or `balanced` after a live switch to Rating-Elo. Super 8 and random pairings still ignore Elo, and round 1 still uses the classic starting pairing. The "How we play here" card already describes exactly this behavior.

## [0.6.2] — 2026-12-27

### Fixed
- Stale live-sync group order on spectator links: the live-sync Durable Object replays its cached snapshot to every new spectator socket, and that cache is only rewritten by a publish. After the group setup-order fix, a room cached before that fix (for example `t1798320806766` at version 12) still replayed the old alphabetical group order with the same version, and the browser let this equal-version WebSocket update overwrite the fresh `GET /api/t/:slug` result. The Pages WebSocket proxy (`/ws/t/:slug`) now re-publishes the current D1 snapshot to the room before forwarding the upgrade, so the replayed snapshot matches the HTTP response (best-effort; a failed refresh never blocks the socket). In the browser, a WebSocket snapshot whose version equals the version already applied no longer replaces it, while newer WebSocket versions still apply and an HTTP snapshot of the same version can still correct a stale socket snapshot that arrived first. The companion Worker `parahyba-padel-live-sync` is unchanged and does not need a redeploy.

### Added
- Manual group reordering: the group list in setup and the organizer section "Players and groups" on the live screen show move-up and move-down buttons for each group (disabled at the first and last position, with accessible labels naming the group). The new order is stored in the setup draft or the tournament state, published with the tournament snapshot, and used by live standings, group filters, past rounds, TV mode and spectators.

## [0.6.1] — 2026-12-27

### Fixed
- Current matches are ordered by court setup order: in "Current matches" (organizer and spectator views) and in TV mode, matches within a round and the active round blocks of several groups are sorted by the court's position in the court setup (Quadra 1, Quadra 2, Quadra 3 ...). Matches without a known court come last, and group blocks that share the same lowest court keep the group setup order.
- Matches within each past round are also listed in court setup order; past rounds stay grouped by group in group setup order.
- Groups keep their setup order on the spectator link: `GET /api/t/:slug` read groups with `ORDER BY name ASC`, so spectators saw groups alphabetically instead of in the order they were entered. Groups are now returned in insertion order (`ORDER BY rowid ASC`), which follows the order of the published snapshot. No database migration is needed.
- TV mode standings with several groups: when "All groups" is selected, TV mode shows a separate standings table for each group, with its group heading, in group setup order, instead of merging all players into one combined table. Selecting one group pill still shows only that group's table, and tournaments with at most one group keep the single table.
- TV mode round numbers with several groups: the top TV mode badge, the live matches heading and the "Up next" heading no longer show one global round number, which was misleading when groups were on different rounds. Every live match card and every "Up next" card shows its court, its group and that group's current or next round (for example `QUADRA 3 · Iniciante · ROUND 7`), and the cards stay sorted in court setup order. Tournaments with at most one group keep the round number in the headings.

### Added
- Past rounds grouped by group: with more than one group, "Past rounds" shows the standings-style group filter pills (All plus each group) and lists each group's rounds under its group heading, for organizers and spectators.

## [0.6.0] — 2026-12-27

### Fixed
- Language flags in the header language button and the language dropdown are now self-contained inline SVG graphics instead of Unicode emoji, so they render correctly in Chrome, Edge and Firefox on Windows, where country-flag emoji fall back to letter pairs such as DE, BR or GB.
- The language dropdown no longer shows a horizontal scrollbar on Windows, where classic scrollbars take space inside the menu.

## [0.5.0] — 2026-12-27

### Added
- Match voiding and mid-tournament group moves: void and restore matches (voided matches keep their score but are excluded from standings), and move players or fixed teams between groups with schedule and standings recalculation (#52).
- Mid-tournament injury player substitution: replace an injured or withdrawn player with a walk-in, an inactive player, or an active player from another team or group; scored or voided matches keep their original players and scores (#54).
- Temporary late-arrival disabling: disable players or fixed teams that have not arrived yet and re-enable them on arrival, with smart recalculation of the remaining matches and a live Mexicano catch-up estimate (#56).
- Detailed Mexicano and Americano variant explanations ported from the prototype: one tab per variant plus a comparison tab, detailed live format rules, and current Elo ratings per group (#58).

### Fixed
- `generateRound` no longer resets `config.useElo` when round 1 is generated for a Rating-Elo tournament, and the standings table scrolls inside its card instead of widening the page at 320 px (#58).

## [0.4.0] — 2026-12-26

### Added
- Editing of past-round scores with optional recalculation of the next round (#43).
- Multilingual UI for all 11 supported languages with 18 club flags in the language menu and English as the fallback for unsupported browser languages (#39).
- Decluttered signed-in UI and simplified score entry without the plus/minus steppers (#47).
- Americano player schedule filter for upcoming matches, TV stage readability polish, and optional Americano final rounds (#48).
- Per-group Americano finals, including a Round of 32, and dynamic approximate start times (ETAs) for Americano schedules (#50, 2026-12-27).

### Changed
- Clearer spacing between form fields and action buttons on login, password reset, and user management; invite inputs stack on narrow phones (#41).
- Stale offline queue items are cleared locally, and the current tournament state is published to the live-sync Worker after tournament creation (#41).

## [0.3.0] — 2026-12-26

### Added
- Neutral email and password login with a show/hide password toggle and a compact header user badge (#29).
- Admin user management, account status control, and one-time password reset links valid for 60 minutes (#30).
- Private test tournaments visible only to their creator, with co-organizer invites, a secret spectator link, and a Test badge (#31).
- Mobile score scroll guard (press and hold to open a score field) and an extra confirmation before changing a result after the tournament day (#32).
- Round transition animation scoped to the group that advances, and protection against accidental score selection on touch release (#33).
- Narrow-phone (320–390 px) layout polish, clearing of the scoring target while typing, and scoring-mode defaults.
- Setup validation from the prepare button, with the first invalid field highlighted and scrolled into view and the existing-tournament notice placed above the button.
- Phase 2 tournament photo upload and gallery: client-side WebP compression and EXIF extraction, signed Cloudinary upload and delete, GPS hidden by default, and an LGPD notice (#11).

## [0.2.0] — 2026-12-25

### Added
- Client-side Tesseract.js player import from camera or screenshot, with local file validation, editable selection checklist, duplicate filtering, group assignment, and paste fallback. OCR assets are self-hosted; CSP allows `'wasm-unsafe-eval'` and `img-src blob:` only.
- Offline-first PWA: Web App Manifest, Service Worker app-shell caching with network-only `/api/*` and lazy `/tesseract/*`, IndexedDB persistence with `localStorage` migration, offline sync queue with reconnect flush, and a prototype-styled organizer connectivity banner.
- Organizer invite auth: one-time fragment links and local QR codes, two-step confirmation, atomic token consume, signed HttpOnly session cookies, revoke/replace, and WhatsApp/email/copy sharing.
- Organizer auth review fixes: owner-only invite management, server-side logout invalidation, single-owner bootstrap, auth-before-rate-limit, and a stable post-redeem confirmation screen.
- Real-time spectator and Club TV live sync: companion Worker with SQLite `TournamentRoom` Durable Object, WebSocket Hibernation, same-origin `/ws/t/<slug>` proxy, internal publish auth, jittered reconnect, ETag polling fallback, and a bilingual live-connection indicator instead of the 15s countdown.
- Live-sync review fixes: pass WebSocket `101` upgrades through Pages middleware, bind publish HMACs to method and path, reject cross-origin spectator sockets, ignore stale snapshot versions, poll on version-only updates, and keep the reconnecting indicator during backoff.
- Super-Admin secret login, signed admin sessions with server-side revocation, `is_test = 1` isolation on spectator/organizer/WebSocket/live-sync queries, and a Tournament Overview for listing, opening, creating, and confirming deletion of local or D1 tournaments.
- Review fixes: unauthenticated tournament deletes return `401` without an `is_test` oracle, co-organizers cannot delete tournaments, created tournaments get an owner row, overview delete/logout state stays consistent, and live-sync disconnect clears Durable Object room state.
- Delta review fixes: tournament list/delete authorization uses organizer IDs instead of display names, remote delete treats network/`5xx`/HTML fallbacks as failures, and `POST /api/tournaments` is limited to owners and Super-Admin.

## [0.1.0] — 2026-12-25

### Added
- Cloudflare Pages + D1 foundation: `wrangler.jsonc`, `.dev.vars.example`, initial expand-only migration, `/api/health`, parameterized query helpers, strict `https://` livestream validation, CSP and security headers, and staging/rollback documentation.
- Pure TypeScript tournament engine (`src/engine/`) for Americano and Mexicano, including Team-Americano default, six Mexicano pairing options, flexible scoring, standings, bye compensation, late joiners, court priority, and group merge.
- Setup and live match UI: compact header, `pt-BR`/`de` language dropdown, tournament templates with a 1-tap demo, drag-and-drop player cards, score entry, live standings, landscape layout, and offline `localStorage` persistence.
- Review fixes for the live UI: smallest-group late joiners, overwrite confirmation, stricter session validation, and draft menu routing.
- Prototype v0.9.12 UI/UX parity for the organizer app: visual tokens, compact header, language popover, menu, setup flow, player cards, live match controls, standings, and landscape layout.
- Spectator view and 16:9 Club TV mode: public `/t/<slug>` read-only route, accent-insensitive player filter, unfiltered TV dashboard, 15s ETag refresh with local fallback, and removal of the prototype offline test toggle.
- System Status / Free-tier Limits page with local browser reset time, warning thresholds, safe `https://` action links, `/api/status` with local fallback, and Version History from the menu footer.
- Initial public repository bootstrap (`Rsbuild` + `Rstest` + `React 19` + `TypeScript` + `pnpm`).
- Starter shell with Parahyba Padel design tokens, PWA manifest, icons under `public/icons/`, minimal `pt-BR`/`de` locale switcher, and initial Rstest unit tests.
- Supply-chain and security baseline: `pnpm` only, `minimumReleaseAge: 5760` (4 days), `ignore-scripts=true`, Dependabot 4-day cooldown, GitHub Actions CI with `pnpm audit` and SHA-256-verified `gitleaks 8.30.1`.
- Cursor Cloud Agent setup (`.cursor/environment.json` with Graphify allowlist, `.cursor/install-dev-tools.sh`, `.cursorignore`).
- Archived validated clickable prototype `v0.9.12`, concept snapshot, screenshots, and icon variants under `prototype/`.
