import {
  BulletList,
  Callout,
  CodeBlock,
  Grid,
  Page,
  Properties,
  Rows,
  Section,
  Steps,
  Table,
  Text,
} from "grok/canvas";

const BACKEND_ROWS = [
  [
    "Cloudflare Pages + Workers + D1",
    "5 GB DB (500 MB/DB), 5 Mio. Reads/Tag, 100k Writes/Tag, 100k Requests/Tag, unbegrenzter Static-Traffic",
    { text: "Nein", tone: "success" as const },
    { text: "Nie (immer online)", tone: "success" as const },
    "Ideal für App, API und Turnierdaten",
  ],
  [
    "Cloudinary Free (Fotos)",
    "25 Credits/Monat (z. B. 10 GB Speicher + 15 GB Traffic oder 25.000 Transformationen)",
    { text: "Nein", tone: "success" as const },
    { text: "Nie (CDN aktiv)", tone: "success" as const },
    "Ideal für WebP-Turnierfotos (150 bis 250 KB)",
  ],
  [
    "Cloudflare R2 (Fotos)",
    "10 GB Speicher/Monat, 0 USD Egress, 1 Mio. Class-A und 10 Mio. Class-B Ops",
    { text: "Ja (Karte Pflicht)", tone: "danger" as const },
    { text: "Nie", tone: "success" as const },
    "Nur sinnvoll, wenn Zahlungsmittel hinterlegt wird",
  ],
  [
    "Supabase Free",
    "500 MB Postgres, 1 GB Storage, 5 GB Egress/Monat",
    { text: "Nein", tone: "success" as const },
    { text: "Pause nach 7 Tagen Inaktivität", tone: "danger" as const },
    "Riskant für später geöffnete Resultat-Links",
  ],
  [
    "Firebase Spark Plan",
    "Firestore gratis (1 GB, 50k Reads/Tag), Hosting 10 GB/Monat",
    { text: "Für Storage: Ja (Blaze)", tone: "danger" as const },
    { text: "Nie", tone: "success" as const },
    "Cloud Storage seit Ende 2024 nicht mehr im Gratisplan",
  ],
  [
    "Turso / Neon / PocketBase",
    "Turso/Neon: Gratis-DB ohne Hosting; PocketBase: braucht eigenen Server/VPS",
    { text: "Nein (bei VPS teils ja)", tone: "warning" as const },
    "Teils Cold-Starts / Autosuspend",
    "Kein Vorteil gegenüber Cloudflare All-in-one",
  ],
];

const FORMAT_ROWS = [
  [
    "Americano",
    "Feste Rotation: Jeder spielt einmal mit jedem anderen als Partner.",
    "Ideal bei 4, 8, 12, 16, 20 oder 24 Spielern (1 bis 6 Plätze); ungerade Zahlen mit fairen Pausen möglich.",
    "Gesellige Club-Turniere, ähnliches Spielniveau pro Gruppe.",
  ],
  [
    "Mexicano",
    "Dynamisch nach jeder Runde: Rangliste bestimmt neue Paarungen (z. B. 1+4 gegen 2+3 auf Quadra 1). Der Organisator kann jederzeit einzelne Random-Runden zwischendurch einfügen.",
    "Beliebige Anzahl ab 4 Spielern; starke Spieler rücken auf die oberen Plätze vor.",
    "Gemischte Niveaus, möglichst ausgeglichene und spannende Matches.",
  ],
  [
    "Super Mexicano (Optional Phase 2)",
    "Wie Mexicano, aber zusätzliche Bonuspunkte für Siege auf den oberen Plätzen.",
    "Wie Mexicano (ab 8 Spielern / 2 Plätzen sinnvoll).",
    "Kompetitive Ranglisten-Abende mit extra Dynamik.",
  ],
  [
    "Team Americano / Mix (Optional Phase 2)",
    "Feste Zweierteams spielen jeder gegen jeden (oder gemischte Doppel).",
    "Gerade Teamzahl (4, 6, 8 Teams).",
    "Vereinsmeisterschaften oder Mixed-Events.",
  ],
];

const SQL_SCHEMA = `-- Cloudflare D1 (SQLite) - Kernmodell für Parahyba Padel
CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,          -- Öffentlicher Kurzlink: /t/torneio-19-12
  created_by TEXT,                    -- organizer_id (bzw. Name) des Organisators, der das Turnier erstellt hat; 'super_admin' bei Patrick
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  format TEXT NOT NULL,               -- 'americano' | 'mexicano'
  score_unit TEXT NOT NULL DEFAULT 'games',   -- 'games' (Standard) | 'points'
  score_mode TEXT NOT NULL DEFAULT 'total',   -- 'total' (Gesamtanzahl) | 'target' (Gewinnzahl bis X)
  target_value INTEGER NOT NULL DEFAULT 6,    -- frei wählbar, 1 bis 99
  start_time TEXT,
  end_time TEXT,                              -- optional
  min_players INTEGER,                        -- optional, mindestens 4 für Doppel-Spiele
  max_players INTEGER,                        -- optional, Obergrenze der Spielerzahl
  status TEXT NOT NULL DEFAULT 'draft',
  version INTEGER NOT NULL DEFAULT 1, -- Für sparsames TV-Auto-Refresh (ETag)
  revision INTEGER NOT NULL DEFAULT 0, -- Fortlaufende Revision des Organisators (Organizer-wins beim Sync)
  created_at TEXT NOT NULL,
  is_test INTEGER NOT NULL DEFAULT 0   -- 1 = Test-Turnier des Super-Admins, für Club und Zuschauer unsichtbar
);

CREATE INDEX idx_tournaments_is_test ON tournaments (is_test);

-- Serverseitige Filterung im Cloudflare Worker:
-- Organisator und Zuschauer (Listen, öffentlicher Link, TV, Fotos, Sync):
--   SELECT * FROM tournaments WHERE is_test = 0 AND slug = ?;
-- Super-Admin (Gesamtübersicht, alle Turniere):
--   SELECT * FROM tournaments ORDER BY event_date DESC;
-- Löschen eines Test-Turniers (nur Super-Admin), danach Test-Fotos bei Cloudinary entfernen:
--   DELETE FROM tournaments WHERE id = ? AND is_test = 1;

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  name TEXT NOT NULL,                 -- z. B. Iniciante, Intermediário, Avançado
  court_count INTEGER NOT NULL DEFAULT 2
);

CREATE TABLE courts (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  position INTEGER NOT NULL,          -- Reihenfolge
  name TEXT NOT NULL,                 -- Name, Nummer oder beides, z. B. 'Quadra 2 (Central)'
  livestream_url TEXT                 -- optional, nur https:// erlaubt (z. B. YouTube Live, Instagram, Club-Kamera)
);

-- players.group_id ist NULL, wenn das Turnier offen ohne Gruppen gespielt wird.
-- Nachgemeldete Spieler erhalten joined_from_round und spielen ab der nächsten Runde mit.

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

-- Eine Zeile pro Runde und Gruppe. pairing_mode haelt fest, wie die Paarungen entstanden sind.
CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  group_id TEXT,                             -- NULL bei offenem Turnier ohne Gruppen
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
  revision INTEGER NOT NULL DEFAULT 0,      -- Revision pro Spiel (gleichzeitiges Eintragen mehrerer Organisatoren)
  updated_at TEXT,                          -- Zeitpunkt der letzten Änderung
  updated_by TEXT                           -- organizer_id (bzw. Name) des Organisators, der zuletzt eingetragen hat
);

-- Organisatoren pro Turnier (Stand 24.12.2026): Haupt-Organisator (owner) und Co-Organisatoren (co_organizer).
-- Zugang über einen persönlichen Einmal-Link statt des früher geplanten E-Mail-PIN. Keine Pflicht-E-Mail.
CREATE TABLE tournament_organizers (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  display_name TEXT NOT NULL,                -- Name, unter dem der Zugang in der Liste steht
  email TEXT,                                -- optional, nur Notiz/Kontakt, kein Login
  role TEXT NOT NULL DEFAULT 'co_organizer', -- 'owner' | 'co_organizer'
  session_version INTEGER NOT NULL DEFAULT 1, -- Erhöhen macht alle aktiven Sitzungen dieser Person sofort ungültig
  created_at TEXT NOT NULL,
  activated_at TEXT,                         -- erste erfolgreiche Aktivierung eines Einmal-Links
  revoked_at TEXT                            -- gesetzt = Zugang widerrufen
);

CREATE INDEX idx_tournament_organizers_tournament ON tournament_organizers (tournament_id);

-- Persönliche Einmal-Links und Einmal-QR-Codes. In D1 liegt nur der SHA-256-Hash mit Salt, nie der Klartext.
CREATE TABLE tournament_invites (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  organizer_id TEXT NOT NULL REFERENCES tournament_organizers (id),
  token_hash TEXT NOT NULL UNIQUE,           -- SHA-256 aus Salt + Token
  token_salt TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'link',      -- 'link' (WhatsApp/E-Mail, 24 h) | 'qr' (vor Ort, 15 min)
  expires_at TEXT NOT NULL,
  used_at TEXT,                              -- gesetzt = einmal eingelöst, danach dauerhaft ungültig
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

-- Atomare Einlösung erst beim Tippen auf «Zugang aktivieren» (POST, Token im Body, nie im GET):
-- UPDATE tournament_invites
--    SET used_at = ?
--  WHERE token_hash = ?
--    AND used_at IS NULL
--    AND revoked_at IS NULL
--    AND expires_at > ?
--    AND organizer_id IN (SELECT id FROM tournament_organizers WHERE revoked_at IS NULL)
--    AND tournament_id IN (SELECT id FROM tournaments WHERE is_test = 0);
-- Nur bei genau 1 geänderter Zeile (changes = 1) wird die Aktivierung akzeptiert.
-- Organisator-Sitzungen gelten nur für Club-Turniere (is_test = 0).

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  cloudinary_url TEXT NOT NULL,
  caption TEXT,
  captured_at TEXT,                          -- Aufnahmedatum aus EXIF DateTimeOriginal, vor der Kompression ausgelesen
  gps_lat REAL,                              -- GPS-Breite aus EXIF, 5 Nachkommastellen
  gps_lng REAL,                              -- GPS-Länge aus EXIF, 5 Nachkommastellen
  camera_model TEXT,                         -- optional: Kamera/Handy aus EXIF Make/Model
  show_gps_public INTEGER NOT NULL DEFAULT 0, -- 0 = GPS für Zuschauer verborgen (Standard)
  created_at TEXT NOT NULL
);`;

