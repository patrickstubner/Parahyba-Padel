# Parahyba Padel: Concept and Free Architecture

> English copy of the current concept page “Parahyba Padel: Concept and Free Architecture” (updated 26 Dec 2026). The technical specification derived from it is in [`ARCHITECTURE.md`](../ARCHITECTURE.md). The earlier concept snapshot from the click-prototype phase is archived at [`prototype/concept-v0.9.12.tsx`](../prototype/concept-v0.9.12.tsx). This document contains no passwords, secrets or tokens.

Full concept for our own free padel tournament web app (Americano and Mexicano) with three roles (spectator, organizer and Super-Admin with isolated test tournaments), access via a personal one-time link (as of 24 Dec 2026), club TV view, photo gallery and a 100% free backend without a credit card. Accounts are separated: Google, Cloudflare and Cloudinary run under the dedicated club account parahybapadel.jp@gmail.com; only GitHub stays on Patrick's personal account.

## 1. Overview, Name and Languages

The project is called exactly what both flyers say: **Parahyba Padel** (GitHub repository: **Parahyba-Padel**). The goal is a fast, ad-free web app for one-day tournaments at the club in João Pessoa that has no subscription costs and covers all the core features of paid services such as americano-padel.com itself.

- **Project name:** Parahyba Padel (GitHub repo: Parahyba-Padel)
- **Languages in the app:** Bilingual: Brazilian Portuguese (PT-BR) and German, with a language dropdown in the app header (implemented in the click prototype, starts in German). The dropdown shows only the flag and code of the selected language (e.g. «🇩🇪 DE ▾») and opens a compact menu anchored to the button with «🇩🇪 DE · Deutsch», «🇧🇷 PT · Português», plus «🇬🇧 EN · English (bald)» and «🇪🇸 ES · Español (bald)» as disabled previews, so more languages can be added later without taking up space
- **Language in the GitHub repo:** Everything in the repo is in English (code, comments, issues, README, ARCHITECTURE, STATUS)
- **Language of this concept:** English
- **Cost rule:** Strictly 0 CHF / 0 USD architecture with no credit card on file
- **Accounts:** Google/Gmail, Cloudflare and Cloudinary under the dedicated club account parahybapadel.jp@gmail.com; GitHub under Patrick's personal account patrickstubner (see section 5b)

## 2. Three User Groups and Their Views

The application has three layers: players and spectators only read, the Parahyba Padel organizer manages the real club tournaments, and the Super-Admin (Patrick) runs and tests the app directly in production. This way the public link can safely be shared in WhatsApp groups and shown on a club TV, while test data stays invisible to the club.

| Layer | Sign-in | Sees | May |
| --- | --- | --- | --- |
| 1. Player / spectator | Not signed in, public link | Only real club tournaments (is_test = 0): live standings, rounds, photos, TV view | Read only, change nothing |
| 2. Organizer (Parahyba Padel, club admin) | Personal one-time link (or one-time QR code on site) from the Super-Admin or the main organizer, shared by them via WhatsApp or email; afterwards this device stays signed in as organizer for exactly this tournament (co-organizers too) | Only real club tournaments (is_test = 0), never test tournaments | Create tournaments, register players, enter results, generate rounds, upload photos |
| 3. Super-Admin (Patrick) | Separate Super-Admin access with its own secret, independent of the club's one-time links | Full overview of all tournaments: club tournaments and test tournaments (is_test = 1) | Everything organizers and spectators can do, plus open, change or delete any tournament and create isolated test tournaments |

- **Organizer** — **Personal one-time link instead of a PIN and mail server**: No user account, no password, no PIN and no mail server: the main organizer receives a personal one-time link from the Super-Admin (optionally a one-time QR code on site) and creates their own one-time links for co-organizers. The link is shared directly through their own WhatsApp or email app. The normal tournament link (/t/<slug>) always remains the spectator link. After the two-step activation, the Cloudflare backend issues a signed session for exactly this tournament, and the device stays signed in there as organizer. All write endpoints check this session on the server and reject revoked access and test tournaments (is_test = 1). Details are in section 2a. _(Protected)_
- **Super-Admin** — **Separate access with its own secret**: Patrick opens his own admin entry, for example via a discreet admin item in the menu with a secret passphrase or via a one-time admin setup link. The backend compares the Super-Admin secret with a separate value stored as a Cloudflare secret, which is never in the repo and has nothing to do with the club's one-time links. He then receives his own signed admin session and manages all tournaments, including the isolated test tournaments (is_test = 1). A club access can therefore never gain Super-Admin rights, and changing one secret does not affect the other accesses. Since 26 Dec 2026 the app also offers a neutral email + password login for admin and organizer accounts stored in D1. _(Super-Admin)_

- **Test isolation** — **Test tournaments stay invisible to the club**: Every tournament Patrick creates for testing in Super-Admin mode gets is_test = 1. The Cloudflare backend filters all organizer and spectator queries on the server with WHERE is_test = 0: overview lists, public link, TV view, photo gallery and offline sync. Even if someone knows the direct link of a test tournament, the server answers club and spectator requests with “not found”. After testing, Patrick deletes the test tournament with one click, including its groups, players, matches and test photos. In addition, signed-in users can mark a tournament as a private test tournament that only its creator, invited co-organizers and holders of its secret view link can see. _(is_test = 1)_
- **Devices** — **Responsive: phone, desktop and club TV**: Mobile-first for quick entry at the court and WhatsApp links; desktop for calm preparation, photo upload and the Super-Admin overview; a dedicated 16:9 monitor view (/tv/<slug>) for the screen in the clubhouse.
- **Navigation** — **Hamburger menu for organizer and Super-Admin**: Organizers and the Super-Admin use the hamburger menu (☰) in the app header to open “Neues Turnier erfassen”, “Turniere” (a table of all running and finished tournaments; for the organizer only club tournaments, for the Super-Admin also the isolated test tournaments) and “App installieren” (to the home screen). Since version 0.9.10 the current tournament appears as a card at the very top of the menu; the earlier duplicate entry “Aktuelles Turnier” is gone. Since version 0.9.11, “TV-Modus” (PT: “Modo TV”, full screen for the club monitor or projector) sits directly under this card and only when there is a current tournament.
- **Signed-in state** — **No top banner; user, role and sign-out are in the menu drawer**: Since 26 Dec 2026 the app no longer shows a signed-in banner at the top of the page. When someone is signed in (Administrator, Organizer or Co-organizer), the former “Sign in” menu entry becomes a single “Sign out” entry that also shows the signed-in user and their role underneath its label (since 27 Dec 2026 there is no separate account card at the top of the menu). After signing out, the menu shows “Sign in” again. When nobody is signed in, the menu shows no account summary and keeps “Sign in”.
- **Score entry** — **Direct score field and score picker, no `−`/`+` buttons**: Results are entered by tapping the score field of a team, which opens the score picker with the possible values; past-round results are corrected the same way in the inline editor. The `−` and `+` stepper buttons next to the score fields were removed from live matches and from the past-round inline editor. On touch screens the picker opens after holding the score field for 250 ms (previously 500 ms); moving the finger to scroll cancels the hold, and tapping or clicking outside the picker closes it. Mouse, pen and keyboard open the picker immediately.
- **Spectators** — **No overall list, only the direct link**: Spectators who are not signed in see the hamburger menu (☰) with “App installieren”. There is no longer an organizer login there, because organizers come in through their personal one-time link; only the Super-Admin entry may be discreetly reachable. Since version 0.9.11 the spectator menu also shows the current tournament card and, directly below it, “TV-Modus” (PT: “Modo TV”), if there is a current tournament. They see no tournament overview or admin menu items, and the tournament page itself stays completely free of login buttons. Before the organizer clicks “Start tournament”, opening a prepared tournament’s direct link (`/t/<slug>`) shows a clean public “Starting soon” preview page (title, date/time, format, colored groups and registered players, with no empty rounds or organizer controls) and transitions automatically into the live tournament view once kickoff starts. Once live, the direct link takes them straight to their tournament, where they see all matches (running and finished), the live standings and photos. If a court has a livestream link, a small “Livestream” link (PT: “Ao vivo”) appears next to the court name and opens the stream in a new tab; without a link, nothing appears. A short, collapsible mode info explains how this tournament is played (Americano with fixed partner rotation or Mexicano with pairings by current standings).
- **Entry** — **Date and times for single-day and multi-day tournaments (`v0.13.17`)**: The entry form starts as a fast single-day tournament (tournament name, native date picker, start time, optional end time), and organizers can optionally add extra tournament days (Day 2, Day 3, …, up to 14 days) with individual dates and time windows. Fixed teams persist across all days, rounds display their planned day and approximate start time, and standings default to cumulative overall results with optional per-day tabs.
- **Co-organizers** — **Invite more organizers with a personal one-time link**: When creating a tournament, and also later during the tournament day, the main organizer can add more people by name under “Weitere Organisatoren” (email optional, only as a note). For each person the app creates a personal one-time link and optionally a one-time QR code to scan at the court. The main organizer shares it themselves via WhatsApp, their email app or by copying; the app sends nothing automatically. The invited person opens the link, confirms “Zugang aktivieren” and is then an organizer on exactly this device for exactly this tournament: enter results, add late players, upload photos. Access can be revoked at any time and never grants access to test tournaments (is_test = 1).
- **Groups & Gender Categories (`v0.13.22`)** — Each group defaults to **All** and can optionally be set to **Men**, **Women**, or **Mixed** using two checkboxes, Women and Men (neither: All; both: Mixed); categorized groups display the localized category in parentheses after the group name without changing the stored name. Players only show a lightweight `M` / `F` toggle when at least one group uses a gender category. Mixed groups strictly pair 1 man + 1 woman per team across Americano, Mexicano, Smart Americano, and Finals. Players with a set gender cannot be moved into an opposite single-gender group (enforced in Setup drag-and-drop, multi-group assignment, Live moves, late arrivals, and server validation). For real live emergencies, the organizer can opt into a single-use any-gender override during substitution, which still enforces the two-courts-at-once clash rule and is recorded in the append-only organizer override log.
- **Scoring** — **Games (default) or points, fixed total or first to X**: Unit: games (default in Brazil and at Parahyba Padel) or points. Mode: fixed total (e.g. exactly 6 games or 24 points in total; during the tournament day the opposing team is filled in automatically to reach the sum) or first to X (e.g. whoever first reaches 4 or 6 games or 16 points; both teams are entered independently, up to the target value). The target value is freely chosen in a number field (1 to 99), with no fixed presets.

> **Club TV / monitor view (/tv/<slug>) within the free limits:** The TV view runs on a PC connected to a monitor or TV in pure read-only mode without scrolling: the large live standings on the left, the matches currently running on each court at the top right, and the next round (who plays whom next) at the bottom right. Live sync for spectators and the club TV runs over real-time WebSockets through a free companion Worker with a SQLite-backed Cloudflare Durable Object (TournamentRoom + WebSocket Hibernation API, similar to Padel Counter V2). Results appear immediately (under 100 ms) instead of after a seconds countdown. Example for a 3-hour tournament with 50 spectators and 100 result updates: only 1 request per spectator when connecting, outgoing pushes cost 0 requests, and an idle room costs 0 GB-s (about 150 requests instead of 36,000 with 15 s polling). If a club Wi-Fi blocks WebSockets, a lean ETag polling fallback kicks in automatically.

## 2a. Access via Personal One-Time Link (as of 24 Dec 2026)

On 24 Dec 2026 Patrick decided to change the access concept: instead of the previously planned email PIN with automatic sending, the app generates personal one-time links that the Super-Admin or the main organizer sends themselves through their own WhatsApp or email app. This keeps all three roles, and it still needs only free services: no mail server, no own domain, no credit card.

> **Note on the click prototype:** This concept describes the new one-time link model (as of 24 Dec 2026). The click prototype (version 0.9.12) now simulates this flow completely: creating a one-time link, sharing via WhatsApp, email or copy, a real QR code, two-step activation with a confirmation page, checking for already used or revoked links, plus “Widerrufen” (revoke) and “Neuer Link” (new link). Real redemption between two devices only works in the finished app with Cloudflare Pages Functions and D1.

| Role | How they get in | What applies afterwards |
| --- | --- | --- |
| Spectator (unchanged) | Opens the normal tournament link (/t/<slug>), no login | Read only: live standings, matches, player filter, photos and TV mode |
| Main organizer (owner) | Personal one-time link from the Super-Admin, optionally a one-time QR code on site | Exactly this device stays signed in as organizer for exactly this tournament and can invite co-organizers |
| Co-organizer (co_organizer) | Personal one-time link from the main organizer (or from the Super-Admin), optionally a one-time QR code | Exactly this device stays signed in as organizer for exactly this tournament |
| Super-Admin (Patrick) | Separate admin entry with a secret passphrase, or a one-time admin setup link | Separate signed admin session, all tournaments including isolated test tournaments (is_test = 1) |

- **Sharing** — **Sent through the organizer's own apps, without a mail service**: After a one-time link is created, the app shows four buttons: “Per WhatsApp teilen” (share via WhatsApp; wa.me or the phone's Web Share API), “Per E-Mail öffnen” (open in email; mailto:, opens the user's own email app with a prepared text), “Link kopieren” (copy link) and “Einmal-QR-Code anzeigen” (show one-time QR code, for scanning at the court right away). The app itself sends nothing, so no mail API, no domain and no credit card are needed.
- **Spectator link** — **The normal tournament link always stays the spectator link**: Anyone who opens or forwards /t/<slug> only sees the read-only view. Only the one-time activation of a personal one-time link switches exactly this device or browser to organizer rights for exactly this tournament. Other tournaments are not affected.
- **Preview protection** — **Link preview bots must not consume the link**: WhatsApp, Telegram, Gmail and security scanners often fetch sent links automatically with a GET request to generate a preview. A simple one-time link that is consumed as soon as it is opened would then be invalid before the person taps it. Therefore the token sits after the # character in the URL fragment (/t/<slug>/einladen#<token>): the browser never sends the part after # to the server in the GET request, and it does not end up in server logs either. In addition, the link is only consumed in the second step.
- **Token** — **Strong random token, stored in D1 only as a hash**: The token is generated on the server with crypto.getRandomValues (32 bytes, encoded as Base64URL). D1 stores only the SHA-256 hash with its own salt per invitation (tournament_invites.token_hash and token_salt), never the plain text.
- **Expiry** — **Short validity depending on the channel**: One-time links sent via WhatsApp or email are valid for 24 hours (configurable up to 48 hours). The one-time QR code for scanning at the court is valid for 15 minutes. After that, the activation page shows “Bereits verwendet oder abgelaufen” (already used or expired), and a new one-time link is needed.
- **List** — **Every access is listed by name**: Under “Weitere Organisatoren” (more organizers), each person is listed with their name (display_name), an optional email only as a note or contact, their role (main organizer or co-organizer) and a status: “Aktiv” (active, one-time link redeemed), “Offen” (open, link created but not yet activated), “Abgelaufen” (expired) or “Widerrufen” (revoked). The main organizer sees the list for their tournament, the Super-Admin sees the lists of all tournaments.
- **Revocation** — **Immediate revocation with one click**: “Widerrufen” (revoke) sets revoked_at on the access and on its open invitations and increases session_version by 1. On every request the server compares the session_version from the cookie with the one in D1, so even sessions of this person that are already active are rejected immediately on the server. Open, unused one-time links of this person also become invalid.
- **Loss** — **Easy replacement if a phone is lost or cookies are deleted**: If the phone is lost, cookies were deleted or a new browser should be used, the main organizer or the Super-Admin simply creates a new one-time link for this person. No password reset is needed. The old access can be revoked beforehand if necessary.
- **Test tournaments** — **Test tournaments stay separate from club access**: One-time links exist only for club tournaments. When a link is redeemed, the server also checks is_test = 0, and all organizer access stays filtered to is_test = 0 on the server. Only the Super-Admin sees and edits test tournaments (is_test = 1), through the separate admin session.

**Two-step activation**

1. **Step 1: Open the link (GET), the token is not consumed yet.** The invited person taps /t/<slug>/einladen#<token>. The page reads the token from the fragment and only shows a confirmation page: “Als Organisator für Turnier X anmelden?” (sign in as organizer for tournament X?) with name and role and the button “Zugang aktivieren” (PT: “Ativar acesso”). A preview bot that only fetches the link sees at most this page and consumes nothing.
2. **Step 2: Tap “Zugang aktivieren” (POST).** The browser sends the token in the POST body to the Cloudflare backend. The backend computes the hash and atomically runs in D1: UPDATE tournament_invites SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? (plus checks for a non-revoked access and is_test = 0). The activation is accepted only if exactly 1 row changed (changes = 1). If two devices tap at the same time, exactly one wins.
3. **Afterwards: signed session, the token disappears from the address bar.** The backend sets a signed session cookie (HttpOnly; Secure; SameSite=Lax), bound to tournament_id, organizer_id and session_version. The browser immediately removes the #<token> from the address bar with history.replaceState and opens the tournament in the organizer view. From now on the one-time link is permanently invalid; opening it again shows “Bereits verwendet oder abgelaufen” (already used or expired).

> **Optional and later, not in the MVP:** If automatic email sending is wanted later, it would be possible with an own domain and Resend Free. If an account login without a one-time link is wanted later, “Sign in with Google” via Firebase Auth on the Spark plan would be possible (free, via .firebaseapp.com, without an own domain). Neither is needed for the start. Since 26 Dec 2026 the app additionally offers a neutral email + password login for accounts stored in D1.

## 3. Americano vs. Mexicano (Analysis of americano-padel.com)

On americano-padel.com, Americano and Mexicano are played as individual point systems: every round goes to a fixed total number of points (typically 16, 21, 24 or 32 points; at 32 points each team serves 4 times). Every rally won counts as 1 point. If a match ends 17:15, both players of team A receive 17 points each and both players of team B receive 15 points each. In case of a tie, the point difference (+/-) decides, then the number of wins.

| Format | Pairing logic | Players and courts | Best use |
| --- | --- | --- | --- |
| Americano | Fixed rotation: everyone plays once with every other player as partner. | Ideal with 4, 8, 12, 16, 20 or 24 players (1 to 6 courts); odd numbers work with fair byes. | Social club tournaments, similar skill level per group. |
| Mexicano | Dynamic after every round: the standings decide the new pairings (e.g. 1+4 vs 2+3 on Quadra 1). The organizer can insert individual random rounds at any time. | Any number from 4 players up; strong players move up to the top courts. | Mixed skill levels, matches as balanced and exciting as possible. |
| Super Mexicano (optional, Phase 2) | Like Mexicano, but with extra bonus points for wins on the top courts. | Like Mexicano (makes sense from 8 players / 2 courts). | Competitive ranking evenings with extra dynamics. |
| Team Americano / Mixed (optional, Phase 2) | Fixed pairs play everyone against everyone (or mixed doubles). | Even number of teams (4, 6, 8 teams). | Club championships or mixed events. |

| Scoring mode | Target value | Compensation per missing match | Display in the standings |
| --- | --- | --- | --- |
| Fixed total (points) | 21 | ½ × 21 = 10.5, rounded down to 10 points | Player with 1 match fewer and 0 real points: “10 (+10)”; with 2 matches fewer: “20 (+20)” |
| First to X (games) | 6 | ½ × 6 = 3 games | Player with 1 match fewer and 0 real games: “3 (+3)” |
| Everyone played the same number of matches | any | no compensation | Only real points, no brackets, no legend; the “Sp.” column on the far right shows the matches played |
| Americano | any | never any compensation | Only real points and the “Sp.” column |

- Random rounds in Mexicano: On the tournament day, next to “Nächste Runde generieren” (generate next round, by standings) there is the button “Random-Runde einfügen” (PT: “Inserir rodada aleatória”). It shuffles the next round randomly, within each group if groups are active, to vary the pairings. This round carries the badge “Random” (PT: “Aleatória”); afterwards the following round can again be generated normally by standings or randomly again. The rules shown to spectators mention this option.
- Column order of the live standings: The most important value comes first, namely the points or games (column header “Punkte” or “Games”). Order: # | Spieler | Punkte or Games | +/- | S | U | N | Sp. (PT: # | Jogador | Pontos or Games | +/- | V | E | D | J). The number of matches played (“Sp.”, PT “J”) comes last. This applies to all tables: open tournament, every group table, starting table, final table and TV view, in portrait and landscape. The columns have compact spacing with tabular figures, and the player column shortens long names with “…”, so nothing overflows even with 8 columns at 390 px width. Every column header has a tooltip (e.g. “Siege” wins, “Unentschieden” draws, “Niederlagen” losses, “Gespielte Spiele” matches played).
- Wins, draws and losses dynamically: W (wins, “S”), D (draws, “U”) and L (losses, “N”) are counted only from matches that were actually entered, never from compensation points; a match that was not entered (0:0) does not count as played. W + D + L = matches played always holds (without the draw column, W + L = matches played). The draw column exists only when a draw is possible: with a fixed total and an even target value (e.g. 6 games, 3:3 possible; 20 or 24 points, 10:10 or 12:12 possible) the table shows W / D / L. With a fixed total and an odd target value (e.g. 21 points, only 11:10 or 10:11, never equal) and with first to X (valid scores are X:0 to X:(X-1)) there are only W / L without a draw column. If the organizer nevertheless enters a tied result in first-to-X mode (e.g. 3:3 with first to 6), the draw column appears automatically so the numbers always add up. Example with 6 games in total: 3:3 gives all four players D = 1, W = 0, L = 0, played = 1; with 4:2 the winning team has W = 1 and the losing team L = 1.
- Mexicano, compensation for unequal match counts: If not all players in a table (in groups: in a group) have played the same number of matches, every player with fewer matches receives half the target value, rounded down, per missing match (Math.floor(target / 2)). With a fixed total the target value is the total points per match (21 gives 10, not 10.5), and with first to X it is the winning number (6 games gives 3). Formula: missing matches = highest match count in the table minus own matches; compensation = missing matches × rounded-down half; ranking value = real points + compensation. The ranking value determines placement and pairings. In case of a tie, the real point difference (without compensation) decides as before, then wins, then the name.
- Displaying the compensation: The compensation appears small and orange in brackets after the ranking value, e.g. “10 (+10)” for a player with 0 real points and 1 match fewer at 21 points, or “3 (+3)” at 6 games. Below the table there is a discreet legend (“(+N) Technischer Ausgleich für fehlende Spiele: ½ × 21 abgerundet = 10 pro fehlendem Spiel”, technical compensation for missing matches), but only while at least one player has compensation points. As soon as the player has played and entered the match, only the points actually earned count; once everyone has played the same number of matches, brackets and legend disappear completely. In Americano there is never any compensation; there the matches column only shows the matches actually played.
- Mexicano, match composition by match count (fairness rule): For every new round (open tournament and per group, including random rounds), the players with the fewest matches so far are scheduled first, for example someone who sat out the previous round. Only the remaining places are filled by players with one match more, and there the ranking still applies (1+4 vs 2+3). Target invariant: after every fully played round, the difference in match count between two players of the same group is ideally 0 and in any case at most 1, never 2 or more. Checked in the click prototype in headless Chrome across all rounds (minimum and maximum of matches played after every round, difference at most 1): 5 players on 1 court all have exactly 4 matches after 5 rounds, 6 players on 1 court all have exactly 2 matches after 3 rounds, 7 players on 2 courts all have 4 matches after 7 rounds, and 9 players on 2 courts all have 8 matches after 9 rounds.
- Groups by skill level: Exactly as on the flyer (3 Grupos de 8 Pessoas separadas por nível técnico), a tournament supports several parallel groups (e.g. Iniciante, Intermediário, Avançado), each with its own standings and its own courts.
- Paywall at americano-padel.com: For ad-free use and pro options the app requires a premium subscription (about USD 4.99/month) plus a separate club subscription for an own club website (americano-padel.com/deinclub) with live tournaments, winner archive, logo, sponsors and booking link. These are exactly the features we are building for Parahyba Padel, permanently free of charge.

## 3a. Mexicano Logic and Special Formats (Selection in Setup and on the Tournament Day)

For Mexicano, the organizer chooses one of six variants under “Mexicano-Logik” (Mexicano logic) in the setup: Classic, Partner Rotation, Swiss Mix, Rating Elo, Super 8 or Rei da Quadra (PT: Clássico, Rotação de duplas, Misto suíço, Rating Elo, Super 8, Rei da Quadra). The default is Classic. On the tournament day the logic can be switched at any time for the upcoming rounds, and the preview of the next round adopts the new logic immediately. An “i” next to the selection opens an info box with seven tabs (six variants and “Vergleich”, comparison), each with pairing logic, a short example, strengths marked in green, weaknesses marked in orange, and suitability for a large or small skill gap. The match-count fairness (difference of at most 1 match) applies to all variants except the fixed Super 8 schedule, where everyone plays equally often anyway.

- Classic: The active players are sorted by rank and assigned to courts in groups of four, rank 1 + 4 vs rank 2 + 3. Simple and easy to follow, but partners can repeat and bad luck at the start has a longer effect.
- Partner Rotation: The active players are distributed so that the penalty points are as small as possible: +1000 for each earlier match together as partners, +120 for each earlier match as opponents, plus small penalties for unequal team strength and for deviations from the rank block. Best partner variety, best with a small skill gap.
- Swiss Mix: Round 1 like Classic. Round 2 is a calibration round in which the upper half (winners or stronger players from round 1) is mixed with the lower half, so that bad luck at the start is balanced out early. From round 3 on, like Partner Rotation.
- Rating Elo: A hidden Elo rating (start 1000, K = 32, result weighted by points) is recalculated from all entered matches. The active players are sorted by rating and assigned with the same cost search, with a penalty for a large rating spread within a team. Very good with a large skill gap. The rating is visible only in the info box; the live standings stay unchanged.
- Super 8: Super 8 requires exactly 8 players. There are exactly 7 rounds following a fixed schedule (circle method), in which everyone plays exactly once with every other player as partner, so all 28 possible partner pairs occur exactly once. Results do not change the pairings. With fewer or more than 8 players (e.g. 9 or 12), Super 8 is not possible; Americano or a Mexicano variant must be chosen instead.
- Super 8, enforcement: As soon as Super 8 is selected, Min. players and Max. players are fixed at 8. An additional player cannot be added manually, via screenshot or via quick list; the message reads “Super 8 benötigt genau 8 Spieler (für andere Zahlen bitte Americano oder eine Mexicano-Variante wählen).” (PT: “Super 8 exige exatamente 8 jogadores (para outro número, escolha Americano ou uma variante Mexicano).”). If the tournament has fewer or more than 8 players, an orange warning “Aktuell X von genau 8 Spielern” (currently X of exactly 8 players) appears, and “Turnier vorbereiten (Runde 1)” (prepare tournament, round 1) stays clickable; tapping it with a player count other than exactly 8 shows the validation notice and scrolls to it instead of preparing the tournament. With groups, every playing group needs exactly 8 players; otherwise the notice names the affected group. Late players during a running Super 8 are blocked, with a short notice, because the 7-round schedule requires exactly 8 people.
- Rei da Quadra: Court ladder. Court 1 is the Rei court (with the badge “Rei”). After every round, the winners on a court move up one court (the winners on court 1 stay at the top), the losers move down one court (the losers on the lowest court stay at the bottom), and on a draw both teams stay. On each court the 4 players are reshuffled and earlier partners are separated. With only one open court: whoever wins stays on, and the losers rotate to the back. Blocked courts reduce the ladder to the open courts. Understandable without a formula, very sociable, and bad luck at the start corrects itself within 1 to 2 rounds.

| Criterion | Classic | Partner Rotation | Swiss Mix | Rating Elo | Super 8 | Rei da Quadra |
| --- | --- | --- | --- | --- | --- | --- |
| Partner variety | low | very high | high | high | maximum | medium |
| Protection against bad luck at the start | low | medium | high | high | high | high |
| Ease of understanding | very high | medium | medium | low | very high | very high |
| True skill level | medium | good | good | very good | low | good |
| Large skill gap | vulnerable | vulnerable | good | very good | medium | good |
| Small skill gap | solid | best | good | little benefit | very good | very good |
| When to use | simple | balanced | mixed | large differences | only exactly 8 players | sociable, promotion |

## 3b. Americano Variants (Selection in Setup and on the Tournament Day)

For Americano, too, the organizer chooses between three variants in the setup: Team Americano (default), Individual Americano and Mixed / 2-Pot Americano (PT: Team-Americano, Americano individual, Misto / 2 Potes). An “i” next to the selection (in the setup and on the tournament day) opens an info box with four tabs (three variants and “Vergleich”, comparison), each with pairing and scoring logic, a short example, strengths marked in green, weaknesses marked in orange, and an assessment of the skill gap. In Americano the schedule is fixed before round 1, and there is never a technical Mexicano compensation in brackets.

- Team Americano (default in Americano): Fixed pairs play together for the whole tournament (order of the player list: 1+2, 3+4 etc., visible in the setup with T1/T2 badges and a preview). The fixed schedule is calculated in advance with the circle method (Berger table), so that every team plays every other team once. The live standings show fixed pair rows (“Anna / Bruno”) with the column header “Team” (PT: “Dupla”) in the same compact column order (# | Team | Punkte/Games | +/- | S | (U) | N | Sp.). With an odd number of players, a clear warning shows which player is left without a partner.
- Team Americano, full round robin vs. balanced partial schedule: Via the optional field “Max. Runden” (max. rounds), or with very large fields or few courts, the app automatically detects whether all pairings fit into the available rounds. If they fit, the status shows “Vollrunde: X Runden” (full round robin: X rounds). If the round limit is not enough, the app automatically builds a balanced partial schedule (“Teilspielplan: Y von X Runden”, partial schedule: Y of X rounds): all teams get the same number of matches (difference at most 1), there are no return matches, and byes are distributed evenly.
- Individual Americano (partner swap / “everyone with everyone”): Individual scoring with a fixed, pre-calculated partner rotation. With exactly 8 players on 2 courts, the 7-round schedule is mathematically equivalent to the Super 8 principle (everyone exactly once with every other player as partner, 0 repetitions), but without the strict 8-player lock. With all other player counts, partners and byes rotate evenly. Strengths: maximum sociability, no bad luck at the start. Weaknesses: does not react to skill level; large fields need many rounds.
- Mixed / 2-Pot Americano: In the setup, players are divided into two pots (pot A and pot B, alternating by default, changeable by clicking A/B on a player), e.g. women / men or strong / beginners. In every round, every team consists of exactly 1 player from pot A + 1 player from pot B, with a fixed partner rotation. If the pots are unequal in size, the app clearly warns about longer byes in the larger pot; at least 2 players per pot are required. Very good with a large skill gap (strong players in A, beginners in B) and for classic mixed rounds.

| Criterion | Team Americano (default) | Individual Americano | Mixed / 2-Pot Americano |
| --- | --- | --- | --- |
| Partner format | fixed pair (1+2, 3+4) | rotates freely | 1× pot A + 1× pot B |
| Fixed schedule in advance | yes (Berger / partial schedule) | yes | yes |
| Protection against bad luck at the start | high | high | high |
| Ease of understanding | very high | very high | high |
| Large skill gap | medium (depending on the pair) | medium | very good |
| Small skill gap | very good | very good | good |
| When to use | fixed teams, club standard | everyone with everyone, sociable | mixed or 2 levels |

### Optional Americano Final Rounds (Group Phase -> Knockout / Placements)

In Americano setup, organizers can optionally enable **Final rounds** (off by default; the format dropdown stays disabled while off). When groups are active, final rounds are configured **independently per group**, with eligible bracket options validated against each group's own team count (legacy global settings remain supported as a fallback). When disabled, the classic Americano finishes after the group phase by standings. When enabled, six bracket formats are available:

1. **Only Final** (`final_only`): 1st vs 2nd (min. 2 teams/pairs).
2. **Play all placements** (`all_placements`): 1st vs 2nd (Final), 3rd vs 4th (3rd Place), 5th vs 6th, and so on (min. 2 teams/pairs).
3. **Semifinals + Final** (`semifinals_final`): #1 vs #4 and #2 vs #3 -> Final + 3rd Place (min. 4 teams/pairs).
4. **Quarterfinals + Semifinals + Final** (`quarterfinals_final`): #1 vs #8, #4 vs #5, #2 vs #7, #3 vs #6 -> Semifinals -> Final + 3rd Place (min. 8 teams/pairs).
5. **Round of 16 + QF + SF + Final** (`round_of_16_final`): standard 16-seed bracket -> Quarterfinals -> Semifinals -> Final + 3rd Place (min. 16 teams/pairs).
6. **Round of 32 + R16 + QF + SF + Final** (`round_of_32_final`): standard 32-seed bracket -> Round of 16 -> Quarterfinals -> Semifinals -> Final + 3rd Place (min. 32 teams/pairs).

- **Dynamic approximate match times (ETAs):** For Americano tournaments with a scheduled start time, the app estimates initial round duration from the scoring setup (Golden-Point games at ~3.25 min/game or points at ~0.65 min/point, plus a 2-minute changeover buffer) and displays approximate start times (`~HH:MM`) on upcoming player schedule rows and next-round previews. As rounds complete, lightweight per-group completion timestamps automatically adapt the pace estimate so upcoming times shift earlier when play runs fast or later when play runs slower.
- **Seeding:** In Team Americano, fixed teams are seeded directly by group-phase team standings. In Individual and Mixed Americano, ranked players form knockout pairs sequentially by group-phase rank (#1+#2 as Seed 1, #3+#4 as Seed 2, etc.).
- **Eligibility & fallback:** Setup disables and annotates bracket options that require more teams/pairs than currently entered, and both Setup and the engine fall back cleanly to the highest eligible bracket if the participant count drops below the selected mode.
- **Correcting final-round results:** A decided knockout match of a stage that has already been advanced past (or of the completed final stage) cannot be reset to 0:0. If an earlier knockout match is corrected while the following final round is still 0:0, that unplayed round is rebuilt automatically from the corrected winners, so no eliminated team stays in the bracket and no keep/recalculate choice is offered. If a later final round already has scores, changing the winner of an earlier knockout match is rejected, while a score-only correction that keeps the same winner is still allowed. The final stage itself can be corrected to another decisive result, and the final ranking follows it.
- **Knockout rules & rankings:** Knockout/placement matches require a decisive winner (tie scores are rejected with a localized validation message). Advancing from one stage automatically seeds the next stage until the Final is decided, and final-round outcomes determine the final tournament ranking and podium.

## 4. Integration with the Gripo App

Research on Gripo (gripo.com.br / athlete app gripo.app) shows: Gripo is a closed Brazilian club management platform for court bookings, bar tabs (comandas), finances and tournaments. It offers no public REST API or webhooks for external tournament apps (only payment terminal integrations for Stone, Vero and Cielo are documented). According to the Gripo FAQ, however, club data can be exported.

> **Pragmatic solution for Phase 2 (without API dependency):** Instead of fragile interfaces, organizer mode gets a quick list import: (1) copy and paste from Gripo or WhatsApp (one player name per line, automatic cleanup of numbers and spaces) and (2) CSV/Excel upload from the Gripo export, including assignment to the groups Iniciante, Intermediário and Avançado.

> **Player import via camera or screenshot (OCR with selection checklist):** In addition there is the button “Screenshot / Foto” (PT: “Print / foto”), both for the player list in the tournament form and when adding late players on the tournament day. The organizer photographs a registration list or picks a screenshot from Gripo or WhatsApp. Text recognition runs 100% free and offline-capable directly in the browser with Tesseract.js (Portuguese and German), without API costs and without uploading the image to a server (privacy). A heuristic in the browser pre-filters typical noise lines (times, phone numbers, “Confirmados”, court labels, emojis, numbering and players already present). Afterwards the app always shows a selection checklist: real names are pre-selected, noise lines and duplicates are deselected and marked. The organizer can tick or untick every entry, correct it directly and, if groups are active, assign it to a group. “Ausgewählte übernehmen” (PT: “Adicionar selecionados”) adds only the ticked, new players without duplicates. Important for phones: the image picker uses a file field with accept="image/*" WITHOUT the capture attribute. With capture, the phone opens only the camera directly and does not allow choosing a screenshot from the gallery; without capture, iOS and Android offer both “photo library / screenshots” and “take photo / camera”. After selection, the image is read via FileReader or URL.createObjectURL, shown as a small preview, with the editable checklist below it. The click prototype implements exactly this selection with preview; the name list there is an example, and a short note says that real recognition with Tesseract.js only runs in the browser in the finished app. There is also the one-click button “Demo-Screenshot laden” (PT: “Carregar print de exemplo”) for quick testing without choosing a file.

## 5. Free Architecture and Backend Comparison (as of 2026)

Two conditions are decisive for Parahyba Padel: no credit card (zero cost risk) and no automatic pausing, so that shared result links still load immediately weeks after the tournament.

| Service | Free limits (verified 2026) | Credit card required? | Pause risk | Assessment |
| --- | --- | --- | --- | --- |
| Cloudflare Pages + Workers + D1 | 5 GB DB (500 MB per DB), 5M reads/day, 100k writes/day, 100k requests/day, unlimited static traffic | No | Never (always online) | Ideal for the app, API and tournament data |
| Cloudinary Free (photos) | 25 credits/month (e.g. 10 GB storage + 15 GB traffic, or 25,000 transformations) | No | Never (CDN stays active) | Ideal for WebP tournament photos (150 to 250 KB) |
| Cloudflare R2 (photos) | 10 GB storage/month, USD 0 egress, 1M Class A and 10M Class B operations | Yes (card required) | Never | Only useful if a payment method is on file |
| Supabase Free | 500 MB Postgres, 1 GB storage, 5 GB egress/month | No | Paused after 7 days of inactivity | Risky for result links opened later |
| Firebase Spark plan | Firestore free (1 GB, 50k reads/day), Hosting 10 GB/month | For storage: yes (Blaze) | Never | Cloud Storage has not been part of the free plan since late 2024 |
| Turso / Neon / PocketBase | Turso/Neon: free DB without hosting; PocketBase: needs its own server/VPS | No (sometimes yes with a VPS) | Some cold starts / auto-suspend | No advantage over the all-in-one Cloudflare setup |

> **Clear recommendation: Cloudflare Pages + Workers + D1 + Cloudinary Free:** Frontend and API run together on Cloudflare Pages (with Pages Functions / Workers) on a free Cloudflare account. For Parahyba Padel this is the dedicated club account under parahybapadel.jp@gmail.com (see section 5b); the initial setup ran on Patrick's personal Cloudflare account and is being moved before live tournament data exists. All tournament data lives in Cloudflare D1 (SQLite): 5 million reads/day, 100,000 writes/day, 500 MB per database, never paused, no credit card, and very short loading times in Brazil via the Cloudflare locations in Fortaleza and São Paulo. Before upload, tournament photos are reduced directly in the browser to WebP (max. 1600 px on the longest edge, smart target of about 300 KB, typically about 250 to 350 KB depending on detail, since v0.13.3) and stored on Cloudinary Free (25 credits/month, no credit card). This means 10 GB of storage is enough for roughly 2,000 tournament photos.

> **One-time link instead of a mail server (0 CHF, no domain, no credit card):** Since the decision of 24 Dec 2026, the app no longer sends invitations itself. Instead of the previously planned email PIN sent automatically through a free mail provider, the app generates a personal one-time link. The Super-Admin or the main organizer shares it themselves via WhatsApp, their own email app or by copying, optionally as a one-time QR code on site. This needs no mail API, no own domain and no credit card. Details are in section 2a.

Concept data model (not the implemented schema; see `migrations/`):

```sql
-- Cloudflare D1 (SQLite) - core model for Parahyba Padel (concept model)
CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,          -- Public short link: /t/torneio-19-12
  created_by TEXT,                    -- organizer_id (or name) of the organizer who created the tournament; 'super_admin' for Patrick
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  format TEXT NOT NULL,               -- 'americano' | 'mexicano'
  score_unit TEXT NOT NULL DEFAULT 'games',   -- 'games' (default) | 'points'
  score_mode TEXT NOT NULL DEFAULT 'total',   -- 'total' (fixed total) | 'target' (first to X)
  target_value INTEGER NOT NULL DEFAULT 6,    -- freely chosen, 1 to 99
  start_time TEXT,
  end_time TEXT,                              -- optional
  min_players INTEGER,                        -- optional, at least 4 for doubles
  max_players INTEGER,                        -- optional, upper limit on the number of players
  status TEXT NOT NULL DEFAULT 'draft',
  version INTEGER NOT NULL DEFAULT 1, -- For live sync via WebSocket & ETag polling fallback
  revision INTEGER NOT NULL DEFAULT 0, -- Running organizer revision (organizer wins on sync)
  created_at TEXT NOT NULL,
  is_test INTEGER NOT NULL DEFAULT 0   -- 1 = Super-Admin test tournament, invisible to the club and spectators
);

CREATE INDEX idx_tournaments_is_test ON tournaments (is_test);

-- Server-side filtering in the Cloudflare backend:
-- Organizer and spectators (lists, public link, TV, photos, sync):
--   SELECT * FROM tournaments WHERE is_test = 0 AND slug = ?;
-- Super-Admin (full overview, all tournaments):
--   SELECT * FROM tournaments ORDER BY event_date DESC;
-- Deleting a test tournament (Super-Admin only), then remove its test photos from Cloudinary:
--   DELETE FROM tournaments WHERE id = ? AND is_test = 1;

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  name TEXT NOT NULL,                 -- e.g. Iniciante, Intermediário, Avançado
  court_count INTEGER NOT NULL DEFAULT 2
);

CREATE TABLE courts (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  position INTEGER NOT NULL,          -- Order
  name TEXT NOT NULL,                 -- Name, number or both, e.g. 'Quadra 2 (Central)'
  livestream_url TEXT                 -- optional, only https:// allowed (e.g. YouTube Live, Instagram, club camera)
);

-- players.group_id is NULL when the tournament is played openly without groups.
-- Late-registered players get joined_from_round and play from the next round on.

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

-- One row per round and group. pairing_mode records how the pairings were created.
CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  group_id TEXT,                             -- NULL for an open tournament without groups
  round_number INTEGER NOT NULL,
  pairing_mode TEXT NOT NULL,                -- 'americano' | 'mexicano_ranked' | 'mexicano_random'
  created_at TEXT NOT NULL
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  round_number INTEGER NOT NULL,
  court_number INTEGER NOT NULL,
  team_a_p1 TEXT NOT NULL,
  team_a_p2 TEXT NOT NULL,
  team_b_p1 TEXT NOT NULL,
  team_b_p2 TEXT NOT NULL,
  score_a INTEGER,
  score_b INTEGER,
  status TEXT NOT NULL DEFAULT 'scheduled', -- 'scheduled' | 'live' | 'done'
  revision INTEGER NOT NULL DEFAULT 0,      -- Revision per match (several organizers entering scores at once)
  updated_at TEXT,                          -- Time of the last change
  updated_by TEXT                           -- organizer_id (or name) of the organizer who entered it last
);

-- Organizers per tournament (as of 24 Dec 2026): main organizer (owner) and co-organizers (co_organizer).
-- Access via a personal one-time link instead of the previously planned email PIN. No mandatory email.
CREATE TABLE tournament_organizers (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  display_name TEXT NOT NULL,                -- Name under which the access is listed
  email TEXT,                                -- optional, only a note/contact, not a login
  role TEXT NOT NULL DEFAULT 'co_organizer', -- 'owner' | 'co_organizer'
  session_version INTEGER NOT NULL DEFAULT 1, -- Incrementing it invalidates all active sessions of this person immediately
  created_at TEXT NOT NULL,
  activated_at TEXT,                         -- First successful activation of a one-time link
  revoked_at TEXT                            -- set = access revoked
);

CREATE INDEX idx_tournament_organizers_tournament ON tournament_organizers (tournament_id);

-- Personal one-time links and one-time QR codes. D1 stores only the salted SHA-256 hash, never the plain token.
CREATE TABLE tournament_invites (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  organizer_id TEXT NOT NULL REFERENCES tournament_organizers (id),
  token_hash TEXT NOT NULL UNIQUE,           -- SHA-256 of salt + token
  token_salt TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'link',      -- 'link' (WhatsApp/email, 24 h) | 'qr' (on site, 15 min)
  expires_at TEXT NOT NULL,
  used_at TEXT,                              -- set = redeemed once, permanently invalid afterwards
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

-- Atomic redemption only when tapping "Activate access" (POST, token in the body, never in the GET):
-- UPDATE tournament_invites
--    SET used_at = ?
--  WHERE token_hash = ?
--    AND used_at IS NULL
--    AND revoked_at IS NULL
--    AND expires_at > ?
--    AND organizer_id IN (SELECT id FROM tournament_organizers WHERE revoked_at IS NULL)
--    AND tournament_id IN (SELECT id FROM tournaments WHERE is_test = 0);
-- The activation is accepted only if exactly 1 row changed (changes = 1).
-- Organizer sessions are valid only for club tournaments (is_test = 0).

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  cloudinary_url TEXT NOT NULL,
  caption TEXT,
  captured_at TEXT,                          -- Capture date from EXIF DateTimeOriginal, read before compression
  gps_lat REAL,                              -- GPS latitude from EXIF, 5 decimal places
  gps_lng REAL,                              -- GPS longitude from EXIF, 5 decimal places
  camera_model TEXT,                         -- optional: camera/phone from EXIF Make/Model
  show_gps_public INTEGER NOT NULL DEFAULT 0, -- 0 = GPS hidden from spectators (default)
  created_at TEXT NOT NULL
);
-- Implemented schema: migrations/0007_photos.sql uses cloudinary_id + url and taken_at instead of cloudinary_url and captured_at.
```

## 5a. Service & Data Architecture (What Belongs Where?)

Every service has a clear job and its own account. The device holds the UI and the local state. GitHub holds only the source code and stays on Patrick's personal account. The dedicated club Cloudflare account under parahybapadel.jp@gmail.com holds the app, API, database, live sync and all secrets under one roof. Cloudinary holds only the image files and is a separate service, also under the club account parahybapadel.jp@gmail.com.

| Service / layer | Account and ownership | Which data lives there | What explicitly does not live there | Cost |
| --- | --- | --- | --- | --- |
| Browser / PWA | User device (iPhone, Android, desktop, TV) | UI, service worker cache, tournament state and sync queue in IndexedDB, local session in localStorage, EXIF extraction and WebP compression | No secrets, no permanent server data, no raw EXIF in the uploaded image | Free, runs on the device |
| GitHub | Patrick's GitHub account patrickstubner, repo Parahyba-Padel | Source code, D1 migrations 0001 to 0007, automated tests and security checks (gitleaks, pnpm audit) | No live tournament data, no secrets, no photos | Free |
| Cloudflare Pages + Functions | Dedicated club Cloudflare account for parahybapadel.jp@gmail.com, Free Tier, together with D1 and live sync (initial setup on Patrick's personal account, move in progress) | Delivered app, API /api/*, login and cookies, one-time links and QR codes, password resets, signed upload parameters, CSP, rate limits and all secrets | No image files, no permanent tournament data (stored in D1) | Free Tier |
| Cloudflare D1 (SQLite) | Same club Cloudflare account, Free Tier | Tournaments, players and pairings, rounds, results, standings, admin and organizer accounts, one-time tokens, test flags and photo metadata (capture time, camera, GPS with show_gps_public = 0, Cloudinary reference) | No image files | Free Tier |
| Worker + Durable Object | Same club Cloudflare account, Free Tier (parahyba-padel-live-sync, TournamentRoom) | Open WebSocket connections for live updates for spectators and TV mode | No permanent data store beyond the room's cached snapshot | Free Tier |
| Cloudinary Free | Club Cloudinary account for parahybapadel.jp@gmail.com | Only the compressed WebP tournament photos, without raw EXIF | No tournament data, no accounts, no app secrets, no EXIF metadata as management data | Free Tier |

**Service diagram (text form of the concept page graphic)**

- **User devices (iPhone, Android, desktop, TV) — Browser / PWA:** UI for spectators, organizers and admins, also as an installed app. Offline cache: service worker for the app, design and logos; tournament state and sync queue in IndexedDB; local session in localStorage. EXIF extraction and WebP compression directly in the browser. Re-drawing removes the raw EXIF before upload.
  - ↕ Loads the app and calls the API under `/api/*`: login, one-time links, tournament data, results.
  - ↑ Opens the WebSocket connection for live sync and receives results immediately.
  - ↓ Fetches short-lived upload parameters and then uploads the compressed WebP directly to Cloudinary.
- **Club Cloudflare account (parahybapadel.jp@gmail.com) · Free Tier · three services under one roof**
  - **Cloudflare Pages + Functions** (`parahyba-padel.pages.dev`): serves the app and runs the backend API (`/api/*`); login and cookies, one-time links and QR codes, password resets; signed Cloudinary upload parameters, CSP and rate limits; stores all secrets (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SIGNING_KEY`, `TOKEN_HASH_KEY`, `LIVE_SYNC_INTERNAL_SECRET`, `CLOUDINARY_*`).
  - **Cloudflare D1 (SQLite)**, database `parahyba-padel`: tournaments, players and pairings, rounds, results, standings; admin and organizer accounts, one-time tokens, private test flags; photo metadata (capture time, camera, GPS with `show_gps_public = 0` by default, Cloudinary reference). No image files.
  - **Worker + Durable Object** (`parahyba-padel-live-sync` · `TournamentRoom`): real-time WebSockets (Hibernation API) for spectators and TV mode; internal calls from Pages Functions are authenticated with HMAC/Bearer using `LIVE_SYNC_INTERNAL_SECRET`; no permanent data store beyond the room's cached snapshot.
  - ↕ Pages Functions read and write the structured data in D1.
  - ↓ When a tournament is deleted, Pages Functions call the live-sync Worker (`/internal/t/<slug>/disconnect`) to close its sockets. After a successful tournament creation, Pages Functions also push the current state to the publish endpoint (`/internal/t/<slug>/publish`) as a best-effort call.
  - ↓ When a photo is deleted, the API removes the image in Cloudinary and the entry in D1 together.
- ↓ The WebP goes from the browser directly to Cloudinary, not through D1. The gallery loads the image from `res.cloudinary.com`.
- **Cloudinary Free · club account parahybapadel.jp@gmail.com:** stores only the compressed WebP tournament photos, without raw EXIF; the browser uploads directly with short-lived signed parameters from Cloudflare Functions; no tournament data, no accounts, no app secrets.
- **GitHub · patrickstubner/Parahyba-Padel · separate from the live data:** source code, D1 migrations 0001 to 0007, automated tests and security checks (gitleaks, `pnpm audit`); no live tournament data, no secrets.
  - ⇣ A deploy delivers only the source code to Cloudflare Pages. Live data and secrets are not moved along with it.

**Data flows**

*Tournament and live results*

1. **Browser:** The organizer enters a result. The calculation stays in the browser (`src/engine/`).
2. **Cloudflare Pages Functions:** Checks the signed session and accepts the finished state.
3. **D1:** Stores the tournament, rounds, results and standings. No image files.
4. **Durable Object live sync:** The Worker exposes `POST /internal/t/<slug>/publish`, protected by HMAC/Bearer with `LIVE_SYNC_INTERNAL_SECRET`. After a successful `POST /api/tournaments`, Pages Functions push the current state to that publish endpoint (best-effort, via `waitUntil` when available); Pages Functions also call `/internal/t/<slug>/disconnect` when a tournament is deleted.
5. **Spectators and TV:** Spectators and TV mode connect to `/ws/t/<slug>`; the `TournamentRoom` pushes updates over WebSocket. If WebSockets are unavailable, clients poll `GET /api/t/<slug>` with ETags.

*Tournament photos*

1. **Browser:** `src/photos/exif.ts` reads EXIF, then `src/photos/compress.ts` compresses the photo to WebP (max. 1600 px, smart target of about 300 KB with a soft bound of 350 KB, high-quality canvas smoothing; sources up to 300 KB are encoded gently at 0.92 and step down through 0.88, 0.84 and 0.80 only above 350 KB; larger sources use 1600 px at 0.82, 0.76, 0.70 and 0.64, then 1280 px at 0.76, 0.70 and 0.64; hard limit 5 MB). Re-drawing drops the raw EXIF.
2. **Pages Functions:** `POST /api/t/:slug/photos/sign` issues short-lived upload parameters. The API secret stays on Cloudflare.
3. **Cloudinary:** The browser uploads the WebP directly to `api.cloudinary.com`. Only the compressed image files are stored there.
4. **D1:** `POST /api/t/:slug/photos` stores the URL, Cloudinary ID and EXIF metadata in the `photos` table. GPS is hidden by default (`show_gps_public = 0`).

*Login and access*

1. **Browser:** Sends email and password, or opens the personal one-time link.
2. **Pages Functions:** Checks the password (`POST /api/auth/login`) or the one-time link (`POST /api/auth/invite/redeem`) against the accounts and tokens in D1.
3. **Cookie:** Sets a signed HttpOnly cookie valid for 24 hours.

## 5b. Account Ownership & Separation

Only for Parahyba Padel, the Google/Gmail, Cloudflare and Cloudinary accounts are separated from Patrick's personal accounts and run under the dedicated club account **parahybapadel.jp@gmail.com**. This keeps the project cleanly separate and ready to hand over to the club later as one complete package. Only GitHub stays on Patrick's personal account. All other projects remain unchanged.

| Service | Account | Owner | What lives there |
| --- | --- | --- | --- |
| Google / Gmail | parahybapadel.jp@gmail.com | Dedicated Parahyba Padel club account | Root email for the club services. Patrick's personal email is only the initial recovery email. |
| Cloudflare (Free Tier) | Dedicated Cloudflare account for parahybapadel.jp@gmail.com | Dedicated Parahyba Padel club account | Cloudflare Pages (parahyba-padel.pages.dev), Pages Functions (/api/*), D1 SQLite database (parahyba-padel) and the companion live-sync Worker (parahyba-padel-live-sync) with the SQLite-backed Durable Object TournamentRoom. The initial setup ran on Patrick's personal Cloudflare account and is being moved to this dedicated account now, before live tournament data exists. |
| Cloudinary (Free Tier) | Cloudinary account for parahybapadel.jp@gmail.com | Dedicated Parahyba Padel club account | Compressed WebP tournament photo storage and CDN (res.cloudinary.com), with signed uploads via api.cloudinary.com. |
| GitHub | patrickstubner/Parahyba-Padel (public repo) | Patrick's personal GitHub account | Source code, issues, pull requests, GitHub Actions CI and engineering docs (AGENTS.md, ARCHITECTURE.md, STATUS.md). Stays under Patrick's GitHub account for the development workflow; it can be transferred or forked later if the project is handed over. |

- Club account parahybapadel.jp@gmail.com: Google/Gmail (created, with Patrick's personal email as recovery email), the dedicated Cloudflare Free Tier account (Pages, Pages Functions, D1 and the parahyba-padel-live-sync Durable Object Worker) and the Cloudinary Free Tier account.
- Cloudflare migration: the initial setup ran on Patrick's personal Cloudflare account. It is being moved to the dedicated parahybapadel.jp@gmail.com account now, before any live tournament data exists.
- Patrick's personal GitHub account: the public repository patrickstubner/Parahyba-Padel with source code, pull requests, CI and docs. It stays there for the development workflow and can be transferred or forked later at handover.
- Handover: the club can later receive Gmail, Cloudflare and Cloudinary together under parahybapadel.jp@gmail.com, while the code can be transferred or forked from GitHub.

## 5c. Deployment & Code Connections (Graphical View)

The graphical view follows the code from Patrick's GitHub repository through CI and the deploy into the club's runtime, and then shows how user devices reach the deployed services. The colored edge of each box shows which account or device it belongs to.

```mermaid
flowchart TB
  subgraph GH["Source code · GitHub account patrickstubner · public repo patrickstubner/Parahyba-Padel"]
    SRC["src/ · browser app<br/>App.tsx, ui/, engine/ (Americano &amp; Mexicano)<br/>lib/ API clients, state/ IndexedDB &amp; sync queue<br/>photos/ EXIF + WebP compression, i18n.ts (DE, PT-BR)"]
    FN["functions/ · Pages Functions<br/>api/* REST endpoints, ws/t/[slug].ts WebSocket proxy<br/>lib/ auth, D1 helpers, photos, live-sync auth<br/>_middleware.ts"]
    WK["workers/live-sync/<br/>src/index.ts, tournamentRoom.ts (TournamentRoom)<br/>wrangler.toml: Durable Object binding TOURNAMENT_ROOM"]
    MIG["migrations/ · public/<br/>0001_init.sql … 0007_photos.sql<br/>sw.js, manifest.webmanifest, icons/, _headers, _redirects"]
  end

  GH -->|"Push / pull request"| CI["Build &amp; CI · GitHub Actions (patrickstubner)<br/>.github/workflows/ci.yml<br/>pnpm install, lint + typecheck, Rstest, rsbuild build, pnpm audit, gitleaks<br/>Only source code moves on; no live data, no secrets"]

  CI -->|"After merge to main"| DEPLOY["Deploy to Cloudflare Pages<br/>Pages project parahyba-padel builds:<br/>pnpm install --frozen-lockfile --ignore-scripts &amp;&amp; pnpm run build → dist<br/>Companion Worker workers/live-sync/ is deployed separately"]

  subgraph CLUB["Runtime · dedicated club account parahybapadel.jp@gmail.com · Free Tier"]
    PAGES["Cloudflare Pages (static SPA / PWA)<br/>parahyba-padel.pages.dev<br/>Serves dist/: app shell, /static/* assets, public/ files<br/>public/_redirects: SPA fallback to /index.html"]
    API["Cloudflare Pages Functions<br/>/api/* REST API and /ws/t/&lt;slug&gt; WebSocket proxy<br/>Bindings: D1 DB, service binding LIVE_SYNC<br/>Secrets incl. CLOUDINARY_API_SECRET, LIVE_SYNC_INTERNAL_SECRET"]
    D1[("Cloudflare D1 (SQLite)<br/>Database parahyba-padel, binding DB<br/>Tournaments, players, rounds, matches, organizers, accounts<br/>Photo metadata (photos table), no image files")]
    LIVE["Live-sync Worker + Durable Object<br/>parahyba-padel-live-sync<br/>SQLite-backed TournamentRoom, WebSocket Hibernation<br/>Binding TOURNAMENT_ROOM, D1 binding DB"]
    CLD["Cloudinary Free<br/>Compressed WebP photos only<br/>Upload: api.cloudinary.com<br/>Delivery/CDN: res.cloudinary.com"]
  end

  DEPLOY -->|"Deployed runtime → club account"| PAGES
  DEPLOY -.->|"Separate Worker deploy"| LIVE

  subgraph DEV["User devices · iPhone, Android, desktop, club TV"]
    BROWSER["Browser / installed PWA<br/>Organizer, spectator and admin UI<br/>public/sw.js caches the app shell; /api/* and /ws/* always go to the network<br/>Tournament state and sync queue in IndexedDB"]
    SPECT["Spectators &amp; Club TV<br/>/t/&lt;slug&gt; read-only view<br/>/tv/&lt;slug&gt; 16:9 TV mode<br/>WebSocket /ws/t/&lt;slug&gt;, ETag polling fallback on GET /api/t/&lt;slug&gt;"]
  end

  PAGES -->|"HTTPS: app shell"| BROWSER
  BROWSER -->|"HTTPS /api/*"| API
  SPECT -->|"WSS /ws/t/&lt;slug&gt;"| API
  API -->|"D1 binding DB"| D1
  API -->|"Service binding LIVE_SYNC"| LIVE
  LIVE -->|"Reads tournament"| D1
  BROWSER -->|"Direct WebP upload (signed)"| CLD
  BROWSER -->|"Gallery images"| CLD

  classDef github fill:#051338,color:#ffffff,stroke:#051338;
  classDef club fill:#F78812,color:#051338,stroke:#F78812;
  classDef devices fill:#D8F028,color:#051338,stroke:#8a9a10;
  class SRC,FN,WK,MIG,CI github;
  class DEPLOY,PAGES,API,D1,LIVE,CLD club;
  class BROWSER,SPECT devices;
```

Legend: dark navy = Patrick's GitHub account (`patrickstubner`); orange = dedicated club account `parahybapadel.jp@gmail.com` (Cloudflare / Cloudinary); yellow-green = user devices / PWA.

The initial setup ran on Patrick's personal Cloudflare account and is being moved to the dedicated `parahybapadel.jp@gmail.com` account before live tournament data exists.

**Runtime connections between code parts (verified in the repository)**

- **App load:** browser → Cloudflare Pages (static `dist/`) → `public/sw.js` registers via `src/lib/registerServiceWorker.ts` and precaches the shell.
- **API:** `src/lib/*Api.ts` and `src/lib/etagRefresh.ts` → `/api/*` Pages Functions (`functions/api/**`) → `functions/lib/*` → D1 binding `DB`.
- **Live sync:** `src/lib/liveSync.ts` opens `/ws/t/<slug>` → `functions/ws/t/[slug].ts` checks the slug in D1 → service binding `LIVE_SYNC` → `workers/live-sync/` → `TournamentRoom` → WebSocket pushes to spectators and TV. If WebSockets fail, the client falls back to ETag polling of `GET /api/t/<slug>`.
- **Tournament deletion:** `functions/lib/tournaments.ts` → `LIVE_SYNC` → `POST /internal/t/<slug>/disconnect` (HMAC/Bearer with `LIVE_SYNC_INTERNAL_SECRET`) closes the room's sockets.
- **Photos:** `src/photos/exif.ts` reads EXIF, `src/photos/compress.ts` re-encodes to WebP → `src/lib/photoApi.ts` calls `POST /api/t/:slug/photos/sign` → browser uploads the WebP directly to `api.cloudinary.com` → `POST /api/t/:slug/photos` stores metadata in the D1 `photos` table → gallery loads images from `res.cloudinary.com`. Deleting a photo removes the Cloudinary asset and the D1 row.
- **OCR import:** `src/lib/ocr/*` runs Tesseract.js in the browser with self-hosted files under `/tesseract/`, cached by `public/sw.js`.

## 5d. Deployment & Code Connections (Static View)

The static view lists every code part of patrickstubner/Parahyba-Padel (branch main, checked 26 Dec 2026), where it runs, what it is connected to, and which account owns it.

| Code part | Repository path | Runs on | Connected to | Account |
| --- | --- | --- | --- | --- |
| Browser app (SPA / PWA) | src/App.tsx, src/index.tsx, src/ui/, src/App.css, src/i18n.ts | Built by rsbuild into dist/, served by Cloudflare Pages | src/engine/, src/state/, src/lib/, src/photos/; /api/* and /ws/t/<slug> | Club Cloudflare account |
| Tournament engine | src/engine/ (americano.ts, mexicano.ts, standings.ts, scoring.ts, courts.ts, groups.ts, …) | User device (runs in the browser) | Used by src/ui/ and src/App.tsx; no server calls | User device |
| Local state & offline queue | src/state/ (idb.ts, storage.ts, syncQueue.ts, templates.ts, useOfflineSync.ts, …) | User device (IndexedDB, localStorage) | syncQueue.ts keeps local session snapshots (view and locale) in the IndexedDB queue and clears them once the device is online; nothing is posted to a server, because the session is already saved locally | User device |
| API clients | src/lib/tournamentApi.ts, organizerApi.ts, adminApi.ts, usersApi.ts, photoApi.ts, systemStatus.ts, etagRefresh.ts | User device (browser) | /api/tournaments, /api/organizers/*, /api/auth/*, /api/admin/session, /api/users/*, /api/t/<slug>, /api/t/<slug>/photos/*, /api/status, /api/health | Club Cloudflare account (API runtime) |
| Live-sync client | src/lib/liveSync.ts, src/ui/LiveSyncIndicator.tsx | User device (browser) | WebSocket /ws/t/<slug>; fallback ETag polling GET /api/t/<slug> every 15 s | Club Cloudflare account |
| Photo preparation | src/photos/exif.ts, src/photos/compress.ts | User device (browser) | src/lib/photoApi.ts → POST /api/t/:slug/photos/sign → direct upload to api.cloudinary.com | User device; upload target is the club Cloudinary account |
| OCR player import | src/lib/ocr/ (file.ts, parse.ts, recognize.ts) | User device (browser, Tesseract.js) | Self-hosted /tesseract/* files copied by rsbuild.config.ts; cached by public/sw.js | User device |
| Service worker & PWA files | public/sw.js, public/manifest.webmanifest, public/icons/, public/_headers, public/_redirects | User device (service worker) and Cloudflare Pages (static files) | Caches same-origin GET; never caches /api/* or /ws/*; lazy cache for /tesseract/* | Club Cloudflare account (served from) |
| Pages Functions API | functions/api/** (auth, organizers, tournaments, admin, users, t/[slug], t/[slug]/photos, health, status), functions/_middleware.ts | Cloudflare Pages Functions | functions/lib/*; D1 binding DB; service binding LIVE_SYNC | Club Cloudflare account |
| Server libraries | functions/lib/ (adminAuth.ts, organizers.ts, tournaments.ts, users.ts, photoApi.ts, photos.ts, publicTournament.ts, liveSyncAuth.ts, privateTest.ts, …), functions/types.ts | Cloudflare Pages Functions | D1 DB; Cloudinary API (signed destroy); LIVE_SYNC for WebSocket proxy and disconnect | Club Cloudflare account |
| WebSocket proxy | functions/ws/t/[slug].ts | Cloudflare Pages Functions | Checks the tournament in D1, then forwards the upgrade through service binding LIVE_SYNC to the live-sync Worker | Club Cloudflare account |
| Live-sync Worker | workers/live-sync/src/ (index.ts, tournamentRoom.ts, auth.ts, protocol.ts, slug.ts, tournamentLookup.ts), workers/live-sync/wrangler.toml | Companion Worker parahyba-padel-live-sync | Durable Object binding TOURNAMENT_ROOM (TournamentRoom); D1 binding DB; internal routes /internal/t/<slug>/publish and /internal/t/<slug>/disconnect | Club Cloudflare account |
| Database schema | migrations/0001_init.sql … 0007_photos.sql, migrations/README.md | Cloudflare D1 database parahyba-padel | Applied to D1; read and written by Pages Functions and read by the live-sync Worker | Club Cloudflare account |
| Cloudflare config | wrangler.jsonc (Pages, D1 binding DB), workers/live-sync/wrangler.toml | Used at deploy time | Declares pages_build_output_dir ./dist and the DB binding; the LIVE_SYNC service binding is added on the Pages project | Club Cloudflare account |
| CI & dependency updates | .github/workflows/ci.yml, .github/dependabot.yml | GitHub Actions | Lint, typecheck, Rstest, build, pnpm audit, gitleaks | Patrick's GitHub account |
| Tests | tests/ (unit, helpers), src/*.test.tsx, src/ui/*.test.tsx, src/photos/exif.test.ts | GitHub Actions and local development | Run with pnpm test (Rstest) | Patrick's GitHub account |
| Engineering docs & prototype | AGENTS.md, ARCHITECTURE.md, STATUS.md, README.md, CHANGELOG.md, SECURITY.md, docs/, prototype/ | GitHub repository | Handover and reference material; prototype/ holds the archived click prototype v0.9.12 | Patrick's GitHub account |

Connections between the code parts at runtime, with the real routes and bindings:

| Connection | Source | Target | Route / binding | Account |
| --- | --- | --- | --- | --- |
| Browser → static app | src/index.tsx, src/App.tsx, src/ui/ | Cloudflare Pages serves dist/ (built by rsbuild); public/sw.js caches the app shell | HTTPS GET /, /t/<slug>, /tv/<slug> | Club Cloudflare account |
| Browser → API | src/lib/tournamentApi.ts, organizerApi.ts, adminApi.ts, usersApi.ts, systemStatus.ts, etagRefresh.ts | functions/api/** → functions/lib/* → D1 | REST under /api/* (e.g. /api/tournaments, /api/t/<slug>, /api/auth/*, /api/status) | Club Cloudflare account |
| Tournament logic | src/engine/ (americano.ts, mexicano.ts, standings.ts, scoring.ts, …) | Runs only in the browser; the server stores the finished state | No direct server calls | User device |
| Offline queue | src/state/syncQueue.ts, useOfflineSync.ts, idb.ts | Queues local session snapshots in IndexedDB and clears them once online | The session is already persisted locally, so queued items are not uploaded; this also clears items older versions left stuck after posting to the nonexistent /api/sync route | User device |
| Live updates | src/lib/liveSync.ts, src/ui/LiveSyncIndicator.tsx | functions/ws/t/[slug].ts → service binding LIVE_SYNC → workers/live-sync/src/tournamentRoom.ts (TournamentRoom) | WebSocket /ws/t/<slug>; fallback ETag polling of GET /api/t/<slug> | Club Cloudflare account |
| Live-sync publish | workers/live-sync/src/index.ts | POST /internal/t/<slug>/publish broadcasts { type: 'update', … } to the room's sockets | Called best-effort by Pages Functions after a successful POST /api/tournaments | Club Cloudflare account |
| Tournament deletion | functions/lib/tournaments.ts | LIVE_SYNC → POST /internal/t/<slug>/disconnect closes the room's sockets | Internal HMAC/Bearer with LIVE_SYNC_INTERNAL_SECRET | Club Cloudflare account |
| Photo upload | src/photos/exif.ts, src/photos/compress.ts, src/lib/photoApi.ts | POST /api/t/:slug/photos/sign → direct upload to api.cloudinary.com → POST /api/t/:slug/photos → D1 photos | Signed upload parameters; the Cloudinary secret stays on Cloudflare | Club Cloudflare + Cloudinary accounts |
| Photo display & deletion | src/ui/ gallery components, functions/lib/photos.ts | Gallery loads from res.cloudinary.com; deletion removes the Cloudinary asset and the D1 row | HTTPS GET res.cloudinary.com; signed destroy call | Club Cloudinary account |
| OCR import | src/lib/ocr/ | Tesseract.js in the browser with self-hosted /tesseract/ files | Same-origin GET, cached by public/sw.js | User device |
| Schema | migrations/0001_init.sql … 0007_photos.sql | Applied to the D1 database parahyba-padel (binding DB) | wrangler d1 migrations | Club Cloudflare account |
| Build & CI | .github/workflows/ci.yml, .github/dependabot.yml | GitHub Actions: pnpm install, lint, typecheck, Rstest, build, pnpm audit, gitleaks | Push / pull request | Patrick's GitHub account |
| Deploy | wrangler.jsonc, workers/live-sync/wrangler.toml | Cloudflare Pages project parahyba-padel builds main into dist/; the live-sync Worker is deployed separately | Git integration / wrangler | Club Cloudflare account (after the move) |

> **Notes on the sync paths:** The offline queue in src/state/syncQueue.ts only holds local session snapshots (view and locale). Because the session is already saved in IndexedDB and localStorage, the queue is cleared once the device is online and nothing is posted to /api/sync, which has no route. Pages Functions call POST /internal/t/:slug/publish best-effort after a successful tournament creation, and POST /internal/t/:slug/disconnect when a tournament is deleted. Tournament results are still kept on the organizer device, so spectators keep using the GET /api/t/:slug ETag polling fallback for result changes.

## 6. Offline-First and Calculation in the Browser

Principle: all tournament calculations run in the frontend, i.e. directly in the organizer's browser. The backend in Cloudflare D1 only stores the finished state for the public link and the club TV view. This way the whole tournament still works completely even if the internet or the backend fails.

- **Browser** — **Pure frontend logic**: The Americano rotation, Mexicano pairings (1+4 vs 2+3) including optional random rounds, standings and tie-breakers (points including Mexicano compensation, point difference, wins), the match-count priority when forming rounds, and blocking courts are deterministic TypeScript functions in the browser. The server recalculates nothing; it only checks the signed organizer session and stores.
- **PWA** — **The app starts even without a network**: A service worker stores the app, design and logos in the browser cache. The tournament state and a sync queue live locally in IndexedDB and survive reloads, screen locks and app restarts on phones and computers.
- **Installation** — **PWA on the home screen (as with Edovita and Travel Talk)**: Parahyba Padel is an installable progressive web app. A web app manifest with display: standalone makes the installed app start full screen without the browser bar, on iOS and Android. The Parahyba Padel app icon is available in 192 px and 512 px, plus an Apple touch icon for the iPhone and iPad home screen. In the hamburger menu (☰) all roles have the item “App installieren” with the subtitle “Auf den Homescreen” (PT: “Instalar app”, “Adicionar à tela inicial”); for spectators it is directly in the menu. On Android and desktop it opens the browser's install dialog via beforeinstallprompt; on iOS/Safari it shows short instructions: tap the share icon, then “Add to Home Screen”. Once the app is installed, the menu entry is hidden (see “Every menu item is its own page”). After installation the app also works offline thanks to the service worker.
- **Online** — **Immediately live for everyone**: Normally every change is first saved locally and sent to Cloudflare D1 right away. The public link and TV view see results and rounds for Americano and Mexicano directly in the live state. _(Synced live)_
- **Offline** — **Play the whole tournament locally**: Without a connection, the organizer creates rounds, enters results, calculates the standings and generates the next Americano or Mexicano rounds completely locally. Nothing has to go online; every change goes into the sync queue. _(Saved locally)_
- **Sync** — **Automatic re-sync without conflicts**: As soon as the connection is back (on the “online” event and on the next save), the queue is sent to D1 automatically. In addition there is the button “Jetzt synchronisieren” (sync now) and a JSON emergency export of the whole tournament. A running revision number decides per organizer. Because several organizers can enter results at the same time, every match is stored individually (one matches row per match with its own revision and timestamp): organizer A on Quadra 1 and organizer B on Quadra 2 can enter results at the same time without overwriting each other. Only if two organizers change the same match does the newer change to that match win, and the other person sees a short notice.
- **Spectators** — **Behavior of the public link and TV**: While the organizer is offline, the public link and TV view show the last synchronized state with the note “Stand von” (as of) and the time. As soon as the sync is done, all connected spectators and the club TV receive the new state immediately via WebSocket push (or via the polling fallback).

> **Demo in the click prototype:** In organizer mode of the prototype there is a switch between “Online · Live synchronisiert” (online, synced live) and “Offline testen” (test offline). In offline mode a counter counts up the pending changes while points and new rounds continue to be calculated locally. Switching back to online or “Jetzt synchronisieren” (sync now) resets the counter to 0.

## 6a. System Status and Free Limits

To make it visible early when a free limit is approaching, the app gets a menu item “Systemstatus / Limits” (PT: “Estado do sistema / Limites”). It is visible only to organizers and the Super-Admin, never to spectators. In the click prototype it shows clearly marked sample data (demo) with a switch between “Normal” and “Warnung (Demo)” (warning, demo).

Every metric in the “Systemstatus / Limits” view explicitly shows three fields: current usage, limit (free-tier limit) and reset (when the counter becomes available again). The table shows the sample data (demo) in the “Normal” state, with “Warnung (Demo)” in brackets.

The daily limits of D1 and Workers are technically reset once a day at a fixed time. The “Systemstatus / Limits” view automatically converts this time in the browser to the device's local time zone and shows only the local time plus the time remaining until the next reset, for example “Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)” in João Pessoa or “Täglich um 01:00 Uhr (Ortszeit, in 5 Std. 12 Min.)” in Switzerland in winter. Summer and winter time are taken into account automatically, and the display adapts when the device is in a different time zone.

| Metric | Current (demo) | Limit | Reset |
| --- | --- | --- | --- |
| Cloudflare D1 storage (database) | 18 MB (410 MB) | 500 MB per DB, 5 GB per account | No reset (permanent, freed only by deleting/archiving) |
| Cloudflare D1 rowsRead per day | 142,000 (4.3 million) | 5 million reads per day | Daily at the browser's local time (e.g. “Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)”) |
| Cloudflare D1 rowsWritten per day | 4,800 (72,000) | 100,000 writes per day | Daily at the browser's local time (e.g. “Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)”) |
| Cloudflare Workers requests per day | 6,400 (68,000) | 100,000 requests per day | Daily at the browser's local time (e.g. “Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)”) |
| Cloudinary Free (photos) | 4.2 credits (19.5 credits) | 25 credits per 30 days | Rolling 30-day window (the oldest day drops out daily, no fixed monthly reset) |

- **D1** — **Cloudflare D1: storage and daily queries**: Via the Cloudflare GraphQL Analytics API (dataset d1AnalyticsAdaptiveGroups) the backend provides databaseSizeBytes (limit 500 MB per database, 5 GB per account) as well as rowsRead (5 million per day) and rowsWritten (100,000 per day). In addition, D1 queries contain the counters rows_read and rows_written in the meta field, which the backend can use to count usage itself. Since February 2025, D1 enforces the daily limits strictly: once a limit is reached, queries fail until the daily reset.
- **Workers** — **Cloudflare Workers: requests per day**: The daily request count of the Workers or Pages Functions also comes from the GraphQL Analytics API (workersInvocationsAdaptive) and is compared with the free limit of 100,000 requests per day. Static pages and files served through Cloudflare Pages do not count and are unlimited. The same daily reset applies here.
- **Cloudinary** — **Cloudinary Free: photos and 25 credits**: The Admin API endpoint GET /usage returns the credits used, split into storage (1 GB = 1 credit), bandwidth (1 GB = 1 credit) and transformations (1,000 = 1 credit), 25 credits in total. Counting runs over a rolling 30-day window. The limit is a soft limit; photos do not stop working immediately when it is exceeded.
- **Compression** — **Automatic image compression in the browser before upload**: Before upload, every tournament photo is reduced directly in the organizer's browser via a <canvas>: at most 1600 px on the longest edge while keeping the aspect ratio, downscaled with high-quality canvas smoothing and re-encoded as WebP towards a smart target of about 300 KB (soft bound 350 KB; fallback JPEG with quality 0.80 if the browser cannot do WebP). Since v0.13.3, sources that are already 300 KB or smaller are kept gently at quality 0.92 (stepping down through 0.88, 0.84 and 0.80 only if the result exceeds 350 KB), while larger photos start at 1600 px and quality 0.82, step down through 0.76, 0.70 and 0.64, and if still above 350 KB are retried at 1280 px with 0.76, 0.70 and 0.64. If no step reaches 350 KB, the smallest result is kept, as long as it is within the 5 MB upload limit. This replaces the v0.13.2 setting of 4096 px / quality 0.95 / 10 MB, which produced photos of roughly 3.5 to 5.5 MB; about 300 KB keeps the gallery fast on mobile connections while faces and fine details stay sharp. Because the image is redrawn, the embedded EXIF data is dropped; however, capture date, GPS and camera model are not lost (see “Keeping capture date and GPS”). Compression happens on the client before upload, which reduces storage and bandwidth credits on Cloudinary Free and mobile data usage during upload. In the click prototype the helper function compressImageForUpload(file) is connected to the photo picker (<input type=file>) of the tournament photo gallery and, after compression, shows the note “Automatisch komprimiert: 4,8 MB → 190 KB (WebP, max. 1600 px)” (PT: “Comprimida automaticamente: ...”). The “Systemstatus / Limits” view also points out this compression under Cloudinary Free.
- **Metadata** — **Keeping capture date and GPS (stored separately in D1)**: Before reducing the image via the <canvas>, the browser uses the helper function readPhotoMetadata(file) to read the EXIF segment (APP1) of the JPEG file: DateTimeOriginal (otherwise DateTime), the GPS coordinates (degrees/minutes/seconds plus N/S/E/W, rounded to 5 decimal places) and optionally the camera model (Make/Model). These few bytes per photo are stored separately from the image in Cloudflare D1 (photos.captured_at, gps_lat, gps_lng, camera_model) and shown with the photo in the gallery. Files without EXIF (e.g. PNG or screenshots) never cause an error; there the file date is shown instead and labeled “Dateidatum” (file date). This is more robust than embedded EXIF data at Cloudinary: fl_keep_iptc cannot be combined with q_auto, and WebP transformations can lose EXIF data. In addition, the separately stored values can be displayed, sorted and deliberately hidden from spectators. Privacy: organizers and the Super-Admin always see date, GPS and camera. For spectators, GPS is hidden by default (show_gps_public = 0); only if the organizer turns on the switch “GPS für Zuschauer sichtbar” (PT: “Mostrar GPS ao público”) in the gallery do spectators see the coordinates. Spectators always see the capture date if it exists. This is already built into the click prototype (version 0.9.11): the note after upload reads, for example, “Automatisch komprimiert: 5,1 MB → 696 KB (WebP, max. 1600 px) · Datum & GPS für D1 gesichert” (PT: “... · Data e GPS salvos no D1”).
- **Security** — **Tokens only on the server, view only for organizers and Super-Admin**: The Cloudflare API token and the Cloudinary credentials are stored exclusively as secrets in the Cloudflare backend, never in the browser. The system status endpoint checks the organizer or Super-Admin session and rejects spectators.
- **Efficient** — **Cache of 15 to 60 minutes**: The backend caches the queried figures for 15 to 60 minutes and queries the providers only when needed, when an organizer opens the view. This way the monitoring itself uses almost no requests.
- **Traffic light** — **Early warning with concrete hints**: Every metric shows a progress bar, current usage, limit and reset, plus a colored traffic light: green below 60%, orange from 60 to 85%, red above 85%. With orange or red, a concrete hint appears, for example delete old test tournaments, archive data, throttle auto-refresh or remove old photos.

## 6b. Menu: Current Tournament, Separate App Pages and Direct Actions for Warnings

As of click prototype version 0.9.11. Four related improvements concern the menu and the management of the whole app.

- **Menu** — **Current tournament at the very top of the menu**: If there is a current tournament, it is the first entry at the very top of the menu, with the status badge “Aktuell · Anmeldung offen”, “Aktuell · Läuft” or “Kürzlich abgeschlossen” (PT: “Atual · Inscrições abertas”, “Atual · Em andamento”, “Encerrado recentemente”). A click opens this tournament. The rule is implemented as a pure helper function getMenuCurrentTournament(tournaments, now): (1) A tournament that is not finished yet (open for registration or running) remains the current tournament; if there are several, a running tournament takes precedence, otherwise the earliest upcoming open one. (2) If the last tournament is finished and there is a newer tournament (later date or open/running), the finished tournament stays at the top on the day it finished; from the next calendar day (comparison of local dates) the top spot switches to the newer tournament. (3) If there is no newer tournament, the finished tournament stays at the top for another 7 days (one week) after finishing: the finishing day counts as day 0, and it stays visible as long as fewer than 7 days have passed. (4) After 7 days it disappears from the top spot and remains visible only in the tournament history. Test tournaments do not count for this rule.
- **Pages** — **Separate app pages instead of windows inside a tournament**: “Systemstatus / Limits” no longer opens as a window inside a tournament, but as a separate page of the whole app across all tournaments, with the same compact header and the button “← Zurück zum Turnier” (back to tournament). The page remains accessible only to organizers and the Super-Admin; switching to spectator there returns the app to the main view. Sample data (demo), the “Normal” / “Warnung (Demo)” switch, the traffic light (green below 60%, orange 60 to 85%, red above 85%), and current usage, limit and reset in local browser time are kept. The version history is likewise a separate page with “← Zurück” (back).
- **Actions** — **Every warning leads directly to the matching action**: No recommendation ends without a way to act. Every metric card has a direct link: “Cloudinary Free” leads to “Fotos verwalten →” (PT: “Gerenciar fotos”), “D1 rowsRead”, “D1 rowsWritten” and “Workers Requests” lead to “Cache & Aktualisierung →” (PT: “Cache e atualização”) and highlight the matching area there (refresh/reads, autosave/writes, cache/polling), and “D1 Speicher” (D1 storage) leads via “Turnierdaten prüfen →” (check tournament data) to the archive area. “Fotos verwalten” (manage photos) lists older finished tournaments with photo count, size, WebP preview, capture date, camera and GPS note. Individual photos or whole tournaments can be selected (“Alle älteren Turnierfotos auswählen”, select all older tournament photos) and are deleted only after explicit confirmation. Afterwards a note shows “X Fotos (Y MB) freigegeben · geschätzter Verbrauch angepasst” (X photos (Y MB) freed · estimated usage adjusted), and the estimated Cloudinary usage in the system status decreases. “Cache & Aktualisierung” (cache & refresh) allows directly: spectator refresh interval (15 s, 30 s, 60 s, manual), cache duration (10 s, 30 s, 2 min, 5 min), compressed caching of live data, autosave interval for inputs (immediately, 1 s, 2 s) with an explanation of the effect on D1 rowsWritten, and “Archivieren / Detaildaten bereinigen” (archive / clean up detail data) for older tournaments with confirmation. Changes are saved automatically, can be reset to defaults, and act as a “demo estimate” on the warning cards in the system status.
- **Pages** — **Every menu item is its own page, and only one menu item is active (27 Dec 2026)**: Every destination opened from the hamburger menu is a dedicated page inside the normal app layout under the shared header, never an overlay or modal on top of another view. This includes “Systemstatus / Limits”, “Fotos verwalten”, user management, the version history, “Organisator einladen” (invite organizer, previously a sheet), and “Anmelden” (sign in). The underlying setup, overview, live or TV view is not rendered while such a page is open, and its state is kept. Each menu page has a back button that returns to the previous main view; photo management opened from the system status page returns to the system status page. Choosing another menu item switches directly to that page. Exactly one menu entry is marked as active (highlighted and aria-current=page) at any time: while a menu page is open, only that entry, otherwise only the current main view (current tournament, TV mode, new tournament or tournaments overview). “Abmelden” (sign out) stays a direct action. Since 27 Dec 2026 “App installieren” (install app) is wired to real installation: when the browser has offered an install prompt (Chrome and Edge on desktop and Android, captured from the beforeinstallprompt event), the entry opens that browser dialog directly. Otherwise, for example on iPhone and iPad or in browsers without an install prompt, it opens its own dedicated “App installieren” page with a “Back to tournament” button and short manual instructions: on iPhone and iPad “Share” and then “Add to Home Screen”, in other browsers the browser menu option “Install app” or “Add to Home screen”. When the app already runs as an installed app (standalone display mode, the iOS home-screen mode, or after the appinstalled event), the “App installieren” entry is hidden completely and an open install page closes.
- **Version** — **Version history via the version label**: The separate menu item “Versionshistorie” (version history) is gone. Instead, the version label at the bottom of the menu (“Version 0.9.11 ›” / PT “Versão 0.9.11 ›”) is an easily readable, underlined link that opens the separate “Versionshistorie” page with the full history.

## 6c. TV Mode at the Current Tournament and Player Filter for Spectators (Version 0.9.11)

- **Menu** — **TV mode directly under the current tournament**: The former separate menu entry “TV-Modus” under “Turniere” is removed for all roles. If there is a current tournament (getMenuCurrentTournament returns one), “TV-Modus” (PT: “Modo TV”) sits directly under the card of the current tournament at the very top of the menu, also for spectators. If there is no current tournament (for example more than 7 days after finishing without a newer tournament), there is no TV mode entry in the menu either. A click opens the TV mode of the current tournament and closes any open app page and the menu. In TV mode the entry is marked as active.
- **Tournament** — **Start TV mode from the current tournament**: In the status bar of the current tournament, next to “Link teilen” (share link), there is a compact button “TV-Modus” (PT: “Modo TV”) with a TV icon in the app colors. It appears for organizers, Super-Admin and spectators in all phases (before start, running, finished), but only if the displayed tournament is the current tournament, not for older tournaments from the overview and not for test tournaments. A click opens TV mode directly. The single-line header of the courts stays unchanged.
- **Way back** — **Back only via the menu and the current tournament**: The “Zurück” button (PT: “Voltar”) is removed from the TV mode header. Instead of a seconds countdown, the header shows the live connection status (WebSocket live or automatic polling fallback). The menu button in the app header stays visible in TV mode; clicking the card of the current tournament in the menu leaves TV mode and opens the normal tournament view. “TV-Modus”, “Turniere”, “Neues Turnier erfassen”, “Systemstatus / Limits” and “Version 0.9.11 ›” also work from TV mode.
- **Spectators** — **Filter participants in the spectator view**: On the tournament page, below the status bar, spectators see a compact search field “Teilnehmer filtern...” (PT: “Filtrar jogador...”). The search ignores upper and lower case as well as accents, so “joao” finds “João”. An active filter shows only matches with this player: current matches (the first matches before the start, the last matches in landscape after finishing), the preview of the next round, and the previous or all rounds, which expand automatically. Above them are the hit count (for example “3 Spiele gefunden für «raf»”, 3 matches found for “raf”) and “Zurücksetzen” (PT: “Limpar”), plus an “×” in the field. If an area has no match of this player, it shows “Keine Spiele für «…»” (PT: “Sem jogos para «…»”). The searched name is highlighted in the matches. When the field is tapped, players appear as suggestions to tap, and tapping a player name in a match sets the filter directly. TV mode stays without a search field and unfiltered; organizers and the Super-Admin do not see the filter.

- **Americano upcoming-match schedule filter:** Because Americano schedules are deterministic, filtering by player name (case- and accent-insensitive) in spectator view displays a dedicated upcoming schedule card listing every remaining scheduled group-phase round for that player (round number, court, partner, opponents, or bye/rest). For dynamic Mexicano tournaments, filtering covers current and past matches and shows a concise hint that future rounds are computed dynamically after each round.
- **TV mode stage readability:** TV mode (`/tv/<slug>`) remains unfiltered and without a back button, and highlights any active Americano final-round stage (Round of 16, Quarterfinal, Semifinal, 3rd Place, Final, Placement) with high-contrast badges in the TV header and on each knockout match card.

## 7. Staging, Versioning and Rollback (incl. PWA Fallback)

New versions are first checked on a separate, free test environment and only then released to the club. If a version still causes problems, there are two ways back: on the server side, the Cloudflare Pages rollback to any earlier state, and directly in the browser, the PWA falling back to the last stable version.

- **Building block 1** — **Free test environment (preview and staging)**: Cloudflare Pages automatically and free of charge creates a separate preview URL for every branch and every pull request (https://<branch>.parahyba-padel.pages.dev). The staging branch gets a fixed staging URL. Staging uses its own, completely separate free D1 database (parahyba-padel-staging), so tests before merging to main never touch real club data. Only when Patrick is satisfied on staging is the state merged into main and goes to production. _(Free)_
- **Building block 2** — **Instant rollback to any earlier version (server side)**: Every release gets a semantic version (v1.0.0, v1.0.1, v1.0.2) as a Git tag, and the version is visible in the app footer. Cloudflare Pages keeps earlier production deployments and allows a 1-click rollback in the dashboard, alternatively via GitHub Actions or CLI, to any older state within seconds and completely free.
- **Database rule** — **Expand-and-contract for D1 migrations**: Migrations remain strictly backward compatible: new columns and tables are only added, old columns are not deleted in the same release but only in a later release, once no older version needs them anymore. This way a rolled-back version (e.g. v1.0.1) continues to work without problems with the current data. Before every migration in production, a D1 export or Time Travel is also used as a backup. _(Required)_
- **Building block 3** — **No forced update during a tournament**: The service worker loads new versions in the background. The organizer sees a discreet note “Version 1.0.2 verfügbar: jetzt aktualisieren” (version 1.0.2 available: update now) and decides when to switch, never in the middle of a running round.
- **Building block 3** — **Local fallback to the previous version (v1.0.2 to v1.0.1)**: The service worker keeps the cache of the last stable version (app-shell-v1.0.1) next to the new one (app-shell-v1.0.2). In the menu, and on a startup error or crash fallback, there is “Vorherige Version (v1.0.1) wiederherstellen” (restore previous version v1.0.1). The service worker then immediately serves the locally stored v1.0.1 again, even without a network. The local tournament data in IndexedDB remains untouched; the data format in IndexedDB therefore also stays backward compatible.
- **Version label** — **Version label in the menu footer & version history**: At the bottom of the app menu, all roles (spectator, organizer, Super-Admin) see the current version in small but clearly readable text (e.g. “Version 0.9.11” / PT “Versão 0.9.11”). Since version 0.9.9 this version label is a link and opens the separate “Versionshistorie” page (PT: “Histórico de versões”), a clear chronicle with the newest version at the top; there is no longer a separate menu item for it. Two entry types are distinguished with clear badges: “Neue Funktion / Änderung” (new feature / change; green, with bullet points on visible changes for users) and “Technisches Update” (technical update; discreet gray-blue, one line for pure library and dependency updates without changes to how the app is used). _(New)_
- **Limit** — **Locally only the current and last stable version**: The browser deliberately keeps only the current and the last stable version, so the cache stays small and iOS/Safari does not delete anything unexpectedly. For rolling all users back to any older state, the Cloudflare Pages rollback is responsible. After a server rollback, the PWA loads the version served by the server again on the next online start.

## 8. Design System from the Flyers and Implementation Plan

The visual appearance takes over the two Parahyba Padel flyers directly: deep navy blue as a calm stage, bright orange for active buttons, card borders and scores, bold white typography for maximum readability on phones and the club TV, and padel-ball yellow-green as the live signal.

- **Background (navy blue):** #051338 to #0A1F56
- **Primary accent (orange):** #F78812 and #FF9B1A (borders, buttons, round badges)
- **Live accent (padel ball):** #D8F028 (live dot, winner highlight)
- **Text and contrast:** #FFFFFF (headings/values) and #C9D8F5 (secondary text)
- **Tech stack & repo rules:** TypeScript, React with rsbuild as a PWA (service worker, IndexedDB) + Cloudflare Pages Functions, pnpm only with minimumReleaseAge: 5760 (4 days), Dependabot 4-day cooldown, security check after every code change
- **Accounts:** Cloudflare and Cloudinary under the dedicated club account parahybapadel.jp@gmail.com; source code on Patrick's GitHub account (patrickstubner/Parahyba-Padel)

### Implementation plan

1. **Phase 1: MVP for one-day tournaments (tournament core, roles, club TV and offline-first).** Create the GitHub repo Parahyba-Padel in English, connect Cloudflare Pages + D1, organizer mode (entry for one-day tournaments with games/points scoring, optional groups, courts with names and adding late players + fast phone entry, player import via camera or screenshot with Tesseract.js and selection checklist), bilingual UI PT-BR/DE, Super-Admin access with full overview and test isolation (is_test), Americano and Mexicano engine completely in the browser, public read-only link and 16:9 TV view with real-time WebSocket sync via Durable Object hibernation (plus ETag polling fallback), plus PWA with service worker, IndexedDB, sync queue and revision number for automatic sync, and personal one-time links for the main organizer and co-organizers, shared by them via WhatsApp or email, with two-step activation and signed session (tournament_organizers and tournament_invites, without a mail server).
2. **Phase 2: Tournament photos and winner archive.** Automatic client-side compression before upload (max. 1600 px, smart target of about 300 KB since v0.13.3, fallback JPEG 0.80, typically about 250 to 350 KB), reading capture date, GPS and camera model from EXIF before compression and storing them separately in D1 (with the privacy switch “GPS für Zuschauer sichtbar”, off by default), upload to Cloudinary Free (only in admin mode), gallery on the public result link, and a club overview of all past tournaments.
3. **Phase 3: Gripo import, more languages and extras.** Copy-paste and CSV import for Gripo lists as a complement to the screenshot scan from Phase 1, optionally English in addition to PT-BR/DE, optionally Super Mexicano and Team Americano, and export as PDF/image for Instagram Stories in the flyer style.
4. **Later phase (roadmap): multi-day team tournaments.** Multi-day tournaments with fixed teams and large fields, with optimal time and court planning over several days. Phases 1 and 2 deliberately focus on one-day, short tournaments.

## Voiding matches and moving players between groups during a live tournament

### Voiding (annulling) a match
- Organizers can void a current-round or past match from the live match card or from "Past rounds". Voiding asks for a short inline confirmation; a voided match can be restored with one tap. These controls are never shown to spectators or on the TV view.
- A voided match keeps its recorded score, is marked with a "Voided" badge and a muted, struck-through score (live view, past rounds, spectator view and TV view), and is completely excluded from the standings: points, difference, wins, draws, losses, matches played and Mexicano bye compensation. It is also ignored by the Mexicano partner/opponent history and Elo ratings.
- A voided match in the current round counts as settled, so the organizer can advance to the next round.
- The score of a voided match cannot be edited until the match is restored.
- Knockout consistency is preserved: voiding or restoring a decided knockout match is rejected when a later final round already has results. When a group-phase match is voided or restored while a later final round is still 0:0, that unplayed final round is rebuilt from the updated standings.
- The flag is optional on stored matches, so tournaments saved before this feature load unchanged.

### Moving a player or fixed team to another group
- In grouped tournaments (at least two groups), the organizer's "Players and groups" section lists the active players of each group, or the fixed pairs in Team Americano, each with a "Move group" action.
- In Team Americano the whole fixed pair moves together and stays adjacent in the target group. In Individual Americano, Mixed Americano and Mexicano a single player moves.
- The move is rejected with a clear message when the source group would be left with fewer than 4 active players, or when the source or target group already has final-round matches with results.
- Already played matches in both groups are preserved. If the current round of an affected group is still unplayed, or still contains an unplayed match with the moved player or team, the unplayed part of that round is regenerated with the updated roster. An unplayed first final round is rebuilt from the updated standings. Upcoming Americano schedules and approximate times follow the updated rosters automatically.
- The move panel offers "Also void their previous matches in the old group", checked by default when the player or team already has scored matches in the old group. This supports the typical workflow in one step: void the game, move the players to the right group, and let the schedule and standings recalculate. Voiding and moving also remain available separately.
- Group standings only count matches played in that group, so results from a player's old group never leak into the new group's standings, even when the old matches are not voided.

## Editing players in "Players and groups"

- Each row in the organizer's "Players and groups" section shows the full player name (or the fixed pair label in Team Americano) on the left and a single compact **Edit** button on the right. The name uses the remaining width and wraps only between words, so names are no longer squeezed into mid-word breaks by several inline buttons on narrow phones.
- Clicking **Edit** expands an inline edit panel for that player; only one player's edit panel is open at a time. The button then reads **Close** and carries `aria-expanded`.
- The edit panel contains:
  - **Edit name:** an input pre-filled with the current name and a **Save** button. Saving trims the name, rejects empty names and names longer than 80 characters, and rejects a case-insensitive duplicate of another player; a case-only change of the same player (for example `carol c` to `Carol C`) is allowed. Inline errors are shown next to the input.
  - **Not arrived** (active players), **Move group** (only with at least two groups) and **Substitute**. Move group and Substitute open their existing inline sub-forms inside the edit panel.
- Players in the "Not yet arrived" subsection also have a single **Edit** button; their panel offers **Edit name** and **Arrived**. The live Mexicano catch-up preview stays visible directly on the disabled player row before Edit is opened and before the player is re-enabled.
- After a successful rename, move, substitution or availability change, the edit panel closes and a confirmation toast is shown.
- Renaming is implemented by the pure engine function `renamePlayer(state, playerIdOrName, newName)`. Player names are stored only on player records, and matches, standings, mixed pools and substitution lineage reference players by id, so renaming updates the player record (and every alias record of the same real person created by substitutions) while scores, standings values, stats and match history stay unchanged. The new name appears everywhere the player is shown, including standings, Team Americano pair labels, schedules, the spectator view and live sync.

## Substituting an injured or withdrawn player during a live tournament

- During a live (not completed) tournament, the organizer's "Players and groups" section lists the active players, or the fixed pairs in Team Americano. It is available for tournaments without groups and with one group as well; "Move group" still requires at least two groups. Each entry has a "Substitute" action. Spectators and the TV view never show these controls.
- The organizer selects the injured player (in Team Americano, which member of the pair) and one of three replacement sources:
  1. **New walk-in player:** the organizer enters a name. In Mixed Americano the substitute takes the injured player's pool by default, and the organizer can choose the other pool.
  2. **Eliminated or inactive player:** inactive players, and players or teams that lost a knockout match and have no undecided knockout match left.
  3. **Active player from another team or group:** in Team Americano any other active player except the partner; in Individual Americano, Mixed Americano and Mexicano an active player from another group. Selecting such a player shows a non-blocking warning that the player also plays elsewhere and matches might overlap.
- Already scored and voided matches are never changed: they keep their historical players and scores.
- Every unplayed match (0 : 0 and not voided) that contains the injured player is updated to the substitute, including the current round and knockout rounds that were already generated. If a knockout match was already scored with the injured player and the player is substituted afterwards, the next knockout round generated from that winner uses the substitute.
- The substitute is always stored as a new player record placed directly after the injured player, and the injured player becomes inactive. The record id encodes the real person and the replaced record, so team continuity and person identity survive saving and loading, including spectator data that only carries the persisted player columns.
- **Team Americano:** the fixed team slot stays intact. The team keeps all points earned before the substitution, including across repeated substitutions, and the team label shows the current members.
- **Individual Americano, Mixed Americano and Mexicano:** the substitute starts with their own points from the matches they play. The injured player's earlier results stay in the match history but the inactive player is no longer listed in the standings.
- The roster shows a subtle "(for <name>)" note next to a substitute, and an inline status confirms the substitution.
- Rejected with an inline message: a blank walk-in name, substituting a player with themselves, substituting an inactive player, substituting outside a live tournament, replacing a Team Americano player with their own partner, and a substitute who is the same person as someone already in one of the injured player's unplayed matches (which would put the same person twice in a match).
- Voiding and restoring matches, moving players between groups, editing past scores, upcoming Americano schedules and approximate times continue to work after substitutions.

## Temporarily disabling not-yet-arrived players and live Mexicano catch-up ETA

- During a live (not completed) tournament, the organizer's "Players and groups" section offers a **"Not arrived"** toggle on each active player (or fixed pair in Team Americano), and an **"Arrived"** button in a dedicated "Not yet arrived" subsection for temporarily disabled players. Spectators and the TV view never show these controls.
- Permanently substituted-out injured players (records replaced by a `sub-*` substitute) are strictly distinguished from temporarily disabled late arrivals and can never be re-enabled through this flow.
- Already scored and voided matches are never altered or wiped. Only unplayed (`0 : 0`, non-voided) matches of the current round—including an unplayed or partially-scored Round 1—are recalculated so on-site players can play immediately.
- **Smart Americano recalculation (Team, Individual, Mixed):** when a player or team is temporarily disabled, ready unplayed matches from later rounds are pulled forward so courts stay busy with minimal disruption. When the late player or team arrives and is re-enabled, their deferred matches are prioritized in upcoming unplayed rounds without duplicating or overwriting already-scored matches, while respecting duplicate-person guards.
- **Continuous live Mexicano catch-up calculation:** for every temporarily disabled Mexicano player, the organizer sees a live catch-up summary directly on the disabled player row **before** clicking "Arrived":
  - Exact rounds required to catch up to `-1` game behind and to equal games (`0` behind) in their group. The estimate activates the player in a copy of the tournament and plays future rounds with the real Mexicano generator, so each variant's selection and tie-break rules apply (fewest games played, then standings rank; one-court court-priority keeps the previous winners on court). Future results use the most common decisive score already recorded. If the gap does not close within 60 rounds, the target is reported as unreachable.
  - Approximate wall-clock times (`~HH:MM`) using the live round-duration pace from `scheduleEta.ts`.
  - Feasibility vs the tournament's `endTime` (if configured), or a clear warning when catching up is impossible (e.g. `sitOutsPerRound === 0` so nobody sits out and the gap cannot shrink).
- Guards reject disabling below 4 active players in a group (or below 2 per pool in Mixed Americano, or away from 8 in Super 8), toggling in a completed tournament, toggling once any knockout/final round has been generated for that group (even if it is still unplayed), or re-enabling a player whose real person is already active in that group.

## Detailed Mexicano and Americano variant explanations (from prototype v0.9.12)

- The info buttons next to the Mexicano logic chips and the Americano variant chips open the detailed explanation boxes modelled on `prototype/proto-v0.9.12.tsx`, in setup and in the live organizer view.
- **Mexicano logic explained:** one tab each for Classic, Partner rotation, Swiss mix, Elo rating, Super 8 and Rei da Quadra, plus a Comparison tab. Each variant tab shows "How are pairs formed?" with numbered steps, a short example, strengths, weaknesses, a skill-gap note and the honesty note that no system can tell from a single result which partner was weaker. The selected variant is marked "currently selected", and the live info box opens on it. On the Elo rating tab, once matches have been played, the organizer can show the current ratings, listed per group.
- **Americano variants explained:** one tab each for Team Americano, Individual Americano and Mixed / 2 pools, plus a Comparison tab, with the same structure ("How are pairs formed and scored?").
- **Comparison tabs:** one card per variant with coloured badges (green = favourable, orange = unfavourable, neutral otherwise) for partner variety, protection against a bad start, transparency, true skill, large and small skill gaps, and when to use the variant.
- **How we play here:** the expandable panel in the live view shows the prototype's format-specific rules: partner rotation or standings-based pairing, fairness and bye compensation, random rounds, the scoring rule with the configured target and unit, how the winner is decided, and the group and schedule line.
- **How we play here follows the active variant:** the heading shows the format and the active variant name (for example `Mexicano · Swiss mix` or `Americano · Team Americano`), and the panel lists that variant's pairing rules, reusing the texts of the variant info dialogs. Mexicano: ranked (Classic), balanced (Swiss mix, with the round 2 calibration round), rematch avoidance (Partner rotation), court priority (Rei da Quadra court ladder), Super 8 (fixed 7-round schedule for exactly 8 players) and random (partners and opponents drawn at random each round). When Elo pairing is enabled (and the option is neither Super 8 nor random, matching the engine), the panel explains the hidden rating that starts at 1000, how it changes results-based pairings, and that it is not shown in the live standings. Americano: Team (fixed pairs, round robin or balanced partial schedule), Individual (fixed partner rotation, individual scoring) and Mixed / 2 pools (each team has one player from each pool). The games-played fairness and bye compensation note is kept for Mexicano except Super 8, and the note about optional random rounds is kept for Mexicano except Super 8 and random. The dynamic scoring rule (total or target, points or games), the winner rule, and the group and schedule line stay as before. The panel is the same for organizers and spectators.
- All texts are translated into the 11 supported languages (pt-BR, de, en, es, fr, it, nl, pl, ru, sv, ht); German uses Swiss spelling.

## Past rounds grouped by group

- When a tournament has more than one group, the expanded "Past rounds" section shows the same group filter pills as the standings table ("All" plus one pill per group) and lists the past matches by group: each group gets its own heading, with that group's rounds underneath, newest round first. Per-group Americano knockout and placement rounds stay inside their group and keep their stage label.
- The group filter in "Past rounds" is independent of the standings filter, starts at "All", and falls back to "All" when the selected group no longer exists or another tournament is loaded.
- Past matches whose group no longer exists, or that have no group, stay visible under "All" so no result is hidden.
- With no groups or only one group, "Past rounds" keeps the flat round list without group pills or group headings.
- The spectator player filter still applies inside each group; groups and rounds without a matching past match are hidden, and the empty-result hint respects the selected group.
- All past-round actions (score correction with optional next-round recalculation, void and restore, voided styling) remain available inside the grouped view.

### Live tournament snapshot publishing (`PUT /api/t/:slug/snapshot`)
- Authenticated organizers (owner, tournament-scoped co-organizer, or admin) publish the full tournament state (metadata, groups, courts, players, rounds, matches, scores, voided flags, knockout stage/placement rank, and `status` `draft | live | completed | archived`) atomically to D1 via `PUT /api/t/:slug/snapshot`.
- Child row primary keys (`groups`, `courts`, `players`, `rounds`, `matches`) are scoped with `<tournamentId>__<localId>` in D1 to prevent cross-tournament PK collisions and unscoped on read in `GET /api/t/:slug`.
- Expand-only migration `migrations/0008_match_metadata.sql` adds `voided`, `stage`, and `placement_rank` columns to `matches`.
- After a successful D1 batch write, the handler triggers `scheduleLiveSyncPublish` so connected spectator and TV WebSocket clients update immediately.
- On the client, `src/state/syncQueue.ts` and `src/state/useOfflineSync.ts` never drop unconfirmed `tournament-snapshot` mutations: failed or offline publishes remain queued with exponential backoff and retry automatically, and `OnlineStatus` only shows synced when 0 mutations remain pending. Already-running local tournaments without a confirmed sync fingerprint auto-publish as soon as an organizer session is authenticated.

## Court and group setup order

- "Current matches" (organizer and spectator views) and the live matches in TV mode are ordered by the court setup order: matches within a round are sorted by the position of their court in the list of courts entered during setup (Quadra 1, Quadra 2, Quadra 3 ...). Matches without a court or on an unknown court come last and keep their previous relative order.
- When several groups have active rounds, their round blocks are ordered by the lowest court position used in that block. Blocks that share the same lowest court, or have no court, keep the group setup order.
- "Past rounds" stays grouped by group in group setup order; within each past round the matches are listed in court setup order.
- Groups are always displayed in the order they were entered during setup, never alphabetically: standings filter pills and group tables, past-round group pills and sections, the players and groups list, and the TV mode group pills. The public spectator endpoint `GET /api/t/:slug` returns groups in insertion order (`ORDER BY rowid ASC`), which matches the order of the published snapshot.
- TV mode standings: with more than one group and "All groups" selected, TV mode renders one standings table per group, each with its group heading, stacked in group setup order, like the live standings on the live screen. A selected group pill shows only that group's table; tournaments with zero or one group keep one table.
- TV mode round labels: with more than one group, the top TV mode badge, the live matches heading and the "Up next" heading omit the single round number, because groups can be on different rounds. Each live match card shows its court, its group and that group's current round; each "Up next" card shows its court, its group and that group's next round (its current round + 1). Both lists are sorted in court setup order. With at most one group, the headings keep the round number and the "Up next" cards still show their next round.
- Live-sync freshness: the Durable Object `TournamentRoom` caches the last published snapshot and replays it to every new spectator socket. Because the cache is only rewritten by a publish, it can lag behind D1 when the server-side representation changes without a new publish (for example the group order after the `ORDER BY rowid ASC` change). The Pages WebSocket proxy `/ws/t/:slug` therefore re-publishes the current D1 snapshot (same signed internal publish path as tournament writes) before forwarding the upgrade, so the replayed snapshot matches `GET /api/t/:slug`. The refresh is best-effort and never blocks the socket. On the client, a WebSocket snapshot is applied only when its version is newer than the version already applied; an equal-version replay never replaces the applied snapshot, while an HTTP snapshot with the same version may still replace a socket snapshot. Every snapshot publish increments the tournament version, so genuine updates always arrive with a higher version.
- Manual group reordering: each group row in the setup group list and each group heading in the organizer section "Players and groups" on the live screen (when there is more than one group) has move-up and move-down buttons. The buttons are disabled for the first group (up) and the last group (down) and carry accessible labels that include the group name. Reordering changes the position of the group in the setup draft or in `state.groups`; the live change is saved with the tournament and published through `PUT /api/t/:slug/snapshot`, so live standings, group filters, past rounds, TV mode and spectators follow the new order.

- **Spectator sign-in** — **Direct email + password sign-in from a shared tournament link (27 Dec 2026)**: On a shared spectator link (/t/<slug>, or the public TV link), the hamburger menu no longer shows the help page “Organisator-Zugang” (organizer access, one-time link or QR code). Instead it shows “Anmelden” (sign in) with the detail “Mit E-Mail und Passwort anmelden” (sign in with email and password), the same entry that signed-out organizers and admins see in the normal app menu. Choosing it opens the email + password login page as a dedicated menu page on the shared URL, so the link stays /t/<slug>; the back button and “Abbrechen” (cancel) return to the shared tournament, and exactly one menu entry is active while the page is open. Regular spectators simply stay signed out. After a successful sign-in the app leaves the shared link for the normal organizer view (/) with the recognized administrator or organizer session. Personal one-time invite links (/t/<slug>/einladen#token=...) keep working unchanged. Below the login form, a subtle note explains that additional organizers can also join with a one-time link or QR code shared by an organizer.

## TV mode header and page-wide group filter

- The separate "TV mode" status row (the green-bordered row with the "TV mode" heading) below the app header is removed to save vertical space. While TV mode is open, the live-sync indicator is rendered in the app header actions (`.pp-header-actions`), before the language selector. On screens up to 520 px wide only the colored status dot is visible; the status label is visually hidden but remains in the accessibility tree.
- With more than one group, the TV mode group filter is rendered as the first element of the TV screen, directly below the app header and outside the "Current standings" card, because it filters the whole page: the standings, the live matches and "Up next". The options are "All groups" followed by each group in group setup order.
- With two or three groups on screens wider than 700 px, the filter is a row of horizontal pills.
- With more than three groups, or on screens up to 700 px wide, the filter switches to a compact layout: a direct "All groups" button plus a dropdown for choosing a single group (placeholder "Choose group"). The button is highlighted while all groups are shown, and the dropdown is highlighted while one group is selected. Choosing the placeholder in the dropdown also returns to all groups. The switch between pills and compact layout is done with CSS media queries; both control sets are always in the DOM and stay in sync.
- A knockout stage badge is shown next to the group filter when a knockout stage is live. Tournaments with at most one group have no group filter; they show the knockout stage badge and, for random rounds, the random badge in a small badge row only when one of them applies.

## Tournament flyer generator (v0.8.0)

- Tournament setup shows a collapsible "Tournament flyer" card between the tournament settings and the participants section, so the main setup flow stays uncluttered. It works before any players are added.
- The flyer is a 9:16 PNG (1080 x 1920) for Instagram Stories, WhatsApp status or email, rendered fully in the browser with HTML5 Canvas. No data is uploaded and no new dependency is added; the QR code uses the existing local QR encoder.
- Content comes from setup: tournament name (localized placeholder when empty), date and start time localized for the active UI language (plus the end time when set), format and active variant (same label as the "How we play here" card), and the active groups as chips.
- Design: deep navy background with subtle padel court lines, the club emblem from `/icons/icon-512.png`, a bold auto-wrapped title, an orange date/time pill, a lime format badge, orange-outlined group chips, and a subtle "Parahyba Padel" footer.
- Optional info or registration link (WhatsApp group, Gripo, Instagram or club URL): only absolute `http://` or `https://` links with a host and without credentials are accepted. Other schemes such as `javascript:`, `data:`, `blob:` or `file:` are rejected. A valid link adds a white QR card with a scan hint and the short display link.
- The card shows a live scaled preview (blob URL, compatible with the CSP `img-src blob:`), a "Download PNG" button (`parahyba-padel-<tournament-slug>-flyer.png`) and a "Share" button that appears only when `navigator.canShare({ files })` allows sharing PNG files through the Web Share API.
- Scope: single-day tournaments first; multi-day tournaments may follow later.

## Group colors and colored group badges (v0.9.0)

- Each group has a color so tables, matches and filters can be matched to their group at a glance. Colors come from a curated palette of 14 default colors. A group stores only a palette id; the visual style is always resolved through the palette allowlist (`src/lib/groupColors.ts`). Every badge uses dark or light text with WCAG AA contrast against its background.
- By default every group gets a different color: the palette color at the group position when it is free, otherwise the first unused palette color, and the palette cycles only when there are more groups than colors. A newly added group gets the first unused palette color.
- The organizer can change a group color in tournament setup (group list) and in the "Players and groups" section of the live view. A compact color button shows the current color and opens the 14 swatches as a radio group with localized color names. The swatch panel wraps onto its own line, so 320 px and 390 px wide screens have no horizontal overflow.
- Colored group badges (or a color dot inside filter pills) appear in the standings headers and group pills, on court cards of current matches, in current-round and past-round group headings and pills, in the TV mode group filter, TV standings and TV court badges, in the setup player board, the merge dialog and court priorities, and on the group chips of the 9:16 tournament flyer.
- Persistence: colors are kept in the local session and in saved templates. Published snapshots send the palette id; `PUT /api/t/:slug/snapshot` validates it against the allowlist and stores it in the nullable `groups.color` column (migration `0009_group_colors.sql`, expand-only). `GET /api/t/:slug` returns the stored color. Older tournaments and D1 rows without a color fall back deterministically to the palette color of the group position.

## Flyer templates (v0.10.0)

- The "Tournament flyer" card in setup offers four selectable 9:16 (1080 x 1920) templates, so organizers can give their tournament flyers a different look: **Classic Club** (the dark navy club layout from v0.8.0), **Dynamic Poster** (diagonal accent ribbons and a hero title banner tilted by -6 degrees, inspired by club tournament posters), **Court Split** (blueprint-style court lines, a strong header band, a left-aligned title and a two-column info grid) and **Coastal Light** (a bright sand and turquoise coastal theme with deep navy text).
- The template ids form an allowlist (`classic`, `angled`, `court`, `coastal`) in `src/lib/flyerGenerator.ts`. `drawFlyer` and `renderFlyerPng` accept an optional template and fall back to `classic` for unknown values. The three new layouts live in `src/lib/flyerTemplates.ts`. Everything is drawn client-side with HTML5 Canvas, with no new dependency.
- The picker is a radio group with localized template names and small color previews. It fits at 320 px, 390 px and 1280 px without horizontal overflow. The selected template is stored in `localStorage` (`parahyba-padel.flyer-template`) and validated against the allowlist when read.
- Every template uses the assigned group colors, draws the club logo inside a circular badge (which also removes the darker square edge of the logo image on the classic flyer), and supports long tournament names, an optional subtitle and venue, one to eight groups, and flyers with or without a QR code.

## Setup group rows and group deactivation with reassignment (v0.11.0)

- Each group in the setup group list is one single row at every viewport width, including 320 px and 390 px phones: checkbox, group name input, color button, move-up and move-down arrows. The name input uses `flex: 1 1 0; min-width: 0`, and on screens up to 480 px the row uses tighter gaps and 32 px icon buttons, so the default names (Iniciante, Intermediário, Avançado) stay readable without horizontal overflow. The color swatch panel still wraps onto its own line below the row.
- The × button that removed a setup group is gone. The three default groups are offered by default; unchecking a group leaves it inactive, groups can be renamed freely, and more groups are added with "+ Group".
- Unchecking a group that has no assigned players deactivates it immediately, without redistributing other players.
- Unchecking a group with one or more assigned players does not deactivate it yet. An accessible modal dialog (`role="dialog"`, `aria-modal="true"`, labelled title, focus moved to "Cancel" and kept inside, Escape closes) names the group and the number of players and lists every affected player with a dropdown of the remaining active groups plus "No group".
- "No group" is the default for every player, which also works when groups are deactivated one after another. When at least one other active group exists, a "Move all to" dropdown sets the same target for all listed players at once; individual choices can still be changed afterwards.
- "Reassign & deactivate" applies the chosen targets and deactivates the group in one state update via `deactivateGroupWithReassignment(draft, groupId, assignments)` in `src/state/draftOps.ts`. A target is applied only if it is another group that is still active; missing, null, inactive or unknown targets leave the player without a group. Players outside the deactivated group are not touched, and unassigned players are not auto-distributed.
- "Cancel", the close button, a click on the backdrop and Escape abort the deactivation: the group stays checked and no player is moved.
- Note: as before, players without a group are distributed to the active groups when a player or group is added, when a group is reactivated, or when the tournament is prepared, because the start path runs `assignDefaultGroups`.

## Pro flyer designs (v0.12.0)

- The four selectable 9:16 tournament flyer templates were redesigned in the style of the Parahyba Padel club posters: **Stadium** (`classic`, floodlit night court, skewed glowing hero frame), **Torneio** (`angled`, stacked skewed ribbons with a -6 degree hero banner and a flying padel ball), **Sunset** (`court`, sunset court with the ball on the net and an orange parallelogram date ribbon) and **Night Court** (`coastal`, midnight court with an editorial two-tone headline).
- Backgrounds are three compressed same-origin WebP photos in `public/flyer-bg/` (1080 x 1920). `renderFlyerPng` loads the matching photo together with the club logo; if a photo cannot be loaded (offline or unsupported), the template draws a gradient fallback with a suggested court. Nothing is loaded from other origins and no dependency was added.
- Shared poster elements: canvas-drawn calendar, clock, groups and flying-ball icons, glowing orange bordered glass panels and slanted pills, and a bold italic two-tone headline (first line or leading words in white, the accent line or last word in orange).
- The template ids stay `classic`, `angled`, `court` and `coastal`, so saved choices remain valid. The QR card is placed around y = 1136-1428, above the net and ball, and the footer directly below it (ending above y = 1480), keeping the bottom of the poster open for the court.

## Gripo OCR fix and reversible import checkboxes (v0.13.4)

- Screenshot OCR and pasted WhatsApp text could turn chat chrome (group header, day separators, media labels, status texts, sentences) and reserve headings into players or invented groups. `src/lib/gripoImport.ts` now accepts a line as a group only when it is structurally a group or category label (explicit keyword such as "Grupo A", "Nivel 2", "Cat. B", or a known padel category such as "Iniciante" or "Feminino"); short decorated custom labels remain groups. WhatsApp chat exports from iOS and Android are detected and stripped of timestamps and sender names, so their commas are not read as CSV separators.
- The import preview replaces the destructive remove buttons with reversible checkboxes per group and per player. Unchecked rows stay visible (dimmed, struck through) and can be re-checked before importing; unchecking a group excludes the group and its players.
- When groups were detected, a "Players only (ignore groups)" toggle imports all checked players without creating or assigning groups, which suits WhatsApp lists that all come from the same chat group. Labels are available in all 11 languages.

## Smart photo compression to about 300 KB (v0.13.3)

- After testing v0.13.2, the organizer noticed that one test photo had already been saved at low quality, and asked for a target size that loads quickly on the web while keeping good quality. The chosen target is about 300 KB per photo at up to 1600 px on the longest edge (soft bound 350 KB).
- Sources up to 300 KB take a gentle path: they keep their resolution up to 1600 px and are encoded as WebP at quality 0.92, stepping down through 0.88, 0.84 and 0.80 only while the result exceeds 350 KB. The canvas re-encode still removes the original EXIF data and keeps the WebP-only upload contract.
- Larger sources start at 1600 px with qualities 0.82, 0.76, 0.70 and 0.64 and stop at the first result of at most 350 KB. If none fits, 1280 px is tried at 0.76, 0.70 and 0.64. If still nothing reaches 350 KB, the smallest result is kept.
- The upload limit returns from 10 MB to 5 MB on both client (`MAX_UPLOAD_BYTES`) and backend (`MAX_PHOTO_BYTES`). If the smallest result is still above 5 MB, last-resort qualities 0.6 and 0.5 are tried; if it is still above 5 MB, the upload is rejected with `compressed_too_large`.
- `MAX_PHOTO_EDGE` in `functions/lib/photos.ts` returns from 4096 to 1600, in sync with `MAX_EDGE` in `src/photos/compress.ts`. URL, MIME, auth and rate-limit checks are unchanged.
- The gallery, compression, system status and "too large after compression" hints in all 11 languages describe the new target.

## Near-original tournament photo quality (v0.13.2)

- After v0.13.1 the organizer found the photos better but wanted still higher quality. `src/photos/compress.ts` now keeps up to 4096 px on the longest edge (previously 2048 px) and encodes WebP at quality 0.95 (previously 0.90), with `imageSmoothingQuality = 'high'` for any downscaling.
- Standard 12 MP phone photos (for example 4032 x 3024 or 4000 x 3000) are no longer downscaled. 24 MP or 48 MP photos are scaled to 4096 px on the longest edge.
- The upload limit rises from 5 MB to 10 MB on both client (`MAX_UPLOAD_BYTES`) and backend (`MAX_PHOTO_BYTES`), matching the 10 MB per-image limit of Cloudinary Free. If the encoded photo exceeds 10 MB, the quality steps down through 0.92, 0.88, 0.84 and 0.78 and stops at the first step that fits.
- The backend accepts the larger photos: `MAX_PHOTO_EDGE` in `functions/lib/photos.ts` is 4096 (previously 2048).
- Display: gallery thumbnails and the manage page crop previews with CSS `object-fit: cover`, and the lightbox scales the image to fit the screen. All of them load the stored Cloudinary original without transformations, so the stored photo itself is not degraded and opening or saving the image URL gives the full stored quality.
- Trade-off: photos are larger (about 3.5 to 5.5 MB for typical 12 MP photos), so uploads and gallery loading use more mobile data, and 10 GB of Cloudinary storage holds roughly 2,000 photos instead of several thousand.

## Higher tournament photo quality (v0.13.1)

- Tournament photos reported as looking too compressed are now kept sharper: `src/photos/compress.ts` scales to at most 2048 px on the longest edge (previously 1600 px) and encodes WebP at quality 0.90 (previously 0.78).
- Before `drawImage`, the canvas uses `imageSmoothingEnabled = true` and `imageSmoothingQuality = 'high'` for crisper downscaling.
- If the encoded photo exceeds the 5 MB upload limit, the quality steps down through 0.84, 0.78 and 0.72 and stops at the first step that fits (previously a single drop to 0.6). If even 0.72 is too large, the upload is rejected as before.
- The backend accepts the larger photos: `MAX_PHOTO_EDGE` in `functions/lib/photos.ts` is 2048 (previously 1920). Gallery thumbnails and the lightbox show the stored Cloudinary original without extra transformations, so display does not reduce quality further.
- Photos already uploaded keep their stored 1600 px / 0.78 versions; only new uploads use the higher quality.

## Unified Gripo roster import (v0.13.0)

- **Placement:** A single import card (`src/ui/GripoImportCard.tsx`) sits directly before the manual group definition section in Setup, replacing the duplicate player-only scan button inside `PlayerBoard`.
- **Formats (100% client-side, zero server calls, zero CSP changes):**
  - **CSV / TSV:** Pure TypeScript RFC 4180 parser in `src/lib/gripoImport.ts` supporting comma, semicolon, or tab delimiters, UTF-8 BOM stripping, header-based `Group / Player` tables (including multi-player columns), and multi-column group-per-column matrices.
  - **Excel (`.xlsx`):** Lazily loaded via `import('read-excel-file/universal-single-thread')` only when an `.xlsx` file is selected (no blob workers, full `worker-src 'self'` compliance). Legacy binary `.xls` (OLE2/BIFF8) files are rejected with a clear localized message asking the organizer to export as `.xlsx` or `.csv`.
  - **Copy & Paste & Screenshot OCR:** Parses sectioned Gripo/WhatsApp lists, numbered/bulleted lists, and plain player lists. Screenshot OCR reuses the existing same-origin `src/lib/ocr/recognize.ts` setup (`/tesseract/*`, `sw.js` cache) and lets the organizer edit the extracted text before applying.
- **Safety & preview:** Enforces strict size and cardinality caps (1 MB text, 2 MB `.xlsx`, 10 MB image, 500 rows, 30 columns, 24 groups, 256 players, 80-char names), strips control/formula characters, rejects prototype-pollution keys, and always requires confirmation in an editable preview (Merge vs. Replace) before mutating the draft.

## Optional groups on the tournament flyer (v0.12.1)

- When the tournament has active groups, the tournament flyer card shows a "Show groups on flyer" checkbox directly below the template picker. It is unchecked by default, because most flyers look calmer without the group list; the organizer decides whether the groups appear.
- While the checkbox is off, the flyer generator receives an empty group list, so none of the four templates (Stadium, Torneio, Sunset, Night Court) draws the groups heading or the colored group badges. The date, time and format blocks are then spaced evenly in the area above the QR card. While it is on, the colored group badges are drawn exactly as in v0.12.0.
- The checkbox is hidden when the tournament has no active groups, because there is nothing to show. The choice lives only in the current session and is not stored.
- Court background photos are cached only after a successful load, so a temporary loading failure can recover on the next render.

## Import recall, group colors and import title (v0.13.5)

- Player lines may be decorated with emojis (before or after the name, including regional-indicator flags and keycap numbers), bullets, numbering with or without spaces, parenthetical status notes and, in OCR text, a trailing message time. The parser removes these decorations first and then decides whether the remaining text is a player name or chat noise. Only lines that are empty after removing decorations, or that are chat prose, greetings, questions, timestamps or WhatsApp UI chrome, are skipped. The guiding rule is recall: suggesting an extra name that can be unchecked is acceptable, dropping a real player is not.
- Group headings tolerate trailing punctuation such as ".". A heading of the form "Nível <category>" or "Categoria <category>" is normalized to the category name ("Intermediário"), while non-category levels such as "Nível 2" keep their name.
- Group palette order (client and server allowlists): emerald, sky, violet, amber, rose, cyan, lime, coral, indigo, teal, fuchsia, gold (displayed as orange `#FD7E14`), slate, red. Stored palette ids are unchanged, so saved group colors remain valid.
- The import card title is "Importar Gripo / WhatsApp" in all 11 languages.

## Mobile layout polish for Setup groups and long group names (v0.13.6)

- Below `480 px` viewport width, player reassignment rows in `GroupDeactivateDialog` stack vertically so each target `<select>` spans the full dialog width, keeping `"Nenhum grupo"` (`pt-BR`) and all other 10 language labels fully visible at `320 px` and `390 px` without changing the desktop layout or single-row Setup group controls.
- Group filter pills (`.pp-pill`), colored group badges (`.pp-group-badge`), and their flex headers across Setup, PlayerBoard, live view, standings, and Club TV mode constrain width cleanly with ellipsis or `overflow-wrap: anywhere` and `title` tooltips so long group names (45+ characters, including unbroken words) never cause horizontal page overflow.

## Winner archive, Gripo reserves, photo thumbnails & flyer QR quiet zone (v0.13.7)

- **Winner archive in the tournament overview (`#117`):** Consistent with section 2 ("Spectators: No overall list, only the direct link"), the winner archive stays inside the authenticated/local **Tournament Overview** (`Turniere` / `Torneios`) rather than exposing an unauthenticated public club index. Server-side `GET /api/tournaments` enforces `WHERE is_test = 0` and private-test ownership before attaching top-3 podium summaries via `src/lib/podium.ts` (zero D1 schema migrations, honoring voided matches, substitutions, and knockout finals). Completed/archived cards show fixed-team or colored per-group podiums, a **`🏆 Winners`** filter pill, and a direct **`↗ Results page`** link to `/t/<slug>` (preserving `#key=...` only for the creator's own private test tournaments). Older completed rows without matches degrade gracefully.
- **Unchecked `Suplentes` / `Reservas` section in Gripo / WhatsApp import (`#113`):** Entries under reserve / waiting-list headings (`Suplentes`, `Reservas`, `Lista de espera`, `Warteliste`, `Waitlist`, etc.) are routed into `ParsedRoster.reserves` across pasted text, OCR, CSV, and `.xlsx` until the next real group heading and rendered in a separate dashed section unchecked by default in `src/ui/GripoImportCard.tsx`.
- **Lighter `400×300` Cloudinary thumbnails (`#111`):** `photoThumbnailUrl()` in `src/lib/photoApi.ts` inserts `c_fill,w_400,h_300,f_auto,q_auto` into validated `https://res.cloudinary.com/.../image/upload/...` URLs (rejecting traversal/non-Cloudinary inputs before URL normalization) for `PhotoGallery` and `PhotoManagePage` grids with a one-time `onError` fallback to `photo.url`, keeping full WebP resolution in the lightbox. Within Cloudinary Free Tier's 25 rolling 30-day credits (1 credit = 1,000 unique transformations or 1 GB bandwidth/storage), cached thumbnail hits cost 0 extra transformations and cut grid bandwidth dramatically.
- **4-module QR quiet zone on pro flyer templates (`#109`):** `drawQr` in `src/lib/flyerGenerator.ts` and all four pro templates in `src/lib/flyerTemplates.ts` enforce at least a 4-module white quiet zone around QR codes for reliable scanning on full posters.

## Super Mexicano variant (v0.13.8)

- **Selection & live switching:** Super Mexicano (`super_mexicano`, persisted as pairing mode `mexicano_super_mexicano`, with group court priorities persisted via expand-only `migrations/0010_group_court_priorities.sql`) is available in Setup and in the live Mexicano variant switcher alongside Classic, Partner Rotation, Swiss Mix, Rating Elo, Super 8, and Rei da Quadra.
- **Pairing logic:** Uses Classic Mexicano ranked pairing (`planRankedMexicano`): after each round the top 4 players play on the round's top court (`#1 + #4 vs. #2 + #3`), ranks 5–8 on the 2nd court, and so on.
- **Deterministic top-court win bonus:** Whenever at least 2 courts are scheduled in the same `(groupId, roundNumber)` (ordered by optional group `courtPriorities` and court setup priority):
  - Each winner on the round's **top court (rank 1)** receives **`+2` bonus points**.
  - Each winner on the round's **2nd court (rank 2)** receives **`+1` bonus point**.
  - Lower courts (rank 3+) receive **`+0`**.
  - **Draws, voided matches, bye compensation, and 1-court rounds/groups** always earn **`0` bonus**. With only 1 court open, Super Mexicano behaves identically to Classic Mexicano and displays a clear 1-court hint in Setup and Live mode.
- **Standings, tie-breaks & transparency:** Total points equal `realPoints + bonus + compensation`. Score difference (`+/−`) stays pure match difference so ties on total points are broken fairly by match margin and wins. Past score corrections, voids/restores, and player substitutions update bonuses immediately. `StandingsTable` (organizer live & spectator `/t/:slug`) and `TvScreen` (16:9 Club TV) show a dedicated `Bonus` column and rule note, top-court match headers show `⭐ +2` / `⭐ +1` badges, and both `InfoDialogs` and `"How we play here"` explain the variant in all 11 languages.

## Shareable 9:16 podium / results graphic (v0.13.9)

- **Availability & spectator decision:** The collapsible **Share results (9:16 Story)** card (`src/ui/ResultsShareCard.tsx`) appears exclusively on finished tournaments (`phase === 'finished'`) right below the podium card. Both organizers and spectators on finished public `/t/<slug>` links may download or share the PNG — it uses only public read-only data already displayed on screen, performs zero uploads or tracking, and never writes to `localStorage` or IndexedDB in spectator mode.
- **Privacy on private/test tournaments:** Private test tournaments remain inaccessible (`404`) to unauthorized viewers. Even for the creator viewing their own private test tournament, the optional QR code / link toggle is disabled so `#key=...` secrets are never accidentally printed onto a shareable Story image.
- **1080 × 1920 Canvas design & parity:** `src/lib/resultsGraphic.ts` reuses the 4 club templates (`Stadium`, `Torneio`, `Sunset`, `Night Court`), court photos, club emblem, group color palette, and the live standings engine (`computeStandings` / `computeTeamStandings`), ensuring exact parity with the live podium including fixed teams, grouped tournaments, voided matches, player substitutions, and knockout finals. QR codes enforce a 4-module quiet zone (`RESULTS_QR_QUIET_MODULES = 4`) and strict `http(s)://` validation.
- **Download & Share:** Produces `parahyba-padel-<slug>-results.png` (`1080 × 1920`). The Share button is shown only when `navigator.share` and `navigator.canShare({ files })` support file sharing.

## Hardened .xlsx import and prototype-safe headings (v0.13.10)

- Before `read-excel-file` decompresses an uploaded `.xlsx` file, `src/lib/gripoImport.ts` (`validateXlsxZipArchive`) inspects the ZIP End Of Central Directory, Central Directory entries, and local file headers without decompressing any payload. Archives are rejected with `invalid_xlsx` when the declared total uncompressed size exceeds 20 MB, any single entry exceeds 10 MB, the archive has more than 256 entries, or the archive is malformed, truncated, encrypted, multi-disk, uses ZIP64, contains overlapping local payloads, or declares inconsistent local vs. central-directory sizes.
- `canonicalGroupHeading()` uses a prototype-safe `ReadonlyMap` lookup for built-in category names (`CANONICAL_CATEGORY_NAMES`), so headings such as "Nível constructor", "Categoria __proto__", and "Level toString" keep their literal text and never resolve inherited `Object.prototype` properties.

## Setup team-pairing tool and Team Mexicano (v0.13.13)

- **Interactive Setup team-pairing tool (`#112`):** Whenever fixed two-player teams are active in Setup (**Team Americano** or **Team Mexicano**), `src/ui/TeamPairingTool.tsx` renders directly below `PlayerBoard` (per active group when grouped, or for the full open list). Because fixed teams are represented by consecutive pairs in player order `(1+2, 3+4, …)` with zero D1 schema changes, all pairing edits stay immediately synchronized with `PlayerBoard` `T1`/`T2` badges, Team Americano previews, engine creation, spectator `/t/:slug`, and Club TV `/tv/:slug`:
  - **Tap-to-pair / swap (`pairOrSwapTeamPlayers`):** Tap player A, then tap player B in the same group to pair them via one symmetric swap in list order (also works with a trailing unpaired odd player).
  - **Random pairs (`shuffleTeamPairs`):** Shuffles players within a group (leaving other groups untouched) to generate fresh fixed pairs.
  - **Reset order (`restoreTeamOrder`):** Restores the pre-edit player order captured before pairing-tool edits (keeping any newly added players at the end). Leaving the tool untouched preserves the default `(1+2, 3+4, …)` order.
- **Team Mexicano pairing rule (`planTeamMexicano`, persisted as `mexicano_team`):**
  - Fixed two-player pairs stay together for the entire tournament (including `🎲` random rounds, player substitutions, presence toggles, and group moves); odd player counts are rejected on creation and live switch.
  - Standings are computed per team (`computeTeamStandings`) with automatic bye compensation (`byeCompensationPoints`) when resting teams occur, and `0` bonus points.
  - In each round, if more teams exist than available court spots, teams with fewer played matches are scheduled first (tie-broken by team standings). Scheduled teams are sorted by team standings and paired `#1 vs. #2` on Court 1, `#3 vs. #4` on Court 2, etc. When 2+ courts play in a round, adjacent `#2` and `#3` swap (`#1 vs. #3` and `#2 vs. #4`) whenever that strictly lowers repeat/back-to-back opponent penalty.
  - `GET /api/t/:slug` (`functions/lib/publicTournament.ts`) loads players with `ORDER BY rowid ASC` so non-alphabetical configured pairs match identically across organizer, spectator, Club TV, Winner Archive, and 9:16 Results Graphic.

## 3D-depth flyer and results templates (v0.13.14)

- **Seven total poster templates (`FLYER_TEMPLATE_IDS`):** Alongside `classic` (*Stadium*), `angled` (*Torneio*), `court` (*Sunset*), and `coastal` (*Night Court*), both the tournament flyer (`src/lib/flyerTemplates.ts`, `src/ui/FlyerGeneratorCard.tsx`) and the 9:16 results graphic (`src/lib/resultsGraphic.ts`, `src/ui/ResultsShareCard.tsx`) offer three 3D-depth templates backed by `1080 × 1920` same-origin WebP court backgrounds and matching 3D-perspective offline fallbacks:
  - `arena3d` (**Arena 3D**, `/flyer-bg/arena3d.webp`): floodlit indoor arena with chamfered beveled glass hero stage, 8-step extruded typography, and corner-bracketed 3D QR showcase card.
  - `grandslam` (**Grand Slam**, `/flyer-bg/grandslam.webp`): golden championship stadium with double-bezel obsidian-and-gold hero crest, 9-step brushed-gold extruded title, and overlapping Z-depth date/info plaques.
  - `palmcourt` (**Palm Court**, `/flyer-bg/palmcourt.webp`): coastal twilight court with foreground palm silhouettes, open-air 3D extruded typography, glowing turquoise-to-coral accent bar, and frosted-teal 3D glass cards.
- All three preserve the shared `QR_TOP = 1120` / `FOOTER_Y = 1458` layout contract so the lower court and padel ball remain unobstructed and future below-footer blocks stay collision-free.
- **Optional custom multi-line flyer text (`v0.13.15`):** `FlyerGeneratorCard` offers a multi-line `<textarea>` (up to 240 characters, sanitized via `sanitizeFlyerNote()` while preserving explicit line breaks). All seven templates render non-empty notes via `maybePushCustomNoteBlock()` in their own visual style (frosted glass, orange accent bar, editorial side rules, or 3D bevel plaques) inside the `stackBlocks()` middle budget above `CONTENT_BOTTOM`.

## Club and tournament sponsors (v0.13.16)

- **Schema & deployment (`migrations/0011_sponsors.sql`):** Expand-only `sponsors` (`scope IN ('club', 'tournament')`) and `tournament_sponsor_visibility` tables store Cloudinary WebP logo metadata, plain-text name/tagline, optional `https://` link, display order, and per-tournament overrides. `GET /api/t/:slug` gracefully returns `[]` if migration `0011` has not yet been applied.
- **Security & isolation:** Club-wide sponsor writes require an admin session; tournament-specific sponsors and per-tournament visibility follow `canManagePhotos` / `requireManager` with same-origin checks, rate limits, and `401` before tournament lookup. Links reuse `validateLivestreamUrl` (`https://` only, no credentials, no control chars); logos accept only JPEG/PNG/WebP re-encoded to WebP via canvas (`prepareSponsorLogo`) and signed Cloudinary upload under `parahyba-padel/sponsors/` (no SVG, no external image URLs, CSP unchanged).
- **Non-intrusive placements:** Quiet bottom `SponsorBar` in normal flow on `/t/:slug` (pre-start, live, finished); narrow fixed `TvSponsorFooter` with 18s rotation (disabled under `prefers-reduced-motion`) and local `qrEncode` QR code in TV mode; automatic `«Patrocínio / Apoio»` row below `FOOTER_Y` on all seven flyer templates (with an opt-out toggle in `FlyerGeneratorCard`). When no sponsor is active, nothing sponsor-related is rendered anywhere.

## Players in several groups (v0.13.19)

- In tournament setup, the player menu "Groups for «Name»" is a multi-select. Each group is a toggle; the person's current groups start active. "Apply" commits, "Cancel" and the close button discard. At least one group must stay selected.
- Data model: one player record per group membership. Additional memberships are linked records named like the original with id `<rootId>__mg<n>`. The person identity is the root id, so renames, substitutions and duplicate-person checks apply to all entries. Imports (OCR, CSV, Gripo) still skip repeated names, so extra memberships are added through this dialog.
- Rule (a), hard: a person is never in two unfinished matches at the same time, anywhere. Checked when a group round is generated or recalculated, on every substitution (also server-side: publishing a live snapshot where one person has unfinished matches in two different groups is rejected with 409), when a finished or annulled match is reopened (refused with a translated reason), and after live group moves and late-arrival / re-enable changes.
- Rule (b), rest: a group round is only started when, for a person whose last played match was in another group, at least one other actually played match (not involving that person) has finished afterwards in the live completion order (`matches.finish_seq`). An annulled match that was never played does not count. Legacy fallback: finished matches without `finish_seq` count as finished before every match that has one; if no finished match has a sequence number, the rest counts as done when at least one other played match exists. Otherwise the round is deferred and the organizer sees a hint. Within the same group the normal round order applies.
- Override: there is no automatic stall exception. When a round or substitution is held back only by the rest rule and nothing else can progress, the organizer sees a translated explanation and can confirm "Start anyway" or "Substitute anyway" after a warning. The override never bypasses rule (a). Each override is logged durably with who, when, the round or matches and the person (`tournaments.multi_group_overrides`), and shown to the organizer on the Live screen. Only authenticated organizers can publish; the server attributes new entries to the authenticated actor.
- Limitation: the rest rule holds back the whole next round of a group, not a single match.
- Removing a linked entry in setup only removes that group membership. Live group moves keep the existing rules and refuse a target group that already has the same person.