export default function App() {
  return (
    <Page
      title="Parahyba Padel: Konzept und Gratis-Architektur"
      summary="Vollständiges Konzept für die eigene kostenlose Padel-Turnier-Webapp (Americano und Mexicano) mit drei Rollen (Zuschauer, Organisator und Super-Admin mit isolierten Test-Turnieren) und Zugang per persönlichem Einmal-Link (Stand 24.12.2026), Club-TV-Ansicht, Foto-Galerie und 100-%-Gratis-Backend ohne Kreditkarte."
      width="wide"
      palette={["#051338", "#F78812", "#D8F028"]}
      sources={[
        "americano-padel.com (Regeln, Mexicano, Club-Funktionen)",
        "gripo.com.br (Club-Management und Datenexport)",
        "Cloudflare D1 / R2 Docs, Cloudinary Billing Docs, Supabase Docs, Firebase Storage FAQ (Stand Ende 2026)",
      ]}
    >
      <Section heading="1. Überblick, Name und Sprachen">
        <Text>
          Das Projekt heisst exakt wie auf beiden Flyern <strong>Parahyba Padel</strong> (vorgeschlagener GitHub-Repository-Name: <strong>Parahyba-Padel</strong>). Ziel ist eine schnelle, werbefreie Webapp für Tagesturniere im Club in João Pessoa, die ohne Abo-Kosten auskommt und alle zentralen Funktionen von kostenpflichtigen Diensten wie americano-padel.com selbst abdeckt.
        </Text>
        <Properties
          items={[
            { label: "Projektname", value: "Parahyba Padel (GitHub-Repo: Parahyba-Padel)" },
            { label: "Sprachen in der App", value: "Zweisprachig: Brasilianisches Portugiesisch (PT-BR) und Deutsch, mit Sprach-Dropdown im App-Header (im Klick-Prototyp umgesetzt, Start auf Deutsch). Das Dropdown zeigt nur Flagge und Kürzel der gewählten Sprache (z. B. «🇩🇪 DE ▾») und öffnet ein kompaktes, am Button verankertes Menü mit «🇩🇪 DE · Deutsch», «🇧🇷 PT · Português» sowie «🇬🇧 EN · English (bald)» und «🇪🇸 ES · Español (bald)» als deaktivierte Vorschau, damit später weitere Sprachen dazukommen können, ohne Platz zu brauchen" },
            { label: "Sprache im GitHub-Repo", value: "Alles im Repo auf Englisch (Code, Kommentare, Issues, README, ARCHITECTURE, STATUS)" },
            { label: "Kostenregel", value: "Strikte 0-CHF/0-USD-Architektur ohne hinterlegte Kreditkarte" },
          ]}
        />
      </Section>

      <Section heading="2. Drei Benutzergruppen und ihre Ansichten">
        <Text>
          Die Anwendung hat drei Schichten: Spieler und Zuschauer lesen nur, der Organisator von Parahyba Padel verwaltet die echten Club-Turniere, und der Super-Admin (Patrick) betreibt und testet die App direkt in Produktion. So kann der öffentliche Link gefahrlos in WhatsApp-Gruppen geteilt und auf einem Club-Fernseher angezeigt werden, während Testdaten für den Club unsichtbar bleiben.
        </Text>
        <Table
          columns={["Schicht", "Anmeldung", "Sieht", "Darf"]}
          rows={[
            [
              "1. Spieler / Zuschauer",
              "Nicht eingeloggt, öffentlicher Link",
              "Nur echte Club-Turniere (is_test = 0): Live-Tabelle, Runden, Fotos, TV-Ansicht",
              "Nur lesen, nichts verändern",
            ],
            [
              "2. Organisator (Parahyba Padel, Club-Admin)",
              "Persönlicher Einmal-Link (oder Einmal-QR-Code vor Ort) vom Super-Admin bzw. vom Haupt-Organisator, selbst per WhatsApp oder E-Mail geteilt; danach bleibt dieses Gerät für genau dieses Turnier als Organisator angemeldet (auch Co-Organisatoren)",
              "Nur echte Club-Turniere (is_test = 0), niemals Test-Turniere",
              "Turniere anlegen, Spieler erfassen, Resultate eintragen, Runden erzeugen, Fotos hochladen",
            ],
            [
              "3. Super-Admin (Patrick)",
              "Eigener Super-Admin-Zugang mit separatem Secret, unabhängig von den Einmal-Links des Clubs",
              "Gesamtübersicht über alle Turniere: Club-Turniere und Test-Turniere (is_test = 1)",
              "Alles, was Organisator und Zuschauer können, plus jedes Turnier öffnen, ändern oder löschen und isolierte Test-Turniere anlegen",
            ],
          ]}
        />
        <Grid columns={2}>
          <Rows
            rows={[
              {
                lead: "Organisator",
                title: "Persönlicher Einmal-Link statt PIN und Mail-Server",
                detail: "Kein Benutzerkonto, kein Passwort, kein PIN und kein Mail-Server: Der Haupt-Organisator bekommt vom Super-Admin einen persönlichen Einmal-Link (optional einen Einmal-QR-Code vor Ort) und erstellt für seine Co-Organisatoren eigene Einmal-Links. Geteilt wird der Link direkt über die eigene WhatsApp- oder E-Mail-App. Der normale Turnier-Link (/t/<slug>) bleibt immer der Zuschauer-Link. Nach der zweistufigen Aktivierung stellt der Cloudflare Worker eine signierte Sitzung für genau dieses Turnier aus, und das Gerät bleibt dort als Organisator angemeldet. Alle Schreib-Endpunkte prüfen diese Sitzung serverseitig und lehnen widerrufene Zugänge sowie Test-Turniere (is_test = 1) ab. Details stehen in Abschnitt 2a.",
                status: { label: "Geschützt", tone: "warning" },
              },
              {
                lead: "Super-Admin",
                title: "Separater Zugang mit eigenem Secret",
                detail: "Patrick öffnet seinen eigenen Admin-Einstieg, zum Beispiel über einen dezenten Admin-Eintrag im Menü mit Secret-Passphrase oder über einen einmalig aktivierbaren Admin-Setup-Link. Der Worker vergleicht das Super-Admin-Secret mit einem separaten Wert, der als Cloudflare Secret hinterlegt ist, nie im Repo steht und nichts mit den Einmal-Links des Clubs zu tun hat. Danach erhält er eine eigene signierte Admin-Sitzung und verwaltet alle Turniere inklusive der isolierten Test-Turniere (is_test = 1). So kann ein Club-Zugang nie Super-Admin-Rechte bekommen, und ein Wechsel des einen Secrets berührt die anderen Zugänge nicht.",
                status: { label: "Super-Admin", tone: "warning" },
              },
            ]}
          />
          <Rows
            rows={[
              {
                lead: "Test-Isolation",
                title: "Test-Turniere bleiben für den Club unsichtbar",
                detail: "Jedes Turnier, das Patrick im Super-Admin-Modus zu Testzwecken anlegt, bekommt is_test = 1. Der Cloudflare Worker filtert alle Abfragen von Organisator und Zuschauern serverseitig mit WHERE is_test = 0: Übersichtslisten, öffentlicher Link, TV-Ansicht, Fotogalerie und Offline-Sync. Selbst wenn jemand den direkten Link eines Test-Turniers kennt, antwortet der Server für Club- und Zuschauer-Zugriffe mit «nicht gefunden». Nach dem Test löscht Patrick das Test-Turnier mit einem Klick, inklusive seiner Gruppen, Spieler, Spiele und Test-Fotos.",
                status: { label: "is_test = 1", tone: "success" },
              },
              {
                lead: "Geräte",
                title: "Responsiv: Handy, Desktop und Club-TV",
                detail: "Handy-First für schnelle Eingabe am Platz und WhatsApp-Links; Desktop für ruhige Vorbereitung, Foto-Upload und die Super-Admin-Übersicht; eigene 16:9-Monitor-Ansicht (/t/<slug>/tv) für den Bildschirm im Clubhaus.",
              },
              {
                lead: "Navigation",
                title: "Hamburger-Menü für Organisator und Super-Admin",
                detail: "Organisator und Super-Admin öffnen über das Hamburger-Menü (☰) im App-Header «Neues Turnier erfassen», «Turniere» (Tabelle aller laufenden und bereits gespielten Turniere, für den Organisator nur Club-Turniere, für den Super-Admin zusätzlich die isolierten Test-Turniere) sowie «App installieren» (auf den Homescreen). Seit Version 0.9.10 steht das aktuelle Turnier als Karte ganz oben im Menü; der frühere doppelte Eintrag «Aktuelles Turnier» entfällt. Seit Version 0.9.11 steht «TV-Modus» (PT: «Modo TV», Vollbild für Club-Monitor oder Beamer) direkt unter dieser Karte und nur, wenn es ein aktuelles Turnier gibt.",
              },
              {
                lead: "Zuschauer",
                title: "Keine Gesamtliste, nur der Direktlink",
                detail: "Nicht eingeloggte Zuschauer sehen das Hamburger-Menü (☰) mit «App installieren». Einen Organisator-Login gibt es dort nicht mehr, weil Organisatoren über ihren persönlichen Einmal-Link hereinkommen; nur der Super-Admin-Einstieg kann dezent erreichbar sein. Seit Version 0.9.11 stehen auch im Zuschauer-Menü die Karte des aktuellen Turniers und direkt darunter «TV-Modus» (PT: «Modo TV»), sofern es ein aktuelles Turnier gibt. Eine Turnier-Übersicht oder Admin-Menüpunkte sehen sie nicht, und die eigentliche Turnierseite bleibt komplett frei von Login-Buttons. Über den Direktlink landen sie direkt auf ihrem Turnier und sehen dort alle Spiele (laufend und abgeschlossen), die Live-Tabelle und Fotos. Hat ein Platz einen Livestream-Link, erscheint beim Platznamen ein kleiner Link «Livestream» (PT: «Ao vivo»), der den Stream in einem neuen Tab öffnet; ohne Link erscheint nichts. Eine kurze, aufklappbare Modus-Info erklärt, wie bei diesem Turnier gespielt wird (Americano mit fester Partner-Rotation oder Mexicano mit Paarung nach aktueller Rangliste).",
              },
              {
                lead: "Erfassung",
                title: "Datum und Zeiten für eintägige Turniere",
                detail: "Das Erfassungsformular ist auf eintägige Tagesturniere ausgelegt: Turniername, Datum mit nativer Kalender-Auswahl (input type=date), Startzeit mit Uhrzeit-Auswahl (input type=time) und optional eine Endzeit.",
              },
              {
                lead: "Co-Organisatoren",
                title: "Weitere Organisatoren per persönlichem Einmal-Link einladen",
                detail: "Beim Erstellen eines Turniers und auch nachträglich im laufenden Turniertag kann der Haupt-Organisator unter «Weitere Organisatoren» weitere Personen mit Namen eintragen (E-Mail optional, nur als Notiz). Für jede Person erzeugt die App einen persönlichen Einmal-Link und optional einen Einmal-QR-Code zum Scannen am Platz. Der Haupt-Organisator teilt ihn selbst per WhatsApp, über seine E-Mail-App oder durch Kopieren; die App verschickt nichts automatisch. Die eingeladene Person öffnet den Link, bestätigt «Zugang aktivieren» und ist danach auf genau diesem Gerät für genau dieses Turnier Organisator: Resultate eintragen, Spieler nachmelden, Fotos hochladen. Der Zugang lässt sich jederzeit widerrufen und gibt nie Zugriff auf Test-Turniere (is_test = 1).",
              },
              {
                lead: "Zählweise",
                title: "Games (Standard) oder Punkte, Gesamtanzahl oder Gewinnzahl",
                detail: "Einheit: Games (Standard in Brasilien und bei Parahyba Padel) oder Punkte. Modus: Gesamtanzahl (z. B. genau 6 Games oder 24 Punkte gesamt; im Turniertag ergänzt sich das Gegnerteam automatisch auf die Summe) oder Gewinnzahl / bis X (z. B. wer zuerst 4 oder 6 Games bzw. 16 Punkte erreicht; beide Teams werden unabhängig eingegeben, maximal bis zum Zielwert). Der Zielwert ist frei über ein Zahlenfeld (1 bis 99) wählbar, ohne feste Vorgaben.",
              },
              {
                lead: "Gruppen",
                title: "Optionale Gruppen, umbenennbar und frei erweiterbar",
                detail: "Die Gruppen Iniciante, Intermediário und Avançado lassen sich einzeln anhaken: keine, eine, mehrere oder alle. Ohne Auswahl ist es ein offenes Turnier (alle in einem Topf), wie es bei Mexicano oft gespielt wird. Ein Info-Hinweis direkt bei den Gruppen erklärt das. Ist mindestens eine Gruppe gewählt, wird jeder Spieler einer gewählten Gruppe zugewiesen, gespielt wird nur innerhalb der Gruppe, und Rangliste und TV-Ansicht lassen sich nach Gruppe filtern. Jede Gruppe hat neben der Checkbox ein bearbeitbares Namensfeld und lässt sich so jederzeit umbenennen. Über ein Eingabefeld «Neue Gruppe» und «+ Gruppe» (PT: «+ Grupo») können beliebig viele eigene Gruppen ergänzt werden, und jede Gruppe lässt sich mit × wieder entfernen (oder per Checkbox nur deaktivieren). Intern sind Spieler über eine stabile Gruppen-ID verknüpft, nicht über den Namen, deshalb behalten beim Umbenennen alle Spieler ihre Gruppe. Wird eine Gruppe entfernt oder deaktiviert, kommen ihre Spieler in die erste noch aktive Gruppe; ist keine Gruppe mehr aktiv, spielen alle zusammen. Umbenennungen erscheinen sofort im Sektions-Header der Gruppe, in der Gruppenübersicht, in den Tabellenfiltern und in der Turnieransicht. Eigene Gruppennamen werden unverändert angezeigt, unabhängig von der Sprache DE/PT. Spielerliste bei aktiven Gruppen: Statt eines Gruppen-Dropdowns pro Spieler gibt es pro aktiver Gruppe eine eigene Sektion, die zugleich Ablagebereich ist. Der Header zeigt den Gruppennamen und rechts ein Badge mit der Spielerzahl (z. B. «5 Spieler»), damit man sofort sieht, ob die Gruppen etwa gleich gross sind; deutlich kleinere Gruppen sind mit einem kleinen Punkt markiert. Darunter stehen die Spieler dieser Gruppe im kompakten 2-Spalten-Raster mit einer Zeile pro Karte: Zieh-Griff (⋮⋮) links, Name mit …, × rechts innerhalb der Karte. Eine leere Gruppe zeigt «Spieler hierher ziehen». Zum Verschieben gibt es zwei gleichwertige Wege. Erstens Drag-and-Drop mit Finger oder Maus (Pointer-Events, am Griff sofort, mit der Maus auch an der ganzen Karte): Die Karte wird als schwebendes Element mitgezogen, die Zielgruppe leuchtet gestrichelt auf, und beim Loslassen wechselt der Spieler die Gruppe und beide Zähler aktualisieren sich. Zweitens das Tipp-Auswahlmenü, besonders praktisch bei vielen Spielern: Ein Tipp oder Klick auf die Karte (ausserhalb von × und Griff) klappt direkt unter der angetippten Karte im normalen Seitenfluss ein Inline-Menü «Name verschieben» über die volle Breite der Gruppen-Sektion auf, mit orangem Rahmen und kleinem Pfeil zur Karte. Es gibt bewusst kein Vollbild-Overlay und keinen dunklen Hintergrund, damit das Menü auf jedem Handy und in eingebetteten Ansichten genau an der Karte erscheint. Darin stehen alle aktiven Gruppen untereinander als grosse, fingerfreundliche Buttons samt aktueller Spielerzahl (z. B. «Iniciante · 8 Spieler»); die aktuelle Gruppe ist markiert. Ein Tipp auf eine andere Gruppe verschiebt den Spieler sofort, schliesst das Menü, aktualisiert beide Gruppenzähler und entfernt eine eventuelle «NEU»-Markierung; erneutes Antippen derselben Karte, × oder «Abbrechen» schliesst ohne Änderung. Der Greifbereich links ist ein gut sichtbarer Griffstreifen von mindestens 44 px Breite über die volle Kartenhöhe. Auf Touch lässt sich eine Karte ausserdem per kurzem Gedrückthalten (etwa 220 ms) auf dem Namen ziehen, mit leichtem orangen Leuchten als Rückmeldung; kurzes Antippen öffnet das Inline-Menü, senkrechtes Wischen scrollt weiterhin. Auf dem Handy im Hochformat stehen die Karten in den Gruppen-Sektionen einspaltig, damit Griff, voller Name, «NEU» und × gut Platz haben; im Querformat und auf grossen Bildschirmen zweispaltig. Neu hinzugefügte Spieler (manuell oder per Screenshot) landen automatisch in der aktuell kleinsten Gruppe, ein kurzer Hinweis meldet das, und ihre Karte ist blau markiert (Cyan-Rand und Badge «NEU»), bis der Spieler verschoben oder das Turnier vorbereitet bzw. gestartet wird. Ohne aktive Gruppen bleibt die einfache flache 2-Spalten-Liste. Position innerhalb der Gruppe: Bei mehreren aktiven Gruppen können Organisatoren zusätzlich die initiale Reihenfolge der Spieler innerhalb einer Gruppe anpassen, zum Beispiel um die Startaufstellung für Runde 1 einfach zu setzen. Beim Ziehen über die 44 px Griffleiste oder per langem Drücken zeigt eine orange Einfügelinie (#FF9B1A) genau, wo der Spieler landet: im einspaltigen Hochformat waagrecht zwischen den Karten, im zweispaltigen Querformat und auf dem Desktop senkrecht vor oder nach der Zielkarte. Das gilt innerhalb derselben Gruppe und beim Wechsel in eine andere Gruppe, wo der Spieler an der gezeigten Position eingefügt wird; auf dem Gruppenkopf oder im freien Bereich einer Gruppe landet er am Ende. Das schwebende Ziehelement bleibt relativ zum App-Container positioniert (nicht bildschirmfixiert). Im Inline-Menü steht bei Gruppen mit mindestens 2 Spielern oben die Zeile «Position in Gruppe (2/4)» mit den grossen Buttons «↑ Nach oben» und «↓ Nach unten» (PT: «↑ Para cima» und «↓ Para baixo»); am Anfang bzw. am Ende ist der jeweilige Button deaktiviert. Jeder Tipp verschiebt den Spieler um eine Position, das Menü bleibt offen und wandert direkt unter derselben Karte mit. Die Karten zeigen ihre laufende Nummer innerhalb der Gruppe (1., 2., 3., …), die sich nach jedem Verschieben sofort aktualisiert; eine «NEU»-Markierung verschwindet auch beim Ändern der Position. Runde 1 übernimmt die Reihenfolge innerhalb jeder Gruppe deterministisch aus der gewählten Spielerliste, sowohl in der Vorschau «Vor dem Start» als auch beim Start; die Paarungslogik der laufenden Runden bleibt unverändert. Umbenennen, Hinzufügen oder Entfernen von Gruppen verändert die gespeicherte Reihenfolge nicht. Gruppen zusammenlegen beim Start: Beim Klick auf «Turnier vorbereiten (Runde 1)» wird zuerst geprüft, ob insgesamt weniger als 4 Spieler erfasst sind; dann bleibt der Start gesperrt mit dem orangen Hinweis «Insgesamt mindestens 4 Spieler nötig, aktuell X». Sind mindestens 2 Gruppen aktiv und hat mindestens eine aktive Gruppe weniger als 4 Spieler (auch wenn alle Gruppen unter 4 liegen, z. B. 2+2+2), öffnet sich direkt über dem Start-Button eine Inline-Karte «Zu wenige Spieler in Gruppe» (PT: «Poucos jogadores no grupo») mit orangem Rand und Navy-Hintergrund, ohne bildschirmfixiertes Vollbild-Overlay. Sie nennt die zu kleinen Gruppen und zeigt alle aktiven Gruppen als Checkbox-Liste mit Namen und Spielerzahl (Tippfläche mindestens 44 px); Gruppen unter 4 Spielern sind orange hervorgehoben. Darüber schaltet «Alle Gruppen wählen» (PT: «Selecionar todos os grupos») alle Gruppen an oder wieder aus. Vorauswahl: Sind mindestens 2, aber nicht alle aktiven Gruppen unter 4 Spielern, sind diese kleinen Gruppen vorgehakt. Ist nur eine Gruppe zu klein oder sind alle Gruppen zu klein, startet die Auswahl leer, damit nichts ungewollt zusammengelegt wird. Das editierbare Namensfeld erscheint nur, wenn mindestens 2 Gruppen gewählt sind und danach noch mindestens 2 Gruppen übrig bleiben. Der Vorschlag verbindet die Namen mit « / », z. B. «Iniciante / Intermediário». Eine manuelle Eingabe bleibt erhalten, bis sich die Auswahl ändert. Sind alle aktiven Gruppen gewählt, gibt es kein Namensfeld und keinen Namen wie «Alle»; stattdessen steht dort der Hinweis «Alle spielen zusammen ohne Gruppenaufteilung (eine gemeinsame Turnierrunde und Tabelle).», und beim Bestätigen wird die Gruppenaufteilung ausgeschaltet. Beim Zusammenlegen bleiben die Spieler der ersten gewählten Gruppe in ihrer Reihenfolge vorn, danach folgen die der nächsten gewählten Gruppe in ihrer Reihenfolge. Die zusammengelegte Gruppe übernimmt die Platz-Prioritäten der ersten gewählten Gruppe, alte Einträge werden bereinigt. In schmalen Badges, Block-Köpfen, Tabellenköpfen und Runden-Buttons wird ein langer kombinierter Name als Kurzform aus den ersten 3 Buchstaben je Teil angezeigt, z. B. «Ini / Int». Unten gibt es drei Aktionen: «Zusammenlegen & starten» (orange) legt die gewählten Gruppen zusammen und startet Runde 1; bleibt danach noch eine andere Gruppe unter 4 Spielern, heisst der Button «Ausgewählte zusammenlegen» und aktualisiert die Liste im Dialog für den nächsten Schritt. Er ist nur aktiv, wenn mindestens 2 Gruppen gewählt sind und zusammen mindestens 4 Spieler ergeben, sonst erscheint ein Hinweis wie «Noch 1 Spieler bis 4». «Ohne Gruppe X starten» bzw. «Ohne N kleine Gruppen starten» erscheint nur, wenn mindestens eine andere Gruppe mindestens 4 Spieler hat, und startet das Turnier, während die zu kleinen Gruppen vorerst pausieren. «Abbrechen» schliesst die Karte und lässt Gruppen, Spieler und Prioritäten unverändert.",
              },
              {
                lead: "Spielerzahl",
                title: "Optionale Mindest- und Maximalanzahl Spieler",
                detail: "Im Turnier-Setup gibt es zwei optionale Zahlenfelder: «Min. Spieler (optional)» und «Max. Spieler (optional)». Beide dürfen leer bleiben; für Padel-Doppel braucht es mindestens 4 Spieler. Direkt bei der Spieler-Erfassung steht ein gut sichtbarer Zähler, z. B. «18 von 20 Spielern erfasst · 2 frei», bei erreichtem Maximum «· Maximum erreicht», ohne Maximum «18 Spieler erfasst», mit schlankem Fortschrittsbalken, wenn ein Maximum gesetzt ist. Das Maximum wird strikt durchgesetzt: Ist es erreicht, sind Eingabefeld, «+ Hinzufügen» (auch Enter) und der Screenshot-/Foto-Import gesperrt bzw. zeigen «Maximum von 20 Spielern erreicht (20/20). Erhöhe zuerst Max. Spieler, um weitere Spieler hinzuzufügen.»; beim Mehrfach-Import werden nur so viele übernommen, wie noch Platz ist. Ohne Maximum gibt es kein Limit. Wird das Maximum unter die bereits erfasste Spielerzahl gesetzt, wird nichts automatisch gelöscht oder begrenzt, sondern eine Warnung angezeigt, und Start sowie weitere Zugänge bleiben gesperrt, bis das Maximum erhöht oder Spieler entfernt werden. Solange ein Minimum gesetzt und noch nicht erreicht ist, sind Rahmen, Text und Fortschrittsbalken des Zählers orange (nicht grün und nicht rot), mit dem Zusatz «· noch N bis Minimum»; ist das Minimum erreicht oder kein Minimum gesetzt, bleibt der Zähler wie bisher gelbgrün, beim erreichten Maximum orange, und bei überschrittenem Maximum bleibt die bestehende Warnung. Die Farbe schaltet sofort um, wenn Spieler hinzugefügt oder entfernt werden oder «Min. Spieler» geändert wird. Ohne aktive Gruppen stehen die Spieler-Karten im 2-Spalten-Raster: eine Zeile zeigt Nummer und Name (bei Bedarf mit … gekürzt) und rechts innerhalb der Karte das × zum Entfernen; Bei aktiven Gruppen zeigt sich die gruppenbasierte Liste mit einer Sektion pro Gruppe (siehe Gruppen). Auch lange Namen ragen auf schmalen Handys nicht über die Karte hinaus. Beim manuellen Hinzufügen, beim Screenshot-Import und beim Nachmelden im Turniertag erscheint ein klarer Hinweis, sobald das Maximum erreicht ist, und weitere Spieler sind erst nach Anpassen des Maximums möglich. Ist ein Minimum gesetzt und noch nicht erreicht, oder ist das Minimum grösser als das Maximum, erscheint ein kleiner Hinweis; beim Starten des Turniers wird das geprüft und gemeldet.",
              },
              {
                lead: "Plätze",
                title: "Anzahl und Namen der Plätze (Quadras)",
                detail: "Der Organisator wählt die Anzahl verfügbarer Plätze (1 bis 8) und gibt pro Platz einen Namen, eine Nummer oder beides ein (z. B. «Quadra 2 (Central)»). Diese Platznamen erscheinen im Turniertag, bei den Zuschauern und in der TV-Ansicht. Optional kann der Organisator pro Platz einen Livestream-Link hinterlegen (z. B. YouTube Live, Instagram oder Club-Kamera). Das kostet nichts, weil es nur ein externer https://-Link ist; andere Adressen als https:// werden nicht übernommen. Die Rundenplanung verteilt die Spiele auf die konfigurierten Plätze. Optional gibt es «Platz-Prioritäten pro Gruppe (optional)», nur sichtbar bei mindestens 2 aktiven Gruppen und mehr als 1 Platz. Bei N Plätzen hat jede Gruppe N minus 1 wählbare Prioritäten (Prio 1 bis Prio N-1), weil sich der letzte Platz automatisch ergibt und als «Prio N: automatisch» angezeigt wird; bei 2 Plätzen also nur Prio 1, bei 3 Plätzen Prio 1 und 2. Innerhalb einer Gruppe kann ein Platz nicht doppelt gewählt werden: Wird ein bereits gewählter Platz erneut gewählt, tauschen die beiden Prioritäten. Wird die Platzanzahl verringert, werden ungültige Zuordnungen entfernt. Spillover-Regel für die echte App: Die Plätze werden rundenweise in Durchgängen vergeben. Zuerst erhält jede Gruppe mit mindestens einem Spiel in dieser Runde ihren höchsten noch freien Prioritätsplatz. Danach erhalten Gruppen, die wegen mehr Spielern weitere Spiele haben, ihren nächsten Prioritätsplatz, sofern dieser frei ist; ist er belegt, weichen sie auf den nächsten freien Platz ihrer Prioritätsliste aus, auch auf einen Platz, der eigentlich einer Gruppe mit weniger Spielen gehört. So spielt eine grössere Gruppe bei Bedarf auf einem Prio-2-Platz einer kleineren Gruppe. Ohne gesetzte Prioritäten gilt die bisherige Verteilung. Die Prioritäten werden in den Turnier-Vorlagen mitgespeichert.",
              },
              {
                lead: "Vorlagen",
                title: "Turnier-Vorlagen laden, speichern und löschen",
                detail: "Ganz oben in der Turnier-Einrichtung gibt es ein kompaktes Dropdown «Vorlage wählen …». Beim Auswählen werden sofort alle Turniereinstellungen ausgefüllt: Format, Zählweise (Games/Punkte, Gesamtanzahl/Gewinnzahl, Zielwert), Gruppen (Namen und aktiv), Platzanzahl, Platznamen und Livestream-Links, Platz-Prioritäten pro Gruppe sowie Min./Max. Spieler. Die Spielerliste bleibt unverändert, weil die Spieler in jedem Turnier anders sind. Daneben bzw. darunter gibt es «Speichern», das ein kleines Inline-Namensfeld mit Button öffnet; existiert der Name schon, heisst der Button «Überschreiben». «Löschen» erscheint nur, wenn eine Vorlage ausgewählt ist, und fragt inline nach (kein window.confirm, kein Vollbild-Modal). Die Vorlagen liegen im Browser (localStorage, mit try/catch abgesichert) und bleiben beim Neuladen erhalten. Zwei Start-Vorlagen sind vorbefüllt: «Mexicano Abend (2 Plätze)» und «Americano 3 Gruppen (3 Plätze)». Dazu kommt die Start-Vorlage «Gruppen 2+1 Plätze (Demo)», die als einzige Ausnahme auch die Demo-Spieler mitlädt (Iniciante 8, Avançado 4, 3 Plätze), damit die Runde pro Gruppe sofort testbar ist.",
              },
              {
                lead: "Kopfbereich",
                title: "Kompakter Turnier-Header",
                detail: "Der Kopfbereich ist deutlich niedriger, damit auf dem Handy sofort die aktuellen Spiele mit Platz sichtbar sind. Links steht das Club-Icon (ca. 38 px), in der Mitte untereinander auf je einer Zeile «PARAHYBA PADEL · JOÃO PESSOA», der Turniertitel und in kleiner Schrift die Zusatzinfos wie «Mexicano · Gesamt 6 Games · 2 Plätze». Die Gruppen erscheinen im Header bewusst nicht, egal ob Gruppen aktiv sind oder nicht. Rechts stehen nebeneinander das Sprach-Dropdown (Flagge + Kürzel) und das Hamburger-Menü.",
              },
              {
                lead: "Nachmelden",
                title: "Spieler im laufenden Turnier hinzufügen",
                detail: "Im Turniertag können Organisator und Super-Admin mit «+ Spieler nachträglich hinzufügen» weitere Spieler aufnehmen, bei aktiven Gruppen mit Gruppenzuweisung, einzeln oder per Foto- bzw. Screenshot-Scan mit Auswahl-Checkliste. Der neue Spieler steht sofort mit 0 in der Tabelle und wird ab der nächsten generierten Runde bei Americano und Mexicano eingeplant. Wer pausieren muss, wird reihum bestimmt, bei Mexicano bevorzugt unter den Spielern mit den meisten bisherigen Pausen.",
              },
              {
                lead: "Turnierseite",
                title: "Eine einzige, adaptive Turnieransicht statt Tabs",
                detail: "Die früheren Reiter «Turniertag», «Resultate & Fotos» und «TV-Monitor» entfallen. Es gibt nur noch eine Turnierseite ohne Tabs oben, die sich nach Anmeldung und Turnierphase richtet. Nicht eingeloggt (Zuschauer): dieselbe Seite nur zum Lesen, mit Spielen, Tabelle, Fotos und Livestream-Links, ohne Resultat-Eingabe, Nachmelden, Foto-Upload oder Rundenwechsel. Eingeloggt (Organisator, Co-Organisator, Super-Admin): dieselbe Seite mit direkt eingebetteten Bearbeitungen. Vor dem Start: erste Spiele (Runde 1), Tabelle mit 0, Plätze und Livestream-Links; der Organisator kann Einstellungen und Spieler anpassen und mit «Turnier starten» (PT: «Iniciar torneio») beginnen. Läuft: aktuelle Runde prominent oben, Live-Tabelle, eingeklappte Vorschau der nächsten Runde, bisherige Runden zum Aufklappen, Fotos; der Organisator trägt Resultate ein, erzeugt die nächste Runde, fügt bei Mexicano eine Random-Runde ein, meldet über «⋯» Spieler nach (auch per Screenshot) und schliesst das Turnier ab. Abgeschlossen: Podium oben, Schlusstabelle, alle Runden gesperrt (auch für Organisatoren), Fotogalerie und Livestream- bzw. Replay-Links; eingeloggte Organisatoren können weiterhin Fotos hinzufügen und Livestream-Links aktualisieren. Der TV-Modus ist nur ein optionaler Vollbild-Modus, kein Tab. Seit Version 0.9.11 ist er für alle Rollen (auch Zuschauer) über den Menüeintrag direkt unter der Karte des aktuellen Turniers oder über den Button «TV-Modus» im aktuellen Turnier erreichbar; zurück geht es über das Menü und die Karte des aktuellen Turniers.",
              },
              {
                lead: "Querformat",
                title: "Handy im Querformat: Tabelle links, aktuelle Spiele rechts",
                detail: "Gruppen-Tabellen: Sind Gruppen aktiv, gibt es keine Gesamttabelle, weil sie pro Gruppe keinen Sinn ergibt. Im Querformat, auf Medium- (ab 768 px) und Large-Screens (ab 1024 px) stehen links die Tabellen pro Gruppe untereinander, rechts die aktuellen Spiele mit einem kleinen Gruppen-Badge an jedem Spiel. Jede Gruppentabelle ist eine kompakte Karte mit Gruppenname und Spielerzahl; der Tabellenkopf bleibt fixiert (sticky), nur der Tabelleninhalt scrollt in einem Bereich mit begrenzter Höhe. Darüber gibt es eine kompakte Pill-Zeile «Alle | Gruppe 1 | Gruppe 2 | …»: Bei «Alle» stehen alle Gruppentabellen kompakt untereinander (auf dem Handy im Querformat je etwa 3 bis 4 sichtbare Zeilen, auf grossen Bildschirmen mehr), bei einer einzelnen Gruppe nutzt deren Tabelle die volle verfügbare Höhe. Rundenwechsel-Animation: Wenn eine Runde abgeschlossen wird und die nächste Runde startet (auch bei einer Random-Runde), fährt die abgeschlossene Runde nach oben hinaus und blendet aus, während die neue Runde gleichzeitig von unten hereinfährt und einblendet. Das gilt im Hochformat im Bereich der aktuellen Spiele und im Querformat sowie auf Medium- und Large-Screens rechts neben der Tabelle. Dauer etwa 420 ms mit weichem Easing (cubic-bezier(0.22, 1, 0.36, 1)); bei «prefers-reduced-motion: reduce» wird ohne Bewegung sofort gewechselt. Runde pro Gruppe: Ohne Gruppen oder mit nur 1 aktiven Gruppe gilt eine gemeinsame Turnierrunde über alle Plätze (Runde 1, Runde 2, …). Erst wenn alle Spiele dieser Runde ein Resultat haben, wird der globale Button «Nächste Runde →» aktiv. Sobald mindestens 2 Gruppen aktiv sind, führt jede Gruppe ihren eigenen Rundenstand (groupRound, startet bei 1), zum Beispiel «Iniciante · R1» und «Avançado · R2». Eine Gruppe schliesst ihre Runde selbstständig ab: Alle laufenden Spiele dieser Gruppe müssen ein Resultat haben, bei einer Gruppe mit nur 1 Spiel genügt dieses eine Resultat. Erst dann berechnet die Gruppe ihre nächste Runde, bei Mexicano nach der Gruppentabelle (oder als Random-Runde), bei Americano nach der Rotation. Die Gruppen schreiten so unabhängig voneinander fort. Die aktuellen Spiele sind pro Gruppe in einem Block zusammengefasst, dessen Kopf Gruppenname, eigenen Rundenstand und Fortschritt zeigt (z. B. «1/2 fertig»); das Badge «QUADRA X» bleibt auf jeder Spielkarte. Nur eingeloggte Organisatoren sehen pro Gruppe den Runden-Button: gesperrt mit «Noch N Spiele offen», solange Resultate fehlen, danach aktiv orange «Nächste Runde (<Gruppe>) →», bei Mexicano daneben ein kleiner 🎲-Button für eine Random-Runde. Eine wartende Gruppe ohne laufendes Spiel kann «Runde starten (<Gruppe>) →» nutzen, sobald ein Platz frei ist, sonst steht dort «Wartet auf freien Platz». Zuschauer sehen keine Abschluss-Buttons, aber auf jedem Gruppenblock Gruppe und Runde und auf jeder Karte Quadra und Gruppe. Die Gruppentabellen zeigen im Kopf den eigenen Rundenstand, z. B. «Iniciante · R1 · 8 Spieler» und «Avançado · R2 · 4 Spieler». Platzvergabe beim Rundenstart einer Gruppe: Die Gruppe behält zuerst ihre eigenen gerade frei gewordenen Plätze in ihrer Prioritätsreihenfolge. Nur wenn ein weiterer Platz wirklich frei ist und die Gruppe noch wartende Spieler hat, darf sie dort gemäss Prioritäts- bzw. Spillover-Regel ein zusätzliches Spiel starten. Plätze, auf denen eine andere Gruppe noch spielt oder ihr Resultat noch nicht zur nächsten Runde geführt hat, werden nie überschrieben. Die Rundenwechsel-Animation läuft nur im Block der Gruppe, die weitergeht; die Spiele der anderen Gruppen bleiben ruhig stehen. Abgeschlossene Runden jeder Gruppe wandern sofort in «Bisherige Runden», beschriftet mit Gruppe, Runde und Platz (z. B. «Avançado · Runde 1»). Zum Ausprobieren gibt es die Vorlage «Gruppen 2+1 Plätze (Demo)»: Sie lädt Iniciante mit 8 Spielern auf Quadra 1 und 2 und Avançado mit 4 Spielern auf Quadra 3, damit das Szenario «Platz 3 wird früher fertig» direkt testbar ist. Ohne Gruppen bleibt es wie bisher: Gesamttabelle links, aktuelle Spiele rechts. Wird das Handy ins Querformat gedreht (oder ist der Bildschirm breit genug), wechselt die Turnierseite automatisch von der einspaltigen Hochformat-Ansicht in ein zweispaltiges Layout: links die aktuelle Tabelle mit kompakten Zeilen, rechts die Spiele der aktuellen Runde mit kompakten Spielkarten. Die App-Breite ist dabei nicht mehr auf die Handy-Spaltenbreite begrenzt, sondern nutzt die Breite bis ca. 1020 px (CSS: @media (orientation: landscape) and (min-width: 560px), (min-width: 900px), Raster minmax(250px, 42%) 1fr). Abstände, Kopfbereich und Schrift werden im Querformat etwas kompakter. Das Podium (Phase Abgeschlossen) steht über die volle Breite oberhalb, Nebenteile wie bisherige Runden, Vorschau der nächsten Runde, Plätze/Livestream und Fotos folgen darunter über die volle Breite. Im Hochformat bleibt die einspaltige Ansicht unverändert. Richtwert aus dem Klick-Prototyp (844 × 390 bzw. 932 × 430 px, ohne die Prototyp-Leiste): Zuschauer sehen links alle 8 Tabellenzeilen und rechts 3 bis 4 Quadras, Organisatoren wegen der Resultat-Eingabe rechts 2 Quadras (auf kleinen Querformaten um 667 × 375 px 1 bis 2); weitere Quadras erreicht man durch Scrollen. Die Resultat-Eingabe ist symmetrisch aufgebaut: Team A links, «vs» bzw. der Tausch-Button «⇄» in der Mitte, Team B rechts, jeweils mit kompaktem − / Zahl / +, ohne Browser-Pfeile im Zahlenfeld und ohne Umbruch.",
              },
              {
                lead: "Einfachheit",
                title: "Ruhige, aufgeräumte Screens auf allen Seiten",
                detail: "Alle Screens (Einrichten, Turnierliste, Turnierseite, Super-Admin, Aktivierungsseite des Einmal-Links, TV-Modus) sind Handy-first, ruhig und gut überblickbar: keine überflüssigen Tabs, keine doppelten Buttons, keine langen Erklärboxen und keine mehrzeiligen Werkzeugleisten. Selten genutzte Dinge sind eingeklappt oder gruppiert, etwa «Plätze & Livestream», «Weitere Organisatoren», «Bisherige Runden», die Modus-Info und das Nachmelden hinter «⋯». Die Online/Offline-Anzeige ist eine schlanke Zeile. Alle Funktionen bleiben erhalten, nur die Hierarchie ist klarer.",
              },
              {
                lead: "Resultate",
                title: "Direkte Zahleneingabe, − / + und Tauschen",
                detail: "Jedes Team-Resultat lässt sich direkt eintippen (Zahlenfeld input type=number mit inputMode=numeric, gross genug zum Antippen auf dem Handy) oder mit − / + anpassen, jeweils begrenzt auf 0 bis zum Zielwert. Bei Gesamtanzahl (z. B. 24 Punkte oder 6 Games gesamt) berechnet die Änderung eines Teams sofort das andere Team (Zielwert minus Eingabe, begrenzt auf 0 bis Zielwert), in beide Richtungen. Bei Gewinnzahl (z. B. zuerst 3 Games) wird das andere Team NICHT automatisch berechnet, weil 3:0, 3:1 oder 3:2 möglich sind; beide Teams werden unabhängig eingegeben. Zwischen den beiden Resultaten sitzt ein kompakter Tausch-Button «⇄» (Vorlesen/Tooltip DE: «Resultat tauschen», PT: «Inverter placar»), der die beiden Resultate mit einem Tipp vertauscht, falls sie seitenverkehrt eingegeben wurden. Statt der Handy-Tastatur öffnet ein Tippen oder Drücken auf die Zahl eines Teams ein kompaktes Auswahl-Overlay mit allen gültigen Werten 0 bis zum Zielwert für dieses Team (die Zahl ist ein Button, − / + bleiben daneben). Zwei Gesten funktionieren per Pointer Events auf Touch und Maus: (1) Drücken, Finger verschieben und loslassen: Das Overlay öffnet sofort, beim Verschieben wird die Zahl unter dem Finger in hellem Orange hervorgehoben, beim Loslassen auf einer Zahl wird sie übernommen. (2) Kurz tippen und loslassen (weniger als ca. 6 px Bewegung): Das Overlay bleibt offen, dann wählt man eine Zahl per Tipp; Tippen daneben oder Escape schliesst es. Position: Das Overlay wird so platziert, dass der mittlere Wert (Math.round(Zielwert / 2), z. B. 2 bei 0 bis 3, 3 bei 0 bis 6, 12 bei 0 bis 24) direkt unter dem Finger bzw. dem Zahlen-Button liegt, damit der Weg nach oben (kleinere Zahlen) oder unten (grössere Zahlen) kurz ist; nahe am Bildschirmrand wird es so verschoben, dass keine Zahl abgeschnitten wird. Darstellung: Bei kleinem Zielwert (bis 10) eine vertikale Liste wie ein Dropdown, bei grösserem Zielwert (z. B. 24 oder 32 Punkte) ein kompaktes Raster mit 5 bis 6 Spalten, damit alle Zahlen ohne Scrollen sichtbar sind. touch-action: none verhindert, dass das Scrollen der Seite die Fingerbewegung übernimmt. Die Übernahme beachtet Gesamtanzahl (Gegnerteam wird ergänzt) und Gewinnzahl (Teams unabhängig).",
              },
              {
                lead: "Wetter",
                title: "Plätze temporär sperren und laufende Spiele verlegen",
                detail: "Im laufenden Turnier zeigt der Organisator über der aktuellen Runde einen kompakten Kasten «Plätze sperren (Wetter/Regen)» (PT: «Bloquear quadras (clima/chuva)») mit einem Schalter pro Platz. Gesperrte Plätze sind orange markiert («Quadra 2 · gesperrt») und lassen sich mit einem Tipp wieder freigeben; ab der nächsten Runde steht der Platz wieder zur Verfügung. Mindestens ein Platz muss offen bleiben: Beim Versuch, den letzten offenen Platz zu sperren, erscheint ein kurzer Hinweis im Kasten («Mindestens ein Platz muss offen bleiben.») und nichts wird geändert. Neue Runden: Gesperrte Plätze werden übersprungen, es werden nur offene Plätze belegt. Sind weniger Plätze offen als Paarungen möglich wären, spielen weniger Paarungen gleichzeitig; wer pausiert, kommt dank der Spielzahl-Priorität (siehe Abschnitt 3) in der nächsten Runde zuerst dran. Platz-Prioritäten je Gruppe fallen sauber auf die verbleibenden offenen Plätze zurück. Bei Gruppen mit eigener Runde teilen sich die Gruppen die offenen Plätze, sobald weniger Plätze offen sind als spielende Gruppen: Ein fertiges Spiel blockiert seinen Platz dann nicht mehr, und die Gruppe mit weniger gespielten Runden ist zuerst dran. Laufende Spiele: Wird ein Platz gesperrt, während darauf noch ein nicht eingetragenes Spiel läuft, trägt diese Spielkarte den orangen Hinweis «Platz gesperrt, bitte verlegen» (PT: «Quadra bloqueada, mova a partida») mit direkten Knöpfen «Verlegen auf Quadra 1». Zusätzlich hat jedes offene Spiel der aktuellen Runde den kleinen Knopf «⇄ Platz wechseln» (PT: «Trocar quadra»). Ist der gewählte offene Platz noch von einem anderen offenen Spiel belegt, steht beim Knopf «danach», und das verlegte Spiel zeigt «Wartet auf Quadra 1», bis das erste Spiel eingetragen ist. Bereits eingetragene Spiele behalten immer ihren ursprünglichen Platz. Zuschauer sehen nur einen Hinweis wie «Quadra 2 vorübergehend gesperrt (Wetter)». Notfall-Hinweis Americano: Der Spielplan bleibt fest, deshalb bitte laufende Spiele verlegen statt neue Runden zu erzeugen. Werden bei gesperrtem Platz trotzdem neue Runden erzeugt, rotiert der Americano mit weniger gleichzeitigen Paarungen weiter, eine gleiche Spielzahl ist dann nicht mehr garantiert.",
              },
              {
                lead: "Nachzügler",
                title: "Spieler im laufenden Turnier nachmelden",
                detail: "Über «⋯» und «Spieler nachmelden» (auch per Screenshot) kommt ein Nachzügler im laufenden Turnier dazu. Er startet mit 0 gespielten Spielen. Im Mexicano erhält er sofort den technischen Ausgleich in Klammern (fehlende Spiele × abgerundete Hälfte des Zielwerts, z. B. «10 (+10)» bei 21 Punkten und 1 Spiel Rückstand), solange er weniger Spiele hat als der Spieler mit den meisten Spielen. Dank der Spielzahl-Priorität steht er in der nächsten Runde sicher im Spiel und holt jede Runde auf, bis der Unterschied bei 0 oder höchstens 1 Spiel liegt. Bei aktiven Gruppen wird er der kleinsten Gruppe zugeordnet und lässt sich verschieben; verglichen wird immer innerhalb seiner Gruppe. Im Americano gibt es keinen Ausgleich, er rotiert normal mit. Im Klick-Prototyp mit 8 Spielern und 2 Plätzen getestet: Der Nachzügler spielt in Runde 2 mit, nach 9 Runden haben alle 9 Spieler exakt 8 Spiele.",
              },
            ]}
          />
        </Grid>

        <Callout lead="Club-TV / Monitor-Ansicht (/t/<slug>/tv) im Gratis-Limit" tone="info">
          Die TV-Ansicht läuft auf einem PC mit angeschlossenem Bildschirm oder Fernseher im reinen Lesemodus ohne Scrollen: links die grosse Live-Rangliste, rechts oben die aktuell laufenden Spiele pro Platz und rechts unten die nächste Runde (wer spielt als Nächstes gegeneinander). Der Auto-Refresh fragt alle 15 Sekunden über einen kleinen Version-Hash (ETag) ab, ob sich ein Resultat geändert hat. Rechenbeispiel für einen 4-Stunden-Turniertag: 1 TV-Monitor erzeugt 960 Requests (unter 1 % des Gratislimits von 100.000 Worker-Requests pro Tag). Selbst wenn 30 Spieler parallel auf dem Handy mitlesen, bleiben wir deutlich unter 10 % des Tageslimits.
        </Callout>
      </Section>

      <Section heading="2a. Zugang per persönlichem Einmal-Link (Stand 24.12.2026)">
        <Text>
          Am 24.12.2026 hat Patrick entschieden, das Zugangskonzept umzustellen: Statt des früher geplanten E-Mail-PIN mit automatischem Versand erzeugt die App persönliche Einmal-Links, die der Super-Admin bzw. der Haupt-Organisator selbst über seine eigene WhatsApp- oder E-Mail-App verschickt. So bleiben alle drei Rollen erhalten, und es braucht weiterhin nur gratis Dienste: kein Mail-Server, keine eigene Domain, keine Kreditkarte.
        </Text>
        <Callout lead="Hinweis zum Klick-Prototyp" tone="info">
          Dieses Konzept beschreibt das neue Einmal-Link-Modell (Stand 24.12.2026). Der Klick-Prototyp (Version 0.9.12) simuliert diesen Ablauf jetzt vollständig: Einmal-Link erstellen, Teilen per WhatsApp, E-Mail oder Kopieren, echter QR-Code, zweistufige Aktivierung mit Bestätigungsseite, Prüfung auf bereits verwendete oder widerrufene Links sowie «Widerrufen» und «Neuer Link». Das echte Einlösen zwischen zwei Geräten läuft erst in der fertigen App mit Cloudflare Worker und D1.
        </Callout>
        <Table
          columns={["Rolle", "Wie sie hereinkommt", "Was danach gilt"]}
          rows={[
            [
              "Zuschauer (unverändert)",
              "Öffnet den normalen Turnier-Link (/t/<slug>), kein Login",
              "Nur lesen: Live-Tabelle, Spiele, Spielerfilter, Fotos und TV-Modus",
            ],
            [
              "Haupt-Organisator (owner)",
              "Persönlicher Einmal-Link vom Super-Admin, optional Einmal-QR-Code vor Ort",
              "Genau dieses Gerät bleibt für genau dieses Turnier als Organisator angemeldet und kann Co-Organisatoren einladen",
            ],
            [
              "Co-Organisator (co_organizer)",
              "Persönlicher Einmal-Link vom Haupt-Organisator (oder vom Super-Admin), optional Einmal-QR-Code",
              "Genau dieses Gerät bleibt für genau dieses Turnier als Organisator angemeldet",
            ],
            [
              "Super-Admin (Patrick)",
              "Eigener Admin-Einstieg mit Secret-Passphrase oder einmalig aktivierbarer Admin-Setup-Link",
              "Eigene signierte Admin-Sitzung, alle Turniere inklusive isolierter Test-Turniere (is_test = 1)",
            ],
          ]}
        />
        <Rows
          rows={[
            {
              lead: "Teilen",
              title: "Versand über die eigenen Apps, ohne Mail-Dienst",
              detail: "Nach dem Erstellen eines Einmal-Links zeigt die App vier Buttons: «Per WhatsApp teilen» (wa.me bzw. Web Share API des Handys), «Per E-Mail öffnen» (mailto:, öffnet die eigene E-Mail-App mit vorbereitetem Text), «Link kopieren» und «Einmal-QR-Code anzeigen» (zum sofortigen Scannen am Platz). Die App selbst verschickt nichts, deshalb braucht es keine Mail-API, keine Domain und keine Kreditkarte.",
            },
            {
              lead: "Zuschauer-Link",
              title: "Der normale Turnier-Link bleibt immer Zuschauer-Link",
              detail: "Wer /t/<slug> öffnet oder weiterleitet, sieht nur die Leseansicht. Erst das einmalige Aktivieren eines persönlichen Einmal-Links schaltet genau dieses Gerät bzw. diesen Browser auf Organisator-Rechte für genau dieses Turnier um. Andere Turniere bleiben davon unberührt.",
            },
            {
              lead: "Vorschau-Schutz",
              title: "Link-Vorschau-Bots dürfen den Link nicht verbrauchen",
              detail: "WhatsApp, Telegram, Gmail und Sicherheitsscanner rufen verschickte Links oft automatisch per GET ab, um eine Vorschau zu erzeugen. Ein einfacher Einmal-Link, der schon beim Öffnen verbraucht wird, wäre dann ungültig, bevor der Mensch darauf tippt. Deshalb steht das Token hinter dem Zeichen # im URL-Fragment (/t/<slug>/einladen#<token>): Den Teil hinter # schickt der Browser nie im GET-Request an den Server und er landet auch nicht in Server-Logs. Zusätzlich wird der Link erst im zweiten Schritt verbraucht.",
            },
            {
              lead: "Token",
              title: "Starker Zufallstoken, in D1 nur als Hash",
              detail: "Das Token entsteht im Worker mit crypto.getRandomValues (32 Bytes, als Base64URL kodiert). In D1 liegt ausschliesslich der SHA-256-Hash mit eigenem Salt pro Einladung (tournament_invites.token_hash und token_salt), niemals der Klartext.",
            },
            {
              lead: "Ablauf",
              title: "Kurze Gültigkeit je nach Kanal",
              detail: "Einmal-Links zum Verschicken per WhatsApp oder E-Mail gelten 24 Stunden (konfigurierbar bis 48 Stunden). Der Einmal-QR-Code zum Scannen am Platz gilt 15 Minuten. Danach zeigt die Aktivierungsseite «Bereits verwendet oder abgelaufen», und es braucht einen neuen Einmal-Link.",
            },
            {
              lead: "Liste",
              title: "Jeder Zugang ist namentlich aufgelistet",
              detail: "Unter «Weitere Organisatoren» steht jede Person mit Name (display_name), optionaler E-Mail nur als Notiz bzw. Kontakt, Rolle (Haupt-Organisator oder Co-Organisator) und Status: «Aktiv» (Einmal-Link eingelöst), «Offen» (Link erstellt, noch nicht aktiviert), «Abgelaufen» oder «Widerrufen». Der Haupt-Organisator sieht die Liste seines Turniers, der Super-Admin die Listen aller Turniere.",
            },
            {
              lead: "Widerruf",
              title: "Sofortiger Widerruf mit einem Klick",
              detail: "«Widerrufen» setzt revoked_at beim Zugang und bei seinen offenen Einladungen und erhöht session_version um 1. Der Worker vergleicht bei jeder Anfrage die session_version aus dem Cookie mit der in D1; dadurch werden auch bereits aktive Sitzungen dieser Person serverseitig sofort abgelehnt. Offene, noch nicht benutzte Einmal-Links dieser Person sind ebenfalls ungültig.",
            },
            {
              lead: "Verlust",
              title: "Einfacher Ersatz bei verlorenem Handy oder gelöschten Cookies",
              detail: "Ist das Handy verloren, wurden Cookies gelöscht oder soll ein neuer Browser genutzt werden, erstellt der Haupt-Organisator bzw. der Super-Admin einfach einen neuen Einmal-Link für diese Person. Ein Passwort-Reset ist nicht nötig. Der alte Zugang kann bei Bedarf vorher widerrufen werden.",
            },
            {
              lead: "Test-Turniere",
              title: "Test-Turniere bleiben vom Club-Zugang getrennt",
              detail: "Einmal-Links gibt es nur für Club-Turniere. Beim Einlösen prüft der Worker zusätzlich is_test = 0, und alle Organisator-Zugriffe bleiben serverseitig auf is_test = 0 gefiltert. Test-Turniere (is_test = 1) sieht und bearbeitet nur der Super-Admin über seine eigene Admin-Sitzung.",
            },
          ]}
        />
        <Steps
          steps={[
            {
              title: "Schritt 1: Link öffnen (GET), Token wird noch nicht verbraucht",
              detail: "Die eingeladene Person tippt auf /t/<slug>/einladen#<token>. Die Seite liest das Token aus dem Fragment und zeigt nur eine Bestätigungsseite: «Als Organisator für Turnier X anmelden?» mit Name und Rolle sowie dem Button «Zugang aktivieren» (PT: «Ativar acesso»). Ein Vorschau-Bot, der den Link nur abruft, sieht höchstens diese Seite und verbraucht nichts.",
            },
            {
              title: "Schritt 2: «Zugang aktivieren» tippen (POST)",
              detail: "Der Browser sendet das Token im POST-Body an den Cloudflare Worker. Der Worker berechnet den Hash und führt in D1 atomar aus: UPDATE tournament_invites SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? (plus Prüfung auf nicht widerrufenen Zugang und is_test = 0). Nur wenn genau 1 Zeile geändert wurde (changes = 1), wird die Aktivierung akzeptiert. Tippen zwei Geräte gleichzeitig, gewinnt genau eines.",
            },
            {
              title: "Danach: signierte Sitzung, Token verschwindet aus der Adresszeile",
              detail: "Der Worker setzt ein signiertes Session-Cookie (HttpOnly; Secure; SameSite=Lax), gebunden an tournament_id, organizer_id und session_version. Der Browser entfernt das #<token> sofort mit history.replaceState aus der Adresszeile und öffnet das Turnier in der Organisator-Ansicht. Der Einmal-Link ist ab sofort dauerhaft ungültig; ein erneuter Aufruf zeigt «Bereits verwendet oder abgelaufen».",
            },
          ]}
        />
        <Callout lead="Optional und später, nicht im MVP" tone="info">
          Falls später doch ein automatischer Mailversand gewünscht ist, wäre das mit einer eigenen Domain und Resend Free möglich. Falls später ein Konto-Login ohne Einmal-Link gewünscht ist, wäre «Mit Google anmelden» über Firebase Auth im Spark Plan möglich (gratis, über .firebaseapp.com, ohne eigene Domain). Beides ist für den Start nicht nötig.
        </Callout>
      </Section>

      <Section heading="3. Americano vs. Mexicano (Analyse americano-padel.com)">
        <Text>
          Auf americano-padel.com werden Americano und Mexicano als individuelle Punktesysteme gespielt: Jede Runde geht auf eine feste Gesamtpunktzahl (typisch 16, 21, 24 oder 32 Punkte; bei 32 Punkten schlägt jedes Team 4-mal auf). Jeder gewonnene Ballwechsel zählt 1 Punkt. Endet ein Spiel 17:15, erhalten beide Spieler von Team A je 17 Punkte und beide Spieler von Team B je 15 Punkte. Bei Punktgleichstand entscheiden Punktedifferenz (+/-) und danach Anzahl Siege.
        </Text>
        <Table
          columns={["Format", "Paarungslogik", "Spielerzahl und Plätze", "Beste Verwendung"]}
          rows={FORMAT_ROWS}
        />
        <Table
          columns={["Zählweise", "Zielwert", "Ausgleich je fehlendem Spiel", "Anzeige in der Tabelle"]}
          rows={[
            ["Gesamtanzahl (Punkte)", "21", "½ × 21 = 10,5, abgerundet 10 Punkte", "Spieler mit 1 Spiel weniger und 0 echten Punkten: «10 (+10)»; mit 2 Spielen weniger: «20 (+20)»"],
            ["Gewinnzahl (Games)", "6", "½ × 6 = 3 Games", "Spieler mit 1 Spiel weniger und 0 echten Games: «3 (+3)»"],
            ["Alle gleich viele Spiele", "beliebig", "kein Ausgleich", "Nur echte Punkte, keine Klammer, keine Legende; die Spalte «Sp.» ganz rechts zeigt die gespielten Spiele"],
            ["Americano", "beliebig", "nie ein Ausgleich", "Nur echte Punkte und die Spalte «Sp.»"],
          ]}
        />
        <BulletList
          items={[
            "Random-Runden bei Mexicano: Im Turniertag gibt es neben «Nächste Runde generieren» (nach Rangliste) den Button «Random-Runde einfügen» (PT: «Inserir rodada aleatória»). Er mischt die nächste Runde zufällig, bei aktiven Gruppen innerhalb jeder Gruppe, um die Paarungen aufzulockern. Diese Runde trägt das Badge «Random» (PT: «Aleatória»), danach kann die folgende Runde wieder normal nach Rangliste generiert werden oder erneut zufällig. Die Spielregel für Zuschauer erwähnt diese Möglichkeit.",
            "Spaltenreihenfolge der Live-Tabelle: Das Wichtigste steht vorne, nämlich die Punkte bzw. Games (Spaltenkopf «Punkte» oder «Games»). Reihenfolge: # | Spieler | Punkte oder Games | +/- | S | U | N | Sp. (PT: # | Jogador | Pontos oder Games | +/- | V | E | D | J). Die Anzahl gespielter Spiele («Sp.», PT «J») steht ganz am Schluss. Das gilt für alle Tabellen: offenes Turnier, jede Gruppentabelle, Start-Tabelle, Schlusstabelle und TV-Ansicht, im Hoch- und Querformat. Die Spalten haben kompakte Abstände mit tabellarischen Ziffern, die Spielerspalte kürzt lange Namen mit «…», sodass auch mit 8 Spalten auf 390 px Breite nichts überläuft. Jeder Spaltenkopf hat einen Tooltip (z. B. «Siege», «Unentschieden», «Niederlagen», «Gespielte Spiele»).",
            "Siege, Unentschieden und Niederlagen dynamisch: S (Siege), U (Unentschieden) und N (Niederlagen) werden nur aus wirklich eingetragenen Spielen gezählt, nie aus Ausgleichspunkten, ein nicht eingetragenes Spiel (0:0) zählt nicht als gespieltes Spiel. Es gilt immer S + U + N = Sp. (ohne U-Spalte S + N = Sp.). Die Spalte U gibt es nur, wenn ein Unentschieden möglich ist: bei Gesamtanzahl mit geradem Zielwert (z. B. 6 Games, möglich 3:3; 20 oder 24 Punkte, möglich 10:10 oder 12:12) steht S / U / N. Bei Gesamtanzahl mit ungeradem Zielwert (z. B. 21 Punkte, es gibt nur 11:10 oder 10:11, nie gleich) und bei Gewinnzahl (zuerst X, gültig sind X:0 bis X:(X-1)) gibt es nur S / N ohne U-Spalte. Gibt der Organisator bei Gewinnzahl trotzdem ein gleichstehendes Resultat ein (z. B. 3:3 bei Gewinnzahl 6), erscheint die Spalte U automatisch, damit die Zahlen immer aufgehen. Beispiel 6 Games gesamt: 3:3 ergibt für alle vier Beteiligten U = 1, S = 0, N = 0, Sp. = 1; bei 4:2 hat das Siegerteam S = 1 und das Verliererteam N = 1.",
            "Mexicano, Ausgleich bei ungleicher Spielzahl: Haben nicht alle Spieler einer Tabelle (bei Gruppen: einer Gruppe) gleich viele Spiele, bekommt jeder Spieler mit weniger Spielen pro fehlendem Spiel die Hälfte des Zielwerts, abgerundet (Math.floor(Zielwert / 2)). Der Zielwert ist bei Gesamtanzahl die Gesamtpunktzahl pro Spiel (21 ergibt 10, nicht 10,5) und bei Gewinnzahl die Gewinnzahl (6 Games ergeben 3). Formel: fehlende Spiele = höchste Spielzahl der Tabelle minus eigene Spiele; Ausgleich = fehlende Spiele × abgerundete Hälfte; Rangwert = echte Punkte + Ausgleich. Der Rangwert bestimmt Platzierung und Paarungen. Bei Gleichstand entscheiden wie bisher die echte Punktedifferenz (ohne Ausgleich), danach Siege, danach der Name.",
            "Darstellung des Ausgleichs: Der Ausgleich steht klein und orange in Klammern hinter dem Rangwert, z. B. «10 (+10)» für einen Spieler mit 0 echten Punkten und 1 Spiel weniger bei 21 Punkten, oder «3 (+3)» bei 6 Games. Unter der Tabelle steht eine dezente Legende («(+N) Technischer Ausgleich für fehlende Spiele: ½ × 21 abgerundet = 10 pro fehlendem Spiel»), aber nur solange mindestens ein Spieler Ausgleichspunkte hat. Sobald der Spieler sein Spiel gespielt und eingetragen hat, zählt ausschliesslich seine erspielte Punktzahl; haben alle gleich viele Spiele, verschwinden Klammern und Legende ganz. Im Americano gibt es nie einen Ausgleich, die Spalte «Spiele» zeigt dort nur die tatsächlich gespielten Spiele.",
            "Mexicano, Spielzusammenstellung nach Spielzahl (Fairness-Regel): Bei jeder neuen Runde (offenes Turnier und je Gruppe, auch bei Random-Runden) werden zuerst die Spieler mit den wenigsten bisherigen Spielen eingeplant, etwa wer in der Vorrunde pausiert hat. Erst die übrigen Plätze füllen Spieler mit einem Spiel mehr, dort gilt weiter die Rangfolge (1+4 gegen 2+3). Ziel-Invariante: Nach jeder vollständig gespielten Runde ist der Unterschied der Spielzahl zwischen zwei Spielern derselben Gruppe möglichst 0 und jedenfalls höchstens 1, nie 2 oder mehr. Im Klick-Prototyp in Headless Chrome über alle Runden geprüft (Minimum und Maximum der gespielten Spiele nach jeder Runde, Differenz höchstens 1): 5 Spieler an 1 Platz haben nach 5 Runden alle exakt 4 Spiele, 6 Spieler an 1 Platz nach 3 Runden alle exakt 2 Spiele, 7 Spieler an 2 Plätzen nach 7 Runden alle 4 Spiele und 9 Spieler an 2 Plätzen nach 9 Runden alle 8 Spiele.",
            "Gruppen nach Spielstärke: Exakt wie auf dem Flyer (3 Grupos de 8 Pessoas separadas por nível técnico) unterstützt ein Turnier mehrere parallele Gruppen (z. B. Iniciante, Intermediário, Avançado) mit je eigener Tabelle und eigenen Plätzen.",
            "Paywall bei americano-padel.com: Die App verlangt für werbefreie Nutzung und Profi-Optionen ein Premium-Abo (ca. USD 4.99/Monat) sowie ein separates Club-Abo für eine eigene Club-Webseite (americano-padel.com/deinclub) mit Live-Turnieren, Siegerarchiv, Logo, Sponsoren und Buchungslink. Genau diese Funktionen bauen wir für Parahyba Padel dauerhaft kostenlos.",
          ]}
        />
      </Section>

      <Section heading="3a. Mexicano-Logik und Spezialformate (Auswahl im Setup und im Turniertag)">
        <Text>
          Bei Mexicano wählt der Organisator im Setup unter «Mexicano-Logik» eine von sechs Varianten: Klassisch, Partner-Rotation, Schweizer Mix, Rating-Elo, Super 8 oder Rei da Quadra (PT: Clássico, Rotação de duplas, Misto suíço, Rating Elo, Super 8, Rei da Quadra). Standard ist Klassisch. Im Turniertag lässt sich die Logik jederzeit für die kommenden Runden wechseln, die Vorschau der nächsten Runde übernimmt die neue Logik sofort. Ein «i» neben der Auswahl öffnet eine Info-Box mit sieben Reitern (sechs Varianten und «Vergleich»), jeweils mit Paarungslogik, Kurzbeispiel, grün markierten Stärken, orange markierten Schwächen und der Eignung bei grossem oder kleinem Spielstärke-Gefälle. Die Spielzahl-Fairness (Unterschied höchstens 1 Spiel) gilt für alle Varianten ausser dem festen Super-8-Plan, bei dem ohnehin alle gleich oft spielen.
        </Text>
        <BulletList
          items={[
            "Klassisch: Die aktiven Spieler werden nach Rang sortiert und je Platz zu viert eingeteilt, Rang 1 + 4 gegen Rang 2 + 3. Einfach und gut nachvollziehbar, aber Partner können sich wiederholen und Startpech wirkt länger nach.",
            "Partner-Rotation: Die aktiven Spieler werden so verteilt, dass die Strafpunkte möglichst klein sind: +1000 je früherem gemeinsamen Spiel als Partner, +120 je früherem Duell als Gegner, dazu kleine Strafen für ungleiche Teamstärke und für Abweichungen vom Rangblock. Beste Partner-Abwechslung, bei kleinem Gefälle am besten.",
            "Schweizer Mix: Runde 1 wie Klassisch. Runde 2 ist eine Eichrunde, in der die obere Hälfte (Sieger bzw. Stärkere aus R1) mit der unteren Hälfte gemischt wird, damit Startpech früh ausgeglichen wird. Ab Runde 3 wie Partner-Rotation.",
            "Rating-Elo: Ein verdecktes Elo-Rating (Start 1000, K = 32, Ergebnis anteilig nach Punkten) wird aus allen eingetragenen Spielen neu berechnet. Die aktiven Spieler werden nach Rating sortiert und mit derselben Kostensuche eingeteilt, mit Strafe für grosse Rating-Streuung im Team. Bei grossem Gefälle sehr gut. Das Rating ist nur in der Info-Box sichtbar, die Live-Tabelle bleibt unverändert.",
            "Super 8: Super 8 erfordert genau 8 Spieler. Es gibt genau 7 Runden nach einem festen Plan (Kreismethode), in denen jeder genau einmal mit jedem anderen als Partner spielt, also alle 28 möglichen Partnerpaare genau einmal vorkommen. Die Ergebnisse ändern die Paarungen nicht. Bei weniger oder mehr als 8 Spielern (z. B. 9 oder 12) ist Super 8 nicht möglich, dann ist Americano oder eine Mexicano-Variante zu wählen.",
            "Super 8, Erzwingung: Sobald Super 8 gewählt ist, stehen Min. Spieler und Max. Spieler fest auf 8. Ein weiterer Spieler lässt sich weder manuell noch per Screenshot oder Schnellliste hinzufügen, die Meldung lautet «Super 8 benötigt genau 8 Spieler (für andere Zahlen bitte Americano oder eine Mexicano-Variante wählen).» (PT: «Super 8 exige exatamente 8 jogadores (para outro número, escolha Americano ou uma variante Mexicano).»). Hat das Turnier weniger oder mehr als 8 Spieler, erscheint eine orange Warnung «Aktuell X von genau 8 Spielern» und «Turnier vorbereiten (Runde 1)» bleibt gesperrt, bis es genau 8 sind. Bei Gruppen braucht jede spielende Gruppe genau 8 Spieler, sonst nennt der Hinweis die betroffene Gruppe. Nachzügler im laufenden Super 8 sind gesperrt, mit kurzem Hinweis, weil der 7-Runden-Plan genau 8 Personen voraussetzt.",
            "Rei da Quadra: Platz-Leiter. Platz 1 ist der Rei-Platz (mit Badge «Rei»). Nach jeder Runde steigen die Gewinner eines Platzes einen Platz auf (die Gewinner von Platz 1 bleiben oben), die Verlierer steigen einen Platz ab (die Verlierer des untersten Platzes bleiben unten), bei Unentschieden bleiben beide Teams. Auf jedem Platz werden die 4 Spieler neu gemischt und frühere Partner getrennt. Bei nur einem offenen Platz gilt: Wer gewinnt, bleibt drauf, die Verlierer rotieren nach hinten. Gesperrte Plätze verkleinern die Leiter auf die offenen Plätze. Ohne Formel verständlich, sehr gesellig, Startpech korrigiert sich in 1 bis 2 Runden.",
          ]}
        />
        <Table
          columns={["Kriterium", "Klassisch", "Partner-Rotation", "Schweizer Mix", "Rating-Elo", "Super 8", "Rei da Quadra"]}
          rows={[
            ["Partner-Abwechslung", "gering", "sehr hoch", "hoch", "hoch", "maximal", "mittel"],
            ["Schutz vor Startpech", "gering", "mittel", "hoch", "hoch", "hoch", "hoch"],
            ["Nachvollziehbarkeit", "sehr hoch", "mittel", "mittel", "gering", "sehr hoch", "sehr hoch"],
            ["Wahre Spielstärke", "mittel", "gut", "gut", "sehr gut", "gering", "gut"],
            ["Grosses Gefälle", "anfällig", "anfällig", "gut", "sehr gut", "mittel", "gut"],
            ["Kleines Gefälle", "solide", "am besten", "gut", "wenig Nutzen", "sehr gut", "sehr gut"],
            ["Wann nutzen", "einfach", "ausgeglichen", "gemischt", "grosse Unterschiede", "nur genau 8 Spieler", "gesellig, Aufstieg"],
          ]}
        />
      </Section>

      <Section heading="3b. Americano-Varianten (Auswahl im Setup und im Turniertag)">
        <Text>
          Auch für Americano wählt der Organisator im Setup zwischen drei Varianten: Team-Americano (Standard), Einzel-Americano und Mixed / 2-Topf-Americano (PT: Team-Americano, Americano individual, Misto / 2 Potes). Ein «i» neben der Auswahl (im Setup und im Turniertag) öffnet eine Info-Box mit vier Reitern (drei Varianten und «Vergleich»), jeweils mit Paarungs- und Zähllogik, Kurzbeispiel, grün markierten Stärken, orange markierten Schwächen und Einschätzung zum Spielstärke-Gefälle. Im Americano steht der Spielplan schon vor Runde 1 fest und es gibt nie einen technischen Mexicano-Ausgleich in Klammern.
        </Text>
        <BulletList
          items={[
            "Team-Americano (Standard im Americano): Feste Paare spielen das gesamte Turnier zusammen (Reihenfolge der Spielerliste: 1+2, 3+4 usw., im Setup mit T1/T2-Badges und Vorschau sichtbar). Der feste Spielplan wird vorab nach der Kreismethode (Berger-Tabelle) berechnet, sodass jedes Team einmal gegen jedes andere spielt. Die Live-Tabelle zeigt feste Paar-Zeilen («Anna / Bruno») mit Spaltenkopf «Team» (PT: «Dupla») in derselben kompakten Spaltenreihenfolge (# | Team | Punkte/Games | +/- | S | (U) | N | Sp.). Bei ungerader Spielerzahl erscheint eine klare Warnung, welcher Spieler ohne Partner bleibt.",
            "Team-Americano, Vollrunde vs. ausgeglichener Teilspielplan: Über das optionale Feld «Max. Runden» (oder bei sehr grossen Feldern bzw. wenigen Plätzen) erkennt die App automatisch, ob alle Begegnungen in die verfügbaren Runden passen. Passen sie, zeigt der Status «Vollrunde: X Runden». Reicht das Rundenlimit nicht, baut die App automatisch einen ausgeglichenen Teilspielplan («Teilspielplan: Y von X Runden»): Alle Teams erhalten gleich viele Spiele (Unterschied höchstens 1), es gibt keine Rückspiele und Pausen werden gleichmässig verteilt.",
            "Einzel-Americano (Partner-Tausch / «jeder mit jedem»): Einzelwertung mit festem, vorab berechneten Partner-Tausch. Bei genau 8 Spielern auf 2 Plätzen entspricht der 7-Runden-Plan mathematisch dem Prinzip von Super 8 (jeder exakt 1× mit jedem anderen als Partner, 0 Wiederholungen), jedoch ohne die strikte 8-Spieler-Sperre. Bei allen anderen Spielerzahlen rotieren Partner und Pausen gleichmässig durch. Stärken: maximale Geselligkeit, kein Startpech. Schwächen: reagiert nicht auf die Spielstärke, bei grossen Feldern viele Runden nötig.",
            "Mixed / 2-Topf-Americano: Die Spieler werden im Setup in zwei Töpfe eingeteilt (Topf A und Topf B, Standard abwechselnd, per Klick auf A/B am Spieler änderbar), z. B. Frauen / Männer oder Stark / Einsteiger. Jedes Team besteht in jeder Runde aus genau 1 Spieler aus Topf A + 1 Spieler aus Topf B mit festem Partnerwechsel. Bei ungleicher Topfgrösse warnt die App deutlich vor längeren Pausen im grösseren Topf; mindestens 2 Spieler pro Topf sind nötig. Sehr gut bei grossem Spielstärke-Gefälle (Stark in A, Einsteiger in B) und für klassische Mixed-Runden.",
          ]}
        />
        <Table
          columns={["Kriterium", "Team-Americano (Standard)", "Einzel-Americano", "Mixed / 2-Topf-Americano"]}
          rows={[
            ["Partner-Format", "festes Paar (1+2, 3+4)", "rotiert frei", "1× Topf A + 1× Topf B"],
            ["Fester Plan vorab", "ja (Berger / Teilspielplan)", "ja", "ja"],
            ["Schutz vor Startpech", "hoch", "hoch", "hoch"],
            ["Nachvollziehbarkeit", "sehr hoch", "sehr hoch", "hoch"],
            ["Grosses Gefälle", "mittel (je nach Paar)", "mittel", "sehr gut"],
            ["Kleines Gefälle", "sehr gut", "sehr gut", "gut"],
            ["Wann nutzen", "feste Teams, Club-Standard", "jeder mit jedem, gesellig", "Mixed oder 2 Niveaus"],
          ]}
        />
      </Section>

      <Section heading="4. Anbindung an die Gripo-App">
        <Text>
          Die Recherche zu Gripo (gripo.com.br / Athleten-App gripo.app) zeigt: Gripo ist eine geschlossene brasilianische Club-Management-Plattform für Platzbuchungen, Bar/Comandas, Finanzen und Turniere. Eine öffentliche REST-API oder Webhooks für externe Turnier-Apps werden nicht angeboten (dokumentiert sind nur Zahlungsterminal-Integrationen für Stone, Vero und Cielo). Laut Gripo-FAQ können Club-Daten jedoch exportiert werden.
        </Text>
        <Callout lead="Pragmatische Lösung für Phase 2 (ohne API-Abhängigkeit)">
          Statt fragiler Schnittstellen bekommt der Organisator-Modus einen schnellen Listen-Import: (1) Copy-Paste aus Gripo oder WhatsApp (ein Spielername pro Zeile, automatische Bereinigung von Nummern und Leerzeichen) und (2) CSV-/Excel-Upload aus dem Gripo-Export inklusive Zuordnung in die Gruppen Iniciante, Intermediário und Avançado.
        </Callout>
        <Callout lead="Spieler-Import per Kamera oder Screenshot (OCR mit Auswahl-Checkliste)">
          Zusätzlich gibt es den Button «Screenshot / Foto» (PT: «Print / foto»), sowohl bei der Spielerliste im Turnier-Formular als auch beim Nachmelden im laufenden Turniertag. Der Organisator fotografiert eine Anmeldeliste oder wählt einen Screenshot aus Gripo oder WhatsApp. Die Texterkennung läuft zu 100 % gratis und offline-fähig direkt im Browser mit Tesseract.js (Portugiesisch und Deutsch), ohne API-Kosten und ohne Upload des Bildes auf einen Server (Datenschutz). Eine Heuristik im Browser filtert typische Störzeilen vor (Uhrzeiten, Telefonnummern, «Confirmados», Platzangaben, Emojis, Nummerierungen und bereits vorhandene Spieler). Danach zeigt die App immer eine Auswahl-Checkliste: echte Namen sind vorausgewählt, Störzeilen und Duplikate abgewählt und gekennzeichnet. Der Organisator kann jeden Eintrag an- oder abhaken, direkt korrigieren und bei aktiven Gruppen einer Gruppe zuweisen. «Ausgewählte übernehmen» (PT: «Adicionar selecionados») übernimmt nur die angehakten, neuen Spieler ohne Duplikate. Wichtig fürs Handy: Die Bildauswahl nutzt ein Dateifeld mit accept="image/*" OHNE das Attribut capture. Mit capture öffnet das Handy direkt nur die Kamera und lässt keinen Screenshot aus der Galerie wählen; ohne capture bieten iOS und Android sowohl «Fotomediathek / Screenshots» als auch «Foto aufnehmen / Kamera» an. Nach der Auswahl wird das Bild per FileReader bzw. URL.createObjectURL gelesen, als kleine Vorschau angezeigt und darunter die bearbeitbare Checkliste. Im Klick-Prototyp ist genau diese Auswahl mit Vorschau umgesetzt; die Namensliste ist dort ein Beispiel, ein kurzer Hinweis sagt, dass die echte Erkennung mit Tesseract.js erst in der fertigen App im Browser läuft. Zusätzlich gibt es den Ein-Klick-Button «Demo-Screenshot laden» (PT: «Carregar print de exemplo») zum schnellen Testen ohne Dateiauswahl.
        </Callout>
      </Section>

      <Section heading="5. Gratis-Architektur und Backend-Vergleich (Stand 2026)">
        <Text>
          Entscheidend für Parahyba Padel sind zwei Bedingungen: keine Kreditkarte (null Kostenrisiko) und kein automatisches Pausieren, damit geteilte Resultat-Links auch Wochen nach dem Turnier sofort laden.
        </Text>
        <Table
          columns={["Dienst", "Gratis-Limits (verifiziert 2026)", "Kreditkarte nötig?", "Pausen-Risiko", "Bewertung"]}
          rows={BACKEND_ROWS}
        />
        <Callout lead="Klare Empfehlung: Cloudflare Pages + Workers + D1 + Cloudinary Free" tone="success">
          Frontend und API laufen zusammen auf Cloudflare Pages (mit Pages Functions / Workers) auf deinem bestehenden Cloudflare-Gratiskonto. Alle Turnierdaten liegen in Cloudflare D1 (SQLite): 5 Mio. Reads/Tag, 100.000 Writes/Tag, 500 MB pro Datenbank, nie pausiert, keine Kreditkarte und sehr kurze Ladezeiten in Brasilien über die Cloudflare-Knoten in Fortaleza und São Paulo. Turnierfotos werden vor dem Upload direkt im Browser auf WebP (max. 1600 px auf der längsten Kante, Qualität 0,78, ca. 150 bis 250 KB) verkleinert und auf Cloudinary Free (25 Credits/Monat, keine Kreditkarte) gespeichert. Damit reichen 10 GB Speicher für über 40.000 Turnierfotos.
        </Callout>
        <Callout lead="Einmal-Link statt Mail-Server (0 CHF, keine Domain, keine Kreditkarte)" tone="success">
          Seit dem Entscheid vom 24.12.2026 verschickt die App keine Einladungen mehr selbst. Statt des früher geplanten E-Mail-PIN mit automatischem Versand über einen Gratis-Mailanbieter erzeugt die App einen persönlichen Einmal-Link. Diesen teilt der Super-Admin bzw. der Haupt-Organisator selbst über WhatsApp, die eigene E-Mail-App oder durch Kopieren, optional als Einmal-QR-Code vor Ort. Dafür braucht es keine Mail-API, keine eigene Domain und keine Kreditkarte. Details stehen in Abschnitt 2a.
        </Callout>
        <CodeBlock language="sql" maxHeight={520}>
          {SQL_SCHEMA}
        </CodeBlock>
      </Section>

      <Section heading="6. Offline-First und Berechnung im Browser">
        <Text>
          Grundsatz: Alle Turnier-Berechnungen laufen im Frontend, also direkt im Browser des Organisators. Das Backend in Cloudflare D1 speichert nur den fertigen Stand für den öffentlichen Link und die Club-TV-Ansicht. So funktioniert das ganze Turnier auch dann vollständig, wenn das Internet oder das Backend ausfällt.
        </Text>
        <Rows
          rows={[
            {
              lead: "Browser",
              title: "Reine Frontend-Logik",
              detail: "Americano-Rotation, Mexicano-Paarungen (1+4 gegen 2+3) inklusive optionaler Random-Runden, Rangliste und Tie-Breaker (Punkte inklusive Mexicano-Ausgleich, Punktedifferenz, Siege), die Spielzahl-Priorität bei der Rundenbildung und das Sperren von Plätzen sind deterministische TypeScript-Funktionen im Browser. Der Server rechnet nichts nach, er prüft nur die signierte Organisator-Sitzung und speichert.",
            },
            {
              lead: "PWA",
              title: "App startet auch ohne Netz",
              detail: "Ein Service Worker speichert App, Design und Logos im Browser-Cache. Der Turnierzustand und eine Sync-Warteschlange liegen lokal in IndexedDB und überstehen Neuladen, Bildschirmsperre und App-Neustart auf Handy und Computer.",
            },
            {
              lead: "Installation",
              title: "PWA auf dem Homescreen (wie bei Edovita und Travel Talk)",
              detail: "Parahyba Padel ist eine installierbare Progressive Web App. Ein Web App Manifest mit display: standalone sorgt dafür, dass die installierte App im Vollbild ohne Browser-Leiste startet, auf iOS und Android. Das Parahyba-Padel-App-Icon liegt in 192 px und 512 px vor, dazu ein Apple Touch Icon für den iPhone- und iPad-Homescreen. Im Hamburger-Menü (☰) gibt es für alle Rollen den Punkt «App installieren» mit dem Untertitel «Auf den Homescreen» (PT: «Instalar app», «Adicionar à tela inicial»), bei Zuschauern direkt im Menü. Auf Android und Desktop öffnet er über beforeinstallprompt den Installationsdialog des Browsers, auf iOS/Safari zeigt er eine kurze Anleitung: Teilen-Symbol tippen, dann «Zum Home-Bildschirm». Nach der Installation funktioniert die App dank Service Worker auch offline.",
            },
            {
              lead: "Online",
              title: "Sofort live für alle",
              detail: "Im Normalfall wird jede Änderung zuerst lokal gespeichert und sofort an Cloudflare D1 gesendet. Öffentlicher Link und TV-Ansicht sehen Resultate und Runden bei Americano und Mexicano direkt im Live-Stand.",
              status: { label: "Live synchronisiert", tone: "success" },
            },
            {
              lead: "Offline",
              title: "Ganzes Turnier lokal durchspielen",
              detail: "Ohne Verbindung erzeugt der Organisator Runden, trägt Resultate ein, berechnet die Tabelle und generiert die nächsten Americano- oder Mexicano-Runden komplett lokal. Nichts muss online gehen; jede Änderung landet in der Sync-Warteschlange.",
              status: { label: "Lokal gespeichert", tone: "warning" },
            },
            {
              lead: "Sync",
              title: "Automatisch nachsynchronisieren, ohne Konflikte",
              detail: "Sobald wieder Verbindung besteht (beim Ereignis «online» und beim nächsten Speichern), wird die Warteschlange automatisch an D1 gesendet. Zusätzlich gibt es den Button «Jetzt synchronisieren» und einen JSON-Notfall-Export des ganzen Turniers. Pro Organisator entscheidet eine fortlaufende Revisionsnummer. Weil mehrere Organisatoren gleichzeitig eintragen können, wird jedes Spiel einzeln gespeichert (matches-Zeile pro Spiel mit eigener Revision und Zeitstempel): Organisator A kann auf Quadra 1 und Organisator B auf Quadra 2 gleichzeitig Resultate eintragen, ohne sich gegenseitig zu überschreiben. Nur wenn zwei Organisatoren dasselbe Spiel ändern, gewinnt die neuere Änderung dieses Spiels, und die andere Person sieht einen kurzen Hinweis.",
            },
            {
              lead: "Zuschauer",
              title: "Verhalten bei öffentlichem Link und TV",
              detail: "Während der Organisator offline ist, zeigen öffentlicher Link und TV-Ansicht den letzten synchronisierten Stand mit dem Hinweis «Stand von» und Uhrzeit. Sobald der Sync durch ist, aktualisieren sie sich beim nächsten Auto-Refresh.",
            },
          ]}
        />
        <Callout lead="Demo im Klick-Prototyp" tone="info">
          Im Organisator-Modus des Prototyps gibt es einen Schalter zwischen «Online · Live synchronisiert» und «Offline testen». Im Offline-Modus zählt ein Zähler die offenen Änderungen hoch, während Punkte und neue Runden weiter lokal berechnet werden. Zurück auf Online oder «Jetzt synchronisieren» setzt den Zähler auf 0.
        </Callout>
      </Section>

      <Section heading="6a. Systemstatus und Gratis-Limits">
        <Text>
          Damit früh sichtbar wird, wenn sich ein Gratis-Limit nähert, bekommt die App einen Menüpunkt «Systemstatus / Limits» (PT: «Estado do sistema / Limites»). Er ist nur für Organisator und Super-Admin sichtbar, nie für Zuschauer. Im Klick-Prototyp zeigt er klar markierte Beispieldaten (Demo) mit einem Umschalter zwischen «Normal» und «Warnung (Demo)».
        </Text>
        <Text>
          Jede Kennzahl zeigt in der Ansicht «Systemstatus / Limits» ausdrücklich drei Felder: Stand (aktueller Verbrauch), Limit (Gratis-Grenze) und Reset (wann der Zähler wieder frei wird). Die Tabelle zeigt die Beispieldaten (Demo) im Zustand «Normal», in Klammern «Warnung (Demo)».
        </Text>
        <Text>
          Die täglichen Limits von D1 und Workers werden technisch einmal pro Tag zu einem festen Zeitpunkt zurückgesetzt. Die Ansicht «Systemstatus / Limits» rechnet diesen Zeitpunkt im Browser automatisch in die lokale Zeitzone des Geräts um und zeigt nur die Ortszeit samt Restzeit bis zum nächsten Reset, zum Beispiel «Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)» in João Pessoa oder «Täglich um 01:00 Uhr (Ortszeit, in 5 Std. 12 Min.)» in der Schweiz im Winter. Sommer- und Winterzeit werden dabei automatisch berücksichtigt, und die Anzeige passt sich an, wenn das Gerät in einer anderen Zeitzone ist.
        </Text>
        <Table
          columns={["Kennzahl", "Stand (Demo)", "Limit", "Reset"]}
          rows={[
            ["Cloudflare D1 Speicher (Datenbank)", "18 MB (410 MB)", "500 MB pro DB, 5 GB pro Account", "Kein Reset (dauerhaft, erst durch Löschen/Archivieren frei)"],
            ["Cloudflare D1 rowsRead pro Tag", "142.000 (4,3 Mio.)", "5 Mio. Reads pro Tag", "Täglich zur lokalen Uhrzeit des Browsers (z. B. «Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)»)"],
            ["Cloudflare D1 rowsWritten pro Tag", "4.800 (72.000)", "100.000 Writes pro Tag", "Täglich zur lokalen Uhrzeit des Browsers (z. B. «Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)»)"],
            ["Cloudflare Workers Requests pro Tag", "6.400 (68.000)", "100.000 Requests pro Tag", "Täglich zur lokalen Uhrzeit des Browsers (z. B. «Täglich um 21:00 Uhr (Ortszeit, in 5 Std. 12 Min.)»)"],
            ["Cloudinary Free (Fotos)", "4,2 Credits (19,5 Credits)", "25 Credits pro 30 Tage", "Rollendes 30-Tage-Fenster (ältester Tag fällt täglich raus, kein fixer Monats-Reset)"],
          ]}
        />
        <Rows
          rows={[
            {
              lead: "D1",
              title: "Cloudflare D1: Speicher und tägliche Abfragen",
              detail: "Über die Cloudflare GraphQL Analytics API (Dataset d1AnalyticsAdaptiveGroups) liefert der Worker databaseSizeBytes (Limit 500 MB pro Datenbank, 5 GB pro Account) sowie rowsRead (5 Mio. pro Tag) und rowsWritten (100.000 pro Tag). Zusätzlich enthalten D1-Abfragen im Feld meta die Zähler rows_read und rows_written, mit denen der Worker die Nutzung selbst mitzählen kann. Seit Februar 2025 setzt D1 die Tageslimits hart durch: Ist ein Limit erreicht, schlagen Abfragen bis zum täglichen Reset fehl.",
            },
            {
              lead: "Workers",
              title: "Cloudflare Workers: Requests pro Tag",
              detail: "Die tägliche Request-Zahl der Worker bzw. Pages Functions kommt ebenfalls aus der GraphQL Analytics API (workersInvocationsAdaptive) und wird gegen das Free-Limit von 100.000 Requests pro Tag gestellt. Statische Seiten und Dateien über Cloudflare Pages zählen nicht dazu und sind unbegrenzt. Auch hier gilt derselbe tägliche Reset.",
            },
            {
              lead: "Cloudinary",
              title: "Cloudinary Free: Fotos und 25 Credits",
              detail: "Der Admin-API-Endpunkt GET /usage liefert die verbrauchten Credits, aufgeteilt in Speicher (1 GB = 1 Credit), Bandbreite (1 GB = 1 Credit) und Transformationen (1.000 = 1 Credit), zusammen 25 Credits. Die Zählung läuft über ein rollendes 30-Tage-Fenster. Das Limit ist ein Soft-Limit, die Fotos fallen bei Überschreitung nicht sofort aus.",
            },
            {
              lead: "Kompression",
              title: "Automatische Bildkompression im Browser vor dem Upload",
              detail: "Jedes Turnierfoto wird vor dem Upload direkt im Browser des Organisators über ein <canvas> verkleinert: maximal 1600 px auf der längsten Kante unter Beibehaltung des Seitenverhältnisses, neu kodiert als WebP mit Qualität 0,78 (Fallback JPEG mit Qualität 0,80, falls der Browser kein WebP kann). Typische Handyfotos von 3 bis 8 MB schrumpfen so auf ca. 150 bis 250 KB. Weil das Bild neu gezeichnet wird, fallen die eingebetteten EXIF-Daten weg; Aufnahmedatum, GPS und Kameramodell gehen dabei aber nicht verloren (siehe «Aufnahmedatum und GPS erhalten»). Die Kompression passiert clientseitig vor dem Upload, dadurch sinken Speicher- und Bandbreiten-Credits bei Cloudinary Free und der mobile Datenverbrauch beim Upload. Im Klick-Prototyp ist die Hilfsfunktion compressImageForUpload(file) an die Foto-Auswahl (<input type=file>) der Turnier-Fotogalerie angebunden und zeigt nach dem Komprimieren den Hinweis «Automatisch komprimiert: 4,8 MB → 190 KB (WebP, max. 1600 px)» (PT: «Comprimida automaticamente: ...»). Die Ansicht «Systemstatus / Limits» weist unter Cloudinary Free ebenfalls auf diese Kompression hin.",
            },
            {
              lead: "Metadaten",
              title: "Aufnahmedatum und GPS erhalten (getrennt in D1 gespeichert)",
              detail: "Vor dem Verkleinern über das <canvas> liest der Browser mit der Hilfsfunktion readPhotoMetadata(file) das EXIF-Segment (APP1) der JPEG-Datei aus: DateTimeOriginal (sonst DateTime), die GPS-Koordinaten (Grad/Minuten/Sekunden plus N/S/E/W, auf 5 Nachkommastellen gerundet) und optional das Kameramodell (Make/Model). Diese wenigen Bytes pro Foto werden getrennt vom Bild in Cloudflare D1 gespeichert (photos.captured_at, gps_lat, gps_lng, camera_model) und in der Galerie beim Foto angezeigt. Dateien ohne EXIF (z. B. PNG oder Screenshots) führen nie zu einem Fehler; dort wird ersatzweise das Dateidatum angezeigt und als «Dateidatum» gekennzeichnet. Das ist robuster als eingebettete EXIF-Daten bei Cloudinary: fl_keep_iptc lässt sich nicht mit q_auto kombinieren, und WebP-Transformationen können EXIF-Daten verlieren. Ausserdem lassen sich die getrennt gespeicherten Werte direkt anzeigen, sortieren und gezielt für Zuschauer ausblenden. Datenschutz: Organisator und Super-Admin sehen Datum, GPS und Kamera immer. Für Zuschauer ist das GPS standardmässig verborgen (show_gps_public = 0); nur wenn der Organisator den Umschalter «GPS für Zuschauer sichtbar» (PT: «Mostrar GPS ao público») in der Galerie einschaltet, sehen Zuschauer die Koordinaten. Das Aufnahmedatum sehen Zuschauer immer, wenn es vorhanden ist. Im Klick-Prototyp (Version 0.9.11) ist das bereits eingebaut: Der Hinweis nach dem Upload lautet z. B. «Automatisch komprimiert: 5,1 MB → 696 KB (WebP, max. 1600 px) · Datum & GPS für D1 gesichert» (PT: «... · Data e GPS salvos no D1»).",
            },
            {
              lead: "Sicherheit",
              title: "Tokens nur im Worker, Ansicht nur für Organisator und Super-Admin",
              detail: "Das Cloudflare-API-Token und die Cloudinary-Zugangsdaten liegen ausschliesslich als Secrets im Cloudflare Worker, nie im Browser. Der Endpunkt für den Systemstatus prüft das Organisator- bzw. Super-Admin-Token und lehnt Zuschauer ab.",
            },
            {
              lead: "Sparsam",
              title: "Cache von 15 bis 60 Minuten",
              detail: "Der Worker speichert die abgefragten Zahlen 15 bis 60 Minuten im Cache und fragt die Anbieter nur bei Bedarf ab, wenn ein Organisator die Ansicht öffnet. So verbraucht die Überwachung selbst fast keine Requests.",
            },
            {
              lead: "Ampel",
              title: "Frühwarnung mit konkreten Hinweisen",
              detail: "Jede Kennzahl zeigt einen Fortschrittsbalken, Stand, Limit und Reset sowie eine farbige Ampel: Grün unter 60 %, Orange von 60 bis 85 %, Rot über 85 %. Bei Orange oder Rot erscheint ein konkreter Hinweis, zum Beispiel alte Test-Turniere löschen, Daten archivieren, Auto-Refresh drosseln oder alte Fotos entfernen.",
            },
          ]}
        />
      </Section>

      <Section heading="6b. Menü: aktuelles Turnier, eigene App-Seiten und direkte Aktionen bei Warnungen">
        <Text>
          Stand Klick-Prototyp Version 0.9.11. Vier zusammenhängende Verbesserungen betreffen das Menü und die Verwaltung der ganzen App.
        </Text>
        <Rows
          rows={[
            {
              lead: "Menü",
              title: "Aktuelles Turnier ganz oben im Menü",
              detail: "Gibt es ein aktuelles Turnier, steht es als erster Eintrag ganz oben im Menü, mit Status-Badge «Aktuell · Anmeldung offen», «Aktuell · Läuft» oder «Kürzlich abgeschlossen» (PT: «Atual · Inscrições abertas», «Atual · Em andamento», «Encerrado recentemente»). Ein Klick öffnet dieses Turnier. Die Regel ist als reine Hilfsfunktion getMenuCurrentTournament(tournaments, now) umgesetzt: (1) Ein Turnier, das noch nicht abgeschlossen ist (zur Anmeldung offen oder laufend), bleibt das aktuelle Turnier; gibt es mehrere, hat ein laufendes Turnier Vorrang, sonst das früheste bevorstehende offene. (2) Ist das letzte Turnier abgeschlossen und es gibt ein neueres Turnier (späteres Datum oder offen/laufend), bleibt das abgeschlossene Turnier am Abschlusstag oben; ab dem nächsten Kalendertag (Vergleich lokaler Daten) wechselt der Platz oben zum neueren Turnier. (3) Gibt es kein neueres Turnier, bleibt das abgeschlossene Turnier noch 7 Tage (eine Woche) nach dem Abschluss oben: Abschlusstag zählt als Tag 0, sichtbar solange weniger als 7 Tage vergangen sind. (4) Nach 7 Tagen verschwindet es aus dem oberen Platz und bleibt nur in der Turnier-Historie sichtbar. Test-Turniere zählen für diese Regel nicht.",
            },
            {
              lead: "Seiten",
              title: "Eigene App-Seiten statt Fenster im Turnier",
              detail: "«Systemstatus / Limits» öffnet sich nicht mehr als Fenster innerhalb eines Turniers, sondern als eigene Seite der ganzen App über alle Turniere, mit dem gleichen kompakten Kopf und dem Button «← Zurück zum Turnier». Die Seite bleibt nur für Organisator und Super-Admin erreichbar; wechselt man dort auf Zuschauer, kehrt die App zur Hauptansicht zurück. Beispieldaten (Demo), Umschalter «Normal» / «Warnung (Demo)», Ampel (Grün unter 60 %, Orange 60 bis 85 %, Rot über 85 %), Stand, Limit und Reset in lokaler Browser-Zeit bleiben erhalten. Ebenso ist die Versionshistorie eine eigene Seite mit «← Zurück».",
            },
            {
              lead: "Aktionen",
              title: "Jede Warnung führt direkt zur passenden Aktion",
              detail: "Keine Empfehlung endet ohne Handlungsmöglichkeit. Jede Kennzahl-Karte hat einen direkten Link: «Cloudinary Free» führt zu «Fotos verwalten →» (PT: «Gerenciar fotos»), «D1 rowsRead», «D1 rowsWritten» und «Workers Requests» führen zu «Cache & Aktualisierung →» (PT: «Cache e atualização») und heben dort den passenden Bereich hervor (Aktualisierung/Reads, Autosave/Writes, Cache/Polling), «D1 Speicher» führt über «Turnierdaten prüfen →» zum Archiv-Bereich. «Fotos verwalten» listet ältere abgeschlossene Turniere mit Fotoanzahl, Grösse, WebP-Vorschau, Aufnahmedatum, Kamera und GPS-Hinweis. Einzelne Fotos oder ganze Turniere lassen sich auswählen («Alle älteren Turnierfotos auswählen») und erst nach einer ausdrücklichen Bestätigung löschen. Danach zeigt ein Hinweis «X Fotos (Y MB) freigegeben · geschätzter Verbrauch angepasst», und der geschätzte Cloudinary-Verbrauch im Systemstatus sinkt. «Cache & Aktualisierung» erlaubt direkt: Zuschauer-Aktualisierungsintervall (15 s, 30 s, 60 s, Manuell), Cache-Dauer (10 s, 30 s, 2 Min., 5 Min.), komprimiertes Cachen der Live-Daten, Autosave-Takt bei Eingaben (Sofort, 1 s, 2 s) mit Erklärung zur Wirkung auf D1 rowsWritten, sowie «Archivieren / Detaildaten bereinigen» für ältere Turniere mit Bestätigung. Änderungen werden automatisch gespeichert, lassen sich auf Standard zurücksetzen und wirken als «Demo-Schätzung» auf die Warnkarten im Systemstatus.",
            },
            {
              lead: "Version",
              title: "Versionshistorie über die Versionsanzeige",
              detail: "Der eigene Menüpunkt «Versionshistorie» entfällt. Stattdessen ist die Versionsanzeige unten im Menü («Version 0.9.11 ›» / PT «Versão 0.9.11 ›») ein gut lesbarer, unterstrichener Link, der die eigene Seite «Versionshistorie» mit der vollständigen Historie öffnet.",
            },
          ]}
        />
      </Section>

      <Section heading="6c. TV-Modus beim aktuellen Turnier und Spielerfilter für Zuschauer (Version 0.9.11)">
        <Rows
          rows={[
            {
              lead: "Menü",
              title: "TV-Modus direkt unter dem aktuellen Turnier",
              detail: "Der bisherige eigene Menüeintrag «TV-Modus» unter «Turniere» entfällt in allen Rollen. Gibt es ein aktuelles Turnier (getMenuCurrentTournament liefert eines), steht «TV-Modus» (PT: «Modo TV») direkt unter der Karte des aktuellen Turniers ganz oben im Menü, auch bei Zuschauern. Gibt es kein aktuelles Turnier (zum Beispiel mehr als 7 Tage nach dem Abschluss ohne neueres Turnier), gibt es auch keinen TV-Modus-Eintrag im Menü. Ein Klick öffnet den TV-Modus des aktuellen Turniers, schliesst eine eventuell offene App-Seite und das Menü. Im TV-Modus ist der Eintrag als aktiv markiert.",
            },
            {
              lead: "Turnier",
              title: "TV-Modus aus dem aktuellen Turnier starten",
              detail: "In der Statuszeile des aktuellen Turniers steht neben «Link teilen» ein kompakter Button «TV-Modus» (PT: «Modo TV») mit TV-Symbol in den App-Farben. Er erscheint für Organisator, Super-Admin und Zuschauer in allen Phasen (Vor dem Start, Läuft, Abgeschlossen), aber nur, wenn das angezeigte Turnier das aktuelle Turnier ist, nicht bei älteren Turnieren aus der Übersicht und nicht bei Test-Turnieren. Ein Klick öffnet den TV-Modus direkt. Die einzeilige Kopfzeile der Plätze bleibt unverändert.",
            },
            {
              lead: "Rückweg",
              title: "Zurück nur über Menü und aktuelles Turnier",
              detail: "In der Kopfleiste des TV-Modus entfällt der Button «Zurück» (PT: «Voltar»). Der Hinweis zum Auto-Refresh mit Countdown und ETag sowie der Schalter EIN/AUS bleiben. Der Menü-Button im App-Header bleibt im TV-Modus sichtbar; ein Klick auf die Karte des aktuellen Turniers im Menü verlässt den TV-Modus und öffnet die normale Turnieransicht. Auch «TV-Modus», «Turniere», «Neues Turnier erfassen», «Systemstatus / Limits» und «Version 0.9.11 ›» funktionieren aus dem TV-Modus.",
            },
            {
              lead: "Zuschauer",
              title: "Teilnehmer filtern in der Zuschauer-Ansicht",
              detail: "Zuschauer sehen auf der Turnierseite unter der Statuszeile ein kompaktes Suchfeld «Teilnehmer filtern...» (PT: «Filtrar jogador...»). Die Suche ignoriert Gross- und Kleinschreibung sowie Akzente, «joao» findet also «João». Ein aktiver Filter zeigt nur Spiele mit diesem Spieler: aktuelle Spiele (vor dem Start die ersten Spiele, nach dem Abschluss die letzten Spiele im Querformat), die Vorschau der nächsten Runde und die bisherigen bzw. alle Runden, die sich dabei automatisch aufklappen. Darüber stehen die Trefferzahl (zum Beispiel «3 Spiele gefunden für «raf»») und «Zurücksetzen» (PT: «Limpar») sowie ein «×» im Feld. Hat ein Bereich kein Spiel dieses Spielers, steht dort «Keine Spiele für «…»» (PT: «Sem jogos para «…»»). Der gesuchte Name ist in den Spielen hervorgehoben. Beim Antippen des Feldes erscheinen Spieler als Vorschläge zum Antippen, und ein Tipp auf einen Spielernamen in einem Spiel setzt den Filter direkt. Der TV-Modus bleibt ohne Suchfeld und ungefiltert; Organisator und Super-Admin sehen den Filter nicht.",
            },
          ]}
        />
      </Section>

      <Section heading="7. Staging, Versionierung und Rollback (inkl. PWA-Fallback)">
        <Text>
          Neue Versionen werden zuerst auf einer eigenen, gratis Test-Umgebung geprüft und erst danach für den Club freigegeben. Falls eine Version trotzdem Probleme macht, gibt es zwei Rückwege: serverseitig den Rollback bei Cloudflare Pages auf jeden früheren Stand und direkt im Browser den Rücksprung der PWA auf die zuletzt stabile Version.
        </Text>
        <Rows
          rows={[
            {
              lead: "Baustein 1",
              title: "Gratis-Test-Umgebung (Preview und Staging)",
              detail: "Cloudflare Pages erstellt automatisch und gratis für jeden Branch und jeden Pull Request eine eigene Preview-URL (https://<branch>.parahyba-padel.pages.dev). Der Branch staging bekommt eine feste Staging-URL. Staging nutzt eine eigene, komplett getrennte Gratis-D1-Datenbank (parahyba-padel-staging), damit Tests vor dem Merge auf main niemals echte Club-Daten berühren. Erst wenn Patrick auf Staging zufrieden ist, wird der Stand nach main übernommen und geht in Produktion.",
              status: { label: "Gratis", tone: "success" },
            },
            {
              lead: "Baustein 2",
              title: "Sofort-Rollback auf jede frühere Version (Server-Seite)",
              detail: "Jede Freigabe erhält eine semantische Version (v1.0.0, v1.0.1, v1.0.2) als Git-Tag, und die Version steht sichtbar im App-Footer. Cloudflare Pages bewahrt frühere Production-Deployments auf und erlaubt einen 1-Klick-Rollback im Dashboard, alternativ per GitHub Actions oder CLI, auf jeden älteren Stand in Sekunden und komplett gratis.",
            },
            {
              lead: "Datenbank-Regel",
              title: "Expand-and-Contract für D1-Migrationen",
              detail: "Migrationen bleiben strikt abwärtskompatibel: Neue Spalten und Tabellen werden nur additiv hinzugefügt, alte Spalten werden nicht im selben Release gelöscht, sondern erst in einem späteren Release, wenn keine ältere Version sie mehr braucht. So läuft eine zurückgerollte Version (z. B. v1.0.1) problemlos weiter mit den aktuellen Daten. Vor jeder Migration in Produktion wird zusätzlich ein D1-Export bzw. Time Travel als Sicherung genutzt.",
              status: { label: "Pflicht", tone: "warning" },
            },
            {
              lead: "Baustein 3",
              title: "Kein Zwangs-Update während eines Turniers",
              detail: "Neue Versionen lädt der Service Worker im Hintergrund. Der Organisator sieht einen dezenten Hinweis «Version 1.0.2 verfügbar: jetzt aktualisieren» und entscheidet selbst, wann er wechselt, nie mitten in einer laufenden Runde.",
            },
            {
              lead: "Baustein 3",
              title: "Lokaler Fallback auf die Vorversion (v1.0.2 auf v1.0.1)",
              detail: "Der Service Worker behält den Cache der letzten stabilen Version (app-shell-v1.0.1) neben der neuen (app-shell-v1.0.2). Im Menü und bei einem Startfehler oder Crash-Fallback gibt es «Vorherige Version (v1.0.1) wiederherstellen». Damit liefert der Service Worker sofort wieder die lokal gespeicherte v1.0.1 aus, auch ohne Netz. Die lokalen Turnierdaten in IndexedDB bleiben unangetastet; das Datenformat in IndexedDB bleibt deshalb ebenfalls abwärtskompatibel.",
            },
            {
              lead: "Versionsanzeige",
              title: "Versionslabel im Menü-Footer & Versionshistorie",
              detail: "Unten im App-Menü steht für alle Rollen (Zuschauer, Organisator, Super-Admin) klein, aber klar lesbar die aktuelle Version (z. B. «Version 0.9.11» / PT «Versão 0.9.11»). Seit Version 0.9.9 ist diese Versionsanzeige ein Link und öffnet die eigene Seite «Versionshistorie» (PT: «Histórico de versões»), eine übersichtliche Chronik mit der neuesten Version oben; einen eigenen Menüpunkt dafür gibt es nicht mehr. Dabei werden zwei Eintragstypen mit klaren Badges unterschieden: «Neue Funktion / Änderung» (grün, mit Stichpunkten zu sichtbaren Neuerungen für Nutzer) und «Technisches Update» (dezent grau-blau, einzeilig für reine Library- und Abhängigkeits-Updates ohne Bedienungsänderung).",
              status: { label: "Neu", tone: "success" },
            },
            {
              lead: "Grenze",
              title: "Lokal nur aktuelle und letzte stabile Version",
              detail: "Im Browser werden bewusst nur die aktuelle und die letzte stabile Version gehalten, damit der Cache klein bleibt und iOS/Safari nichts unerwartet löscht. Für den Rücksprung auf beliebig ältere Stände für alle Nutzer ist der Cloudflare-Pages-Rollback zuständig. Nach einem Server-Rollback lädt die PWA beim nächsten Online-Start wieder die vom Server ausgelieferte Version.",
            },
          ]}
        />
      </Section>

      <Section heading="8. Design-System aus den Flyern und Umsetzungsplan">
        <Text>
          Das visuelle Erscheinungsbild übernimmt direkt die beiden Parahyba-Padel-Flyer: tiefes Marineblau als ruhige Bühne, leuchtendes Orange für aktive Buttons, Kartenrahmen und Spielstände, weisse fette Typografie für maximale Lesbarkeit auf Handy und Club-TV sowie Padelball-Gelbgrün als Live-Signal.
        </Text>
        <Properties
          items={[
            { label: "Hintergrund (Marineblau)", value: "#051338 bis #0A1F56" },
            { label: "Primärakzent (Orange)", value: "#F78812 und #FF9B1A (Rahmen, Buttons, Runden-Badges)" },
            { label: "Live-Akzent (Padelball)", value: "#D8F028 (Live-Punkt, Gewinner-Highlight)" },
            { label: "Text und Kontrast", value: "#FFFFFF (Überschriften/Werte) und #C9D8F5 (Nebentexte)" },
            { label: "Tech-Stack & Repo-Regeln", value: "TypeScript, React/Vite als PWA (Service Worker, IndexedDB) + Cloudflare Pages Functions, nur pnpm mit minimumReleaseAge: 5760 (4 Tage), Dependabot 4-Tage-Cooldown, Sicherheitsprüfung nach jeder Codeänderung" },
          ]}
        />
        <Steps
          steps={[
            {
              title: "Phase 1: MVP für eintägige Turniere (Turnier-Kern, Rollen, Club-TV und Offline-First)",
              detail: "GitHub-Repo Parahyba-Padel auf Englisch anlegen, Cloudflare Pages + D1 anbinden, Organisator-Modus (Erfassung für eintägige Turniere mit Zählweise Games/Punkte, optionalen Gruppen, Plätzen mit Namen und Nachmelden von Spielern + schnelle Handy-Eingabe, Spieler-Import per Kamera oder Screenshot mit Tesseract.js und Auswahl-Checkliste), zweisprachige Oberfläche PT-BR/DE, Super-Admin-Zugang mit Gesamtübersicht und Test-Isolation (is_test), Americano- und Mexicano-Engine komplett im Browser, öffentlicher Nur-Lese-Link und 16:9-TV-Ansicht mit 15s-Auto-Refresh, dazu PWA mit Service Worker, IndexedDB, Sync-Warteschlange und Revisionsnummer für den automatischen Sync, sowie persönliche Einmal-Links für Haupt-Organisator und Co-Organisatoren, selbst per WhatsApp oder E-Mail geteilt, mit zweistufiger Aktivierung und signierter Sitzung (tournament_organizers und tournament_invites, ohne Mail-Server).",
            },
            {
              title: "Phase 2: Turnierfotos und Sieger-Archiv",
              detail: "Automatische clientseitige Kompression vor dem Upload (max. 1600 px, WebP Qualität 0,78, Fallback JPEG 0,80, ca. 150 bis 250 KB), Auslesen von Aufnahmedatum, GPS und Kameramodell aus EXIF vor der Kompression und getrennte Speicherung in D1 (mit Datenschutz-Umschalter «GPS für Zuschauer sichtbar», Standard aus), Upload auf Cloudinary Free (nur im Admin-Modus), Galerie auf dem öffentlichen Resultat-Link und Club-Übersicht aller bisherigen Turniere.",
            },
            {
              title: "Phase 3: Gripo-Import, Mehrsprachigkeit und Extras",
              detail: "Copy-Paste- und CSV-Import für Gripo-Listen als Ergänzung zum Screenshot-Scan aus Phase 1, optional Englisch zusätzlich zu PT-BR/DE, optional Super Mexicano und Team Americano sowie Export als PDF/Bild für Instagram Stories im Flyer-Stil.",
            },
            {
              title: "Spätere Phase (Roadmap): Mehrtägige Team-Turniere",
              detail: "Mehrtägige Turniere mit festen Teams und grossen Teilnehmerfeldern, mit optimaler Zeit- und Platzplanung über mehrere Tage. Phase 1 und 2 konzentrieren sich bewusst auf eintägige, kurze Tagesturniere.",
            },
          ]}
        />
      </Section>
    </Page>
  );
}
