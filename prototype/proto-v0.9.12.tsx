import {
  Fragment,
  useState,
  useMemo,
  useEffect,
  useRef,
  ChangeEvent,
  KeyboardEvent,
  CSSProperties,
  FocusEvent,
  MouseEvent,
} from "grok/canvas";

type FormatType = "americano" | "mexicano";
type GroupName = string; // stable group id
type DropSpot = { group: string; index: number; twoCol: boolean };
interface CardDragState {
  player: string;
  sx: number;
  sy: number;
  active: boolean;
  mouse: boolean;
  fromHandle: boolean;
  moved: boolean;
  timer?: ReturnType<typeof setTimeout> | null;
}
interface GroupDef {
  id: GroupName;
  name: string;
  active: boolean;
}
type ViewId = "overview" | "setup" | "live" | "public" | "tv";
type Phase = "upcoming" | "live" | "finished";
type ScorePicker = { matchId: string; team: "A" | "B"; value: number; cx: number; cy: number; left: number; top: number; cols: number; cell: number; vertical: boolean };
type PickDrag = { active: boolean; moved: boolean; sx: number; sy: number; hover: number | null };
type RoleId = "viewer" | "organizer" | "superadmin";
type Lang = "de" | "pt";
type ScoreUnit = "games" | "points";
type ScoreMode = "total" | "target";

const INITIAL_GROUP_DEFS: GroupDef[] = [
  { id: "g-iniciante", name: "Iniciante", active: false },
  { id: "g-intermediario", name: "Intermediário", active: false },
  { id: "g-avancado", name: "Avançado", active: false },
];

interface OverviewTournament {
  id: string;
  title: string;
  date: string;
  format: string;
  status: "Laufend" | "Abgeschlossen" | "Entwurf";
  players: number;
  isTest: boolean;
}

const INITIAL_TOURNAMENTS: OverviewTournament[] = [
  { id: "t1", title: "Torneio Americano Solidário", date: "19/12/2026 · 16h30", format: "Mexicano", status: "Laufend", players: 24, isTest: false },
  { id: "t2", title: "Jogo Aula com Professor Germán", date: "18/12/2026 · 18h00", format: "Americano", status: "Abgeschlossen", players: 8, isTest: false },
  { id: "t3", title: "Test-Turnier Mexicano (Patrick)", date: "21/12/2026", format: "Mexicano", status: "Laufend", players: 8, isTest: true },
  { id: "h2", title: "Quarta do Padel Parahyba", date: "09/12/2026 · 19h00", format: "Mexicano", status: "Abgeschlossen", players: 16, isTest: false },
  { id: "h3", title: "Torneio de Dezembro", date: "05/12/2026 · 15h00", format: "Americano", status: "Abgeschlossen", players: 20, isTest: false },
  { id: "h4", title: "Copa Parahyba Novembro", date: "28/11/2026 · 09h00", format: "Mexicano", status: "Abgeschlossen", players: 24, isTest: false },
  { id: "h5", title: "Americano Iniciante Novembro", date: "15/11/2026 · 10h00", format: "Americano", status: "Abgeschlossen", players: 12, isTest: false },
];

interface MatchItem {
  id: string;
  round: number;
  court: number;
  teamA: [string, string];
  teamB: [string, string];
  scoreA: number;
  scoreB: number;
  completed: boolean;
  group?: string; // group id for per-group rounds (undefined = open tournament)
  queued?: boolean; // moved onto an occupied court: plays after the match that is currently on that court
}

interface StandingRow {
  rank: number;
  player: string;
  points: number;
  diff: number;
  wins: number;
  draws: number;
  losses: number;
  played: number;
  comp: number; // Mexicano: technical compensation points (already included in points)
}

interface DemoPhoto {
  id: string;
  title: string;
  subtitle: string;
  sizeKb: number;
  accent: string;
  tag: string;
  previewUrl?: string;
  capturedAt?: string | null; // "DD.MM.YYYY HH:MM" from EXIF DateTimeOriginal (or file date)
  capturedAtIsFileDate?: boolean;
  gpsLat?: number | null;
  gpsLng?: number | null;
  camera?: string | null;
  showGpsPublic?: boolean;
}

const INITIAL_PLAYERS: string[] = [
  "Lucas M.",
  "Rafael S.",
  "Camila R.",
  "Bruno T.",
  "Mariana L.",
  "Diego P.",
  "Fernanda C.",
  "Thiago A.",
];

const AMERICANO_8_SCHEDULE: Array<[[number, number], [number, number], [number, number], [number, number]]> = [
  [[0, 1], [2, 3], [4, 5], [6, 7]],
  [[0, 2], [4, 6], [1, 3], [5, 7]],
  [[0, 3], [5, 6], [1, 2], [4, 7]],
  [[0, 4], [1, 5], [2, 6], [3, 7]],
  [[0, 5], [2, 7], [1, 4], [3, 6]],
  [[0, 6], [3, 5], [1, 7], [2, 4]],
  [[0, 7], [1, 6], [2, 5], [3, 4]],
];

const INITIAL_PHOTOS: DemoPhoto[] = [
  {
    id: "p1",
    title: "Pódio Grupo Intermediário",
    subtitle: "Quadra Central · 19/12",
    sizeKb: 192,
    accent: "#F78812",
    tag: "Siegerfoto",
    capturedAt: "19.12.2026 18:14",
    gpsLat: -7.1195,
    gpsLng: -34.845,
    camera: "Apple iPhone 15",
  },
  {
    id: "p2",
    title: "Matchball auf Quadra 1",
    subtitle: "Runde 3 · 14:10",
    sizeKb: 168,
    accent: "#D8F028",
    tag: "Action",
    capturedAt: "19.12.2026 14:10",
    gpsLat: -7.11962,
    gpsLng: -34.84491,
    camera: "samsung SM-S921B",
  },
  {
    id: "p3",
    title: "Torneio Solidário Gruppenfoto",
    subtitle: "24 Teilnehmer + Spielzeugspende",
    sizeKb: 214,
    accent: "#38BDF8",
    tag: "Club",
  },
];

interface RoundConfig {
  courts: number;
  groups: GroupName[];
  playerGroups: Record<string, GroupName>;
  initialScores?: Array<[number, number]>;
  random?: boolean; // Mexicano: random round instead of pairing by standings
  priorities?: Record<string, number[]>;
  closed?: number[]; // temporarily closed courts (rain/weather): never used for new rounds
  algo?: MexAlgo; // Mexicano pairing logic (default classic)
  history?: MatchItem[]; // matches used for partner/opponent history and Elo (played matches only are counted)
  amAlgo?: AmAlgo; // Americano variant (default team)
  amMaxRounds?: number | null;
  amPools?: Record<string, "A" | "B">;
}

// Americano partner rotation for 4 players on one court (3 rounds, everyone pairs with everyone)
const AMERICANO_4: Array<[[number, number], [number, number]]> = [
  [[0, 1], [2, 3]],
  [[0, 2], [1, 3]],
  [[0, 3], [1, 2]],
];


type MexAlgo = "classic" | "rotation" | "swiss" | "elo" | "super8" | "rei";
type PairCtx = { algo: MexAlgo; history: MatchItem[]; amAlgo?: AmAlgo; amMaxRounds?: number | null; amPools?: Record<string, "A" | "B"> };

type AmAlgo = "team" | "single" | "mixed";

type CompressedImage = { blob: Blob; originalBytes: number; compressedBytes: number; width: number; height: number; format: "webp" | "jpeg"; originalWidth: number; originalHeight: number };

type PhotoMetadata = { capturedAt: string | null; capturedAtIsFileDate: boolean; gpsLat: number | null; gpsLng: number | null; camera: string | null };

function formatExifDateTime(raw: string | null): string | null {
  if (!raw) return null;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/.exec(raw.trim());
  if (!m) return null;
  if (m[1] === "0000" || m[2] === "00" || m[3] === "00") return null;
  return m[3] + "." + m[2] + "." + m[1] + " " + m[4] + ":" + m[5];
}

function formatFileDateTime(ms: number): string | null {
  if (!ms || !isFinite(ms)) return null;
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return p(d.getDate()) + "." + p(d.getMonth() + 1) + "." + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}

// Reads DateTimeOriginal (0x9003), DateTime (0x0132), GPS IFD (0x8825) and Make/Model (0x010F/0x0110)
// from the JPEG APP1 EXIF segment. Must run BEFORE compressImageForUpload, because drawing onto a canvas strips EXIF.
// Never throws: non-JPEG or EXIF-less files fall back to the file date (or nulls).
async function readPhotoMetadata(file: File): Promise<PhotoMetadata> {
  const out: PhotoMetadata = { capturedAt: null, capturedAtIsFileDate: false, gpsLat: null, gpsLng: null, camera: null };
  try {
    const buf = await file.arrayBuffer();
    const dv = new DataView(buf);
    const len = dv.byteLength;
    let tiff = -1;
    if (len > 4 && dv.getUint16(0) === 0xffd8) {
      let off = 2;
      while (off + 4 <= len) {
        if (dv.getUint8(off) !== 0xff) break;
        let marker = dv.getUint8(off + 1);
        while (marker === 0xff && off + 2 < len) { off += 1; marker = dv.getUint8(off + 1); }
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
        if (marker === 0xda || marker === 0xd9) break;
        const size = dv.getUint16(off + 2);
        if (size < 2) break;
        if (marker === 0xe1 && off + 10 <= len && dv.getUint32(off + 4) === 0x45786966 && dv.getUint16(off + 8) === 0) {
          tiff = off + 10;
          break;
        }
        off += 2 + size;
      }
    }
    if (tiff >= 0 && tiff + 8 <= len) {
      const bo = dv.getUint16(tiff);
      const le = bo === 0x4949;
      if ((le || bo === 0x4d4d) && dv.getUint16(tiff + 2, le) === 42) {
        const u16 = (o: number) => (o >= 0 && o + 2 <= len ? dv.getUint16(o, le) : 0);
        const u32 = (o: number) => (o >= 0 && o + 4 <= len ? dv.getUint32(o, le) : 0);
        const typeSize: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
        type Entry = { type: number; count: number; data: number };
        const readIfd = (ifdOff: number): Record<number, Entry> => {
          const res: Record<number, Entry> = {};
          const base = tiff + ifdOff;
          if (ifdOff <= 0 || base + 2 > len) return res;
          const n = Math.min(u16(base), 512);
          for (let i = 0; i < n; i++) {
            const e = base + 2 + i * 12;
            if (e + 12 > len) break;
            const tag = u16(e);
            const type = u16(e + 2);
            const count = u32(e + 4);
            const bytes = (typeSize[type] || 1) * count;
            res[tag] = { type, count, data: bytes <= 4 ? e + 8 : tiff + u32(e + 8) };
          }
          return res;
        };
        const ascii = (en?: Entry): string | null => {
          if (!en || en.data < 0) return null;
          let s = "";
          for (let i = 0; i < en.count && en.data + i < len; i++) {
            const c = dv.getUint8(en.data + i);
            if (c === 0) break;
            s += String.fromCharCode(c);
          }
          s = s.trim();
          return s ? s : null;
        };
        const rationals = (en?: Entry): number[] => {
          const r: number[] = [];
          if (!en || en.type !== 5) return r;
          for (let i = 0; i < en.count; i++) {
            const o = en.data + i * 8;
            if (o + 8 > len) break;
            const num = u32(o);
            const den = u32(o + 4);
            r.push(den ? num / den : 0);
          }
          return r;
        };
        const ifd0 = readIfd(u32(tiff + 4));
        let exifDate: string | null = null;
        if (ifd0[0x8769]) {
          const exifIfd = readIfd(u32(ifd0[0x8769].data));
          exifDate = formatExifDateTime(ascii(exifIfd[0x9003]));
        }
        out.capturedAt = exifDate || formatExifDateTime(ascii(ifd0[0x0132]));
        const make = ascii(ifd0[0x010f]);
        const model = ascii(ifd0[0x0110]);
        if (model && make && model.toLowerCase().indexOf(make.toLowerCase()) === 0) out.camera = model;
        else if (make || model) out.camera = [make, model].filter((x) => !!x).join(" ");
        if (ifd0[0x8825]) {
          const gps = readIfd(u32(ifd0[0x8825].data));
          const dms = (vals: number[]) => (vals.length ? vals[0] + (vals[1] || 0) / 60 + (vals[2] || 0) / 3600 : null);
          const latRef = (ascii(gps[0x0001]) || "N").toUpperCase();
          const lngRef = (ascii(gps[0x0003]) || "E").toUpperCase();
          let lat = dms(rationals(gps[0x0002]));
          let lng = dms(rationals(gps[0x0004]));
          if (lat !== null && lng !== null && isFinite(lat) && isFinite(lng) && !(lat === 0 && lng === 0) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
            if (latRef.charAt(0) === "S") lat = -lat;
            if (lngRef.charAt(0) === "W") lng = -lng;
            out.gpsLat = Math.round(lat * 1e5) / 1e5;
            out.gpsLng = Math.round(lng * 1e5) / 1e5;
          }
        }
      }
    }
  } catch {
    // ignore: metadata is optional
  }
  if (!out.capturedAt) {
    try {
      const fd = formatFileDateTime(file.lastModified);
      if (fd) { out.capturedAt = fd; out.capturedAtIsFileDate = true; }
    } catch {
      // ignore
    }
  }
  return out;
}

// Client-side compression before upload: max. 1600 px on the longest edge, WebP quality 0.78, JPEG 0.80 fallback.
// Drawing onto a canvas strips EXIF; readPhotoMetadata(file) therefore runs before compression and the fields are stored separately in D1.
async function compressImageForUpload(file: File, maxEdge = 1600, webpQuality = 0.78, jpegQuality = 0.8): Promise<CompressedImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("image decode failed"));
      im.src = url;
    });
    const ow = img.naturalWidth || img.width;
    const oh = img.naturalHeight || img.height;
    const scale = Math.min(1, maxEdge / Math.max(ow, oh));
    const w = Math.max(1, Math.round(ow * scale));
    const h = Math.max(1, Math.round(oh * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.drawImage(img, 0, 0, w, h);
    const toBlob = (type: string, q: number) => new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), type, q));
    let blob = await toBlob("image/webp", webpQuality);
    let format: "webp" | "jpeg" = "webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await toBlob("image/jpeg", jpegQuality);
      format = "jpeg";
    }
    if (!blob) throw new Error("encode failed");
    return { blob, originalBytes: file.size, compressedBytes: blob.size, width: w, height: h, format, originalWidth: ow, originalHeight: oh };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function getLocalDailyResetLabel(lang: "de" | "pt"): string {
  const now = new Date();
  const nextUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  let time = "";
  try {
    time = new Intl.DateTimeFormat(lang === "de" ? "de-CH" : "pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(nextUtc);
  } catch {
    time = String(nextUtc.getHours()).padStart(2, "0") + ":" + String(nextUtc.getMinutes()).padStart(2, "0");
  }
  const totalMin = Math.max(0, Math.ceil((nextUtc.getTime() - now.getTime()) / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (lang === "pt") return "Diário às " + time + " (hora local, em " + h + " h " + m + " min)";
  return "Täglich um " + time + " Uhr (Ortszeit, in " + h + " Std. " + m + " Min.)";
}

function formatPhotoSize(bytes: number, lang: "de" | "pt"): string {
  const dec = lang === "de" ? "," : ",";
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1).replace(".", dec) + " MB";
  return Math.max(1, Math.round(bytes / 1024)) + " KB";
}


// ---- v0.9.9: current tournament at the top of the menu ----
type MenuTournamentStatus = "open" | "running" | "done";
interface MenuTournament {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD (local tournament date)
  status: MenuTournamentStatus;
  completedAt?: string; // YYYY-MM-DD local completion date
  format: string;
  isTest?: boolean;
}
type MenuCurrentKind = "open" | "running" | "recent";
interface MenuCurrentResult {
  tournament: MenuTournament;
  kind: MenuCurrentKind;
}

function menuDayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map((x) => parseInt(x, 10));
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
function menuLocalIso(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return now.getFullYear() + "-" + p(now.getMonth() + 1) + "-" + p(now.getDate());
}
function menuCompletedIso(t: MenuTournament): string {
  return t.completedAt || t.date;
}

// Rule:
// 1. A tournament that is not completed (open for registration or running) is always the current one.
//    If several exist: prefer a running one, otherwise the earliest upcoming open one.
// 2. If the latest tournament is completed:
//    - if a newer tournament exists (later date, or open/running): on the completion day the finished one stays on top,
//      from the next calendar day the newer tournament takes the top slot.
//    - if no newer tournament exists: the finished one stays on top for 7 days after completion
//      (completion day = day 0, visible while fewer than 7 days have passed), afterwards it only appears in the history.
function getMenuCurrentTournament(tournaments: MenuTournament[], now: Date): MenuCurrentResult | null {
  const list = tournaments.filter((t) => !t.isTest);
  const today = menuDayNumber(menuLocalIso(now));
  const byDate = (a: MenuTournament, b: MenuTournament) => a.date.localeCompare(b.date);
  const running = list.filter((t) => t.status === "running").sort(byDate);
  if (running.length) return { tournament: running[0], kind: "running" };
  const open = list.filter((t) => t.status === "open").sort(byDate);
  const done = list.filter((t) => t.status === "done").sort((a, b) => menuCompletedIso(b).localeCompare(menuCompletedIso(a)) || b.date.localeCompare(a.date));
  if (!done.length) return open.length ? { tournament: open[0], kind: "open" } : null;
  const latest = done[0];
  // An open tournament that is not newer than the latest completed one is simply the current tournament.
  const newerOpen = open.filter((t) => t.date > latest.date);
  if (open.length && !newerOpen.length) return { tournament: open[0], kind: "open" };
  const daysSince = today - menuDayNumber(menuCompletedIso(latest));
  const newer = list.filter((t) => t.id !== latest.id && t.date > latest.date).sort((a, b) => b.date.localeCompare(a.date));
  if (newer.length) {
    if (daysSince < 1) return { tournament: latest, kind: "recent" };
    const next = newer[0];
    if (next.status !== "done") return { tournament: next, kind: next.status === "running" ? "running" : "open" };
    const d2 = today - menuDayNumber(menuCompletedIso(next));
    return d2 < 7 ? { tournament: next, kind: "recent" } : null;
  }
  return daysSince < 7 ? { tournament: latest, kind: "recent" } : null;
}

const MENU_DEMO_PAST: MenuTournament[] = [
  { id: "h1", title: "Jogo Aula com Professor Germán", date: "2026-12-18", status: "done", completedAt: "2026-12-18", format: "Americano" },
  { id: "h2", title: "Quarta do Padel Parahyba", date: "2026-12-09", status: "done", completedAt: "2026-12-09", format: "Mexicano" },
  { id: "h3", title: "Torneio de Dezembro", date: "2026-12-05", status: "done", completedAt: "2026-12-05", format: "Americano" },
  { id: "h4", title: "Copa Parahyba Novembro", date: "2026-11-28", status: "done", completedAt: "2026-11-28", format: "Mexicano" },
  { id: "h5", title: "Americano Iniciante Novembro", date: "2026-11-15", status: "done", completedAt: "2026-11-15", format: "Americano" },
];

type ManagedPhoto = { id: string; tournamentId: string; label: string; kb: number; capturedAt: string; camera?: string; gps?: boolean; accent: string };
type ManagedTournament = { id: string; title: string; date: string; photos: ManagedPhoto[] };

function demoManagedTournaments(): ManagedTournament[] {
  const mk = (tid: string, n: number, baseKb: number, day: string, cams: string[]): ManagedPhoto[] =>
    Array.from({ length: n }, (_, i) => ({
      id: tid + "-p" + (i + 1),
      tournamentId: tid,
      label: "Foto " + (i + 1),
      kb: baseKb + ((i * 37) % 90),
      capturedAt: day + " " + String(15 + (i % 6)).padStart(2, "0") + ":" + String((i * 13) % 60).padStart(2, "0"),
      camera: cams[i % cams.length],
      gps: i % 3 !== 2,
      accent: ["#F78812", "#D8F028", "#38BDF8"][i % 3],
    }));
  return [
    { id: "h1", title: "Jogo Aula com Professor Germán", date: "18.12.2026", photos: mk("h1", 4, 150, "18.12.2026", ["Apple iPhone 15", "samsung SM-S921B"]) },
    { id: "h2", title: "Quarta do Padel Parahyba", date: "09.12.2026", photos: mk("h2", 6, 165, "09.12.2026", ["samsung SM-A546B", "Apple iPhone 13"]) },
    { id: "h3", title: "Torneio de Dezembro", date: "05.12.2026", photos: mk("h3", 8, 180, "05.12.2026", ["Apple iPhone 14", "Xiaomi 13T"]) },
    { id: "h4", title: "Copa Parahyba Novembro", date: "28.11.2026", photos: mk("h4", 7, 172, "28.11.2026", ["motorola edge 40", "Apple iPhone 12"]) },
    { id: "h5", title: "Americano Iniciante Novembro", date: "15.11.2026", photos: mk("h5", 5, 158, "15.11.2026", ["samsung SM-S921B"]) },
  ];
}

type CacheSettings = { refresh: 15 | 30 | 60 | 0; cache: 10 | 30 | 120 | 300; compress: boolean; debounce: 0 | 1 | 2 };
const DEFAULT_CACHE_SETTINGS: CacheSettings = { refresh: 15, cache: 30, compress: true, debounce: 1 };

type AppPage = "system" | "photos" | "cache" | "versions" | null;

const APP_VERSION = "0.9.12";

type ChangelogEntry = {
  version: string;
  date: string;
  kind: "feature" | "tech";
  titleDe: string;
  titlePt: string;
  itemsDe: string[];
  itemsPt: string[];
};

const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: "0.9.12",
    date: "25.12.2026",
    kind: "feature",
    titleDe: "Organisatoren per Einmal-Link und Einmal-QR-Code einladen",
    titlePt: "Convidar organizadores por link único e código QR único",
    itemsDe: [
      "Der bisherige Zugang mit E-Mail und 6-stelligem PIN ist ersetzt. Organisator und Super-Admin finden im Menü (☰) den Eintrag «Organisator einladen» und im Turnier den Bereich «Weitere Organisatoren» mit demselben Einladungsbereich.",
      "Name (Pflicht) und optional E-Mail oder Notiz eintragen, dann «Einmal-Link erstellen». Die Karte zeigt den persönlichen Einmal-Link und einen echten QR-Code (QR: 15 Min. gültig, Link: 24 Std. gültig) mit «Per WhatsApp teilen», «Per E-Mail öffnen», «Link kopieren» und «Einmal-Link hier testen».",
      "Das Öffnen des Links zeigt zuerst nur «Als Organisator anmelden?» mit Turnier, Name und Rolle. Erst «Zugang aktivieren» löst den Link einmalig ein und meldet die Person als Co-Organisator an. Ein zweites Öffnen zeigt «Dieser Einmal-Link wurde bereits verwendet oder ist abgelaufen.»",
      "Die Liste zeigt Haupt-Organisator und Co-Organisatoren mit Status «Offen», «Aktiv», «Widerrufen» oder «Abgelaufen» sowie «Widerrufen» und «Neuer Link» (z. B. bei Handywechsel). Zuschauer finden im Menü «Organisator-Zugang» mit einer Demo zum Öffnen des Einmal-Links.",
      "Im Prototyp ist der Ablauf simuliert, weil keine Datenbank und kein Server verbunden sind. Das Einlösen zwischen zwei Handys funktioniert erst in der fertigen App (Cloudflare Worker + D1).",
    ],
    itemsPt: [
      "O acesso antigo com e-mail e PIN de 6 dígitos foi substituído. Organizador e Super-Admin encontram no menu (☰) o item «Convidar organizador» e, no torneio, a área «Outros organizadores» com a mesma área de convite.",
      "Digite o nome (obrigatório) e, opcionalmente, e-mail ou observação, depois toque em «Criar link único». O cartão mostra o link único pessoal e um código QR real (QR: válido por 15 min, link: válido por 24 h) com «Enviar por WhatsApp», «Abrir no e-mail», «Copiar link» e «Simular abertura».",
      "Ao abrir o link, aparece primeiro só «Entrar como organizador?» com torneio, nome e função. Só «Ativar acesso» usa o link, uma única vez, e conecta a pessoa como co-organizador. Uma segunda abertura mostra «Este link único já foi usado ou expirou.»",
      "A lista mostra o organizador principal e os co-organizadores com status «Aberto», «Ativo», «Revogado» ou «Expirado», além de «Revogar» e «Novo link» (por exemplo, ao trocar de celular). Espectadores encontram no menu «Acesso de organizador» com uma demo para abrir o link único.",
      "No protótipo, o fluxo é simulado, porque nenhum banco de dados e nenhum servidor estão conectados. O uso entre dois celulares só funciona no app pronto (Cloudflare Worker + D1).",
    ],
  },
  {
    version: "0.9.11",
    date: "24.12.2026",
    kind: "feature",
    titleDe: "TV-Modus beim aktuellen Turnier und Spielerfilter für Zuschauer",
    titlePt: "Modo TV junto ao torneio atual e filtro de jogadores para espectadores",
    itemsDe: [
      "Der Menüeintrag «TV-Modus» steht jetzt direkt unter der Karte des aktuellen Turniers. Gibt es kein aktuelles Turnier, erscheint auch kein TV-Modus im Menü. Das gilt für alle Rollen, auch für Zuschauer.",
      "Im aktuellen Turnier öffnet ein kompakter Button «TV-Modus» in der Statuszeile direkt den TV-Modus.",
      "Im TV-Modus gibt es keinen Button «Zurück» mehr. Zurück geht es über das Menü und die Karte des aktuellen Turniers.",
      "Zuschauer können auf der Turnierseite nach einem Teilnehmer filtern (Gross- und Kleinschreibung sowie Akzente egal, z. B. «joao» findet «João»). Aktuelle Spiele, Vorschau der nächsten Runde und bisherige Runden zeigen dann nur Spiele dieses Spielers, mit Trefferzahl, Vorschlägen zum Antippen und dem Namen hervorgehoben. Der TV-Modus bleibt ungefiltert.",
    ],
    itemsPt: [
      "O item de menu «Modo TV» fica agora logo abaixo do cartão do torneio atual. Se não houver torneio atual, o Modo TV também não aparece no menu. Isso vale para todas as funções, inclusive espectadores.",
      "No torneio atual, um botão compacto «Modo TV» na linha de status abre diretamente o Modo TV.",
      "No Modo TV não há mais o botão «Voltar». Para sair, use o menu e o cartão do torneio atual.",
      "Espectadores podem filtrar a página do torneio por participante (sem diferenciar maiúsculas e minúsculas nem acentos, por exemplo «joao» encontra «João»). Os jogos atuais, a prévia da próxima rodada e as rodadas anteriores mostram apenas os jogos desse jogador, com contagem, sugestões para tocar e o nome destacado. O Modo TV continua sem filtro.",
    ],
  },
  {
    version: "0.9.10",
    date: "24.12.2026",
    kind: "feature",
    titleDe: "Doppelter Menüeintrag entfernt",
    titlePt: "Item de menu duplicado removido",
    itemsDe: [
      "Der doppelte Menüeintrag «Aktuelles Turnier» unter «Turniere» wurde entfernt. Das aktuelle Turnier bleibt als Karte ganz oben im Menü.",
    ],
    itemsPt: [
      "O item de menu duplicado «Torneio atual» abaixo de «Torneios» foi removido. O torneio atual continua como cartão no topo do menu.",
    ],
  },
  {
    version: "0.9.9",
    date: "24.12.2026",
    kind: "feature",
    titleDe: "Menü, eigene App-Seiten & direkte Aktionen bei Warnungen",
    titlePt: "Menu, páginas próprias do app e ações diretas nos alertas",
    itemsDe: [
      "Aktuelles Turnier steht ganz oben im Menü (Anmeldung offen, läuft, kürzlich abgeschlossen). Nach Abschluss wechselt es am Folgetag zu einem neueren Turnier, sonst bleibt es 7 Tage oben und ist danach nur noch in der Turnier-Historie.",
      "«Systemstatus / Limits» ist eine eigene App-Seite für die ganze App statt eines Fensters im Turnier.",
      "Jede Warnung hat einen direkten Link: «Fotos verwalten» (ältere Turnierfotos auswählen und mit Bestätigung löschen) und «Cache & Aktualisierung» (Aktualisierungsintervall, Cache-Dauer, Autosave-Takt, Archiv).",
      "Die Versionshistorie ist eine eigene Seite und wird über «Version 0.9.9» unten im Menü geöffnet; der eigene Menüpunkt entfällt.",
    ],
    itemsPt: [
      "O torneio atual aparece no topo do menu (inscrições abertas, em andamento, encerrado recentemente). Após o encerramento, muda no dia seguinte para um torneio mais novo; senão fica 7 dias no topo e depois aparece apenas no histórico de torneios.",
      "«Estado do sistema / Limites» é uma página própria do app inteiro, em vez de uma janela dentro do torneio.",
      "Cada alerta tem um link direto: «Gerenciar fotos» (selecionar e excluir fotos antigas com confirmação) e «Cache e atualização» (intervalo de atualização, duração do cache, salvamento automático, arquivo).",
      "O histórico de versões é uma página própria, aberta por «Versão 0.9.9» no fim do menu; o item de menu separado foi removido.",
    ],
  },
  {
    version: "0.9.8",
    date: "24.12.2026",
    kind: "feature",
    titleDe: "Platz-Kopfzeile, Tausch-Button & Setup-Abstände",
    titlePt: "Cabeçalho da quadra, botão de troca e espaçamentos",
    itemsDe: [
      "Platz-Kopfzeile auf einer Zeile: kompakte Beschriftungen «⇄ Platz» und «• Live» (volle Bezeichnung als Tooltip), auch auf schmalen Handys.",
      "Button zum Tauschen des Resultats ist jetzt ein abgerundetes Rechteck wie −/+ und zeigt ein zentriertes Pfeil-Symbol.",
      "Ausgeglichene vertikale Abstände zwischen den Abschnitten im Setup.",
      "Format-Button heisst neu «Mexicano (dynamisch)».",
    ],
    itemsPt: [
      "Cabeçalho da quadra em uma linha: rótulos compactos «⇄ Quadra» e «• Ao vivo» (nome completo como dica), também em celulares estreitos.",
      "O botão para inverter o placar agora é um retângulo arredondado como −/+ e mostra um ícone de setas centralizado.",
      "Espaçamentos verticais equilibrados entre as seções da configuração.",
      "O botão de formato agora se chama «Mexicano (dinâmico)».",
    ],
  },
  {
    version: "0.9.7",
    date: "23.12.2026",
    kind: "feature",
    titleDe: "Aufnahmedatum & GPS beim Foto-Upload",
    titlePt: "Data da captura e GPS no envio de fotos",
    itemsDe: [
      "Aufnahmedatum & GPS bleiben bei WebP-Upload erhalten (getrennte Speicherung in D1 + Datenschutz-Umschalter).",
      "Organisator und Super-Admin sehen Datum und GPS immer; Zuschauer sehen GPS nur, wenn «GPS für Zuschauer sichtbar» eingeschaltet ist (Standard: aus).",
    ],
    itemsPt: [
      "A data da captura e o GPS são preservados no envio em WebP (armazenamento separado no D1 + controle de privacidade).",
      "Organizador e Super-Admin sempre veem data e GPS; o público só vê o GPS quando «Mostrar GPS ao público» está ativado (padrão: desativado).",
    ],
  },
  {
    version: "0.9.6",
    date: "23.12.2026",
    kind: "feature",
    titleDe: "Reset-Zeit in lokaler Browser-Zeit",
    titlePt: "Horário de reset no horário local do navegador",
    itemsDe: [
      "Reset-Zeit im Systemstatus wird live in der lokalen Browser-Zeit angezeigt, inklusive Restzeit bis zum nächsten täglichen Reset.",
    ],
    itemsPt: [
      "O horário de reset no estado do sistema é exibido ao vivo no horário local do navegador, incluindo o tempo restante até o próximo reset diário.",
    ],
  },
  {
    version: "0.9.5",
    date: "23.12.2026",
    kind: "feature",
    titleDe: "Systemstatus / Limits & Americano-Bezeichnung",
    titlePt: "Estado do sistema / Limites e nome do Americano",
    itemsDe: [
      "«Systemstatus / Limits» im Organisator- und Super-Admin-Menü: Demo-Ansicht mit Ampel-Frühwarnung für Cloudflare D1, Workers und Cloudinary Free.",
      "Angepasste Bezeichnung «Americano (fester Plan)».",
      "Foto-Upload: Jedes Turnierfoto wird vor dem Upload automatisch im Browser verkleinert (max. 1600 px, WebP Qualität 0,78, sonst JPEG 0,80) und zeigt «Automatisch komprimiert» mit Vorher/Nachher-Grösse.",
    ],
    itemsPt: [
      "«Estado do sistema / Limites» no menu do organizador e do Super-Admin: visão demo com semáforo de alerta antecipado para Cloudflare D1, Workers e Cloudinary Free.",
      "Nome ajustado para «Americano (tabela fixa)».",
      "Envio de fotos: cada foto do torneio é reduzida automaticamente no navegador antes do envio (máx. 1600 px, WebP qualidade 0,78, senão JPEG 0,80) e mostra «Comprimida automaticamente» com o tamanho antes e depois.",
    ],
  },
  {
    version: "0.9.4",
    date: "23.12.2026",
    kind: "feature",
    titleDe: "Americano-Varianten & Versionshistorie",
    titlePt: "Variantes Americano e histórico de versões",
    itemsDe: [
      "Team-Americano (feste Paare) als neuer Standard im Americano, mit Vollrunde oder ausgeglichenem Teilspielplan bei Rundenlimit.",
      "Einzel-Americano (Partner-Tausch) und Mixed / 2-Topf-Americano (Topf A + Topf B) wählbar, inkl. Info-Box mit Vergleich.",
      "Versionsanzeige unten im Menü und Versionshistorie mit Unterscheidung zwischen neuen Funktionen und technischen Updates.",
    ],
    itemsPt: [
      "Team-Americano (duplas fixas) como novo padrão no Americano, com todos contra todos ou tabela parcial equilibrada quando há limite de rodadas.",
      "Americano individual (troca de parceiros) e Misto / 2 Potes (Pote A + Pote B) selecionáveis, com caixa de informações e comparação.",
      "Versão exibida no rodapé do menu e histórico de versões distinguindo novidades de atualizações técnicas.",
    ],
  },
  {
    version: "0.9.3",
    date: "23.12.2026",
    kind: "feature",
    titleDe: "Mexicano-Logik, Super 8 & Rei da Quadra",
    titlePt: "Lógica Mexicano, Super 8 e Rei da Quadra",
    itemsDe: [
      "Sechs wählbare Varianten: Klassisch, Partner-Rotation, Schweizer Mix, Rating-Elo, Super 8 (strikt genau 8 Spieler) und Rei da Quadra.",
      "Ausführliche Info-Box mit Beispielen, Stärken, Schwächen, Spielstärke-Gefälle und Vergleichstabelle.",
    ],
    itemsPt: [
      "Seis variantes selecionáveis: Clássico, Rotação de duplas, Misto suíço, Rating Elo, Super 8 (exatamente 8 jogadores) e Rei da Quadra.",
      "Caixa de informações detalhada com exemplos, pontos fortes, pontos fracos, diferença de nível e comparação.",
    ],
  },
  {
    version: "0.9.2",
    date: "22.12.2026",
    kind: "tech",
    titleDe: "Technisches Update",
    titlePt: "Atualização técnica",
    itemsDe: ["Aktualisierung interner Libraries und Abhängigkeiten ohne Änderung an der Bedienung."],
    itemsPt: ["Atualização de bibliotecas e dependências internas, sem alterações no uso do app."],
  },
  {
    version: "0.9.1",
    date: "21.12.2026",
    kind: "feature",
    titleDe: "Tabellenspalten S/U/N/Sp. & Platzsperre",
    titlePt: "Colunas V/E/D/J e bloqueio de quadras",
    itemsDe: [
      "Dynamische Spalten S/U/N oder S/N je nach Zählweise, Spalte «Sp.» immer am Schluss.",
      "Temporäre Platzsperre bei Wetter oder Regen mit Verlegen laufender Spiele auf offene Plätze.",
    ],
    itemsPt: [
      "Colunas dinâmicas V/E/D ou V/D conforme a contagem, coluna «J» sempre no final.",
      "Bloqueio temporário de quadras por chuva com transferência de jogos abertos para quadras livres.",
    ],
  },
  {
    version: "0.9.0",
    date: "20.12.2026",
    kind: "feature",
    titleDe: "Gruppen-Zusammenführung & Ausgleichsregel",
    titlePt: "Junção de grupos e compensação no Mexicano",
    itemsDe: [
      "Startdialog zum Zusammenlegen kleiner Gruppen mit weniger als 4 Spielern.",
      "Fairness-Regel nach Spielzahl, Nachzügler im laufenden Turnier und technischer Ausgleich im Mexicano.",
    ],
    itemsPt: [
      "Diálogo inicial para unir grupos pequenos com menos de 4 jogadores.",
      "Regra de justiça por número de jogos, inscrição tardia durante o torneio e compensação técnica no Mexicano.",
    ],
  },
];

// Build fixed teams from consecutive players: [0,1], [2,3], ...
function fixedTeamsOf(pool: string[]): Array<[string, string]> {
  const teams: Array<[string, string]> = [];
  for (let i = 0; i + 1 < pool.length; i += 2) {
    teams.push([pool[i], pool[i + 1]]);
  }
  return teams;
}

// Compute full round-robin and planned rounds for Team-Americano.
function teamAmericanoMeta(playerCount: number, courts: number, maxRoundsLimit: number | null): {
  teams: number;
  fullRounds: number;
  plannedRounds: number;
  isPartial: boolean;
  oddExtra: boolean;
} {
  const teams = Math.floor(playerCount / 2);
  const oddExtra = playerCount % 2 === 1;
  if (teams < 2) return { teams, fullRounds: 0, plannedRounds: 0, isPartial: false, oddExtra };
  const maxMatchesPerRound = Math.max(1, Math.min(courts, Math.floor(teams / 2)));
  const bergerRounds = teams % 2 === 0 ? teams - 1 : teams;
  const totalEdges = (teams * (teams - 1)) / 2;
  const fullRounds = maxMatchesPerRound >= Math.floor(teams / 2) ? bergerRounds : Math.ceil(totalEdges / maxMatchesPerRound);
  const plannedRounds = maxRoundsLimit && maxRoundsLimit > 0 ? Math.min(maxRoundsLimit, fullRounds) : fullRounds;
  return { teams, fullRounds, plannedRounds, isPartial: plannedRounds < fullRounds, oddExtra };
}

// Deterministic Berger / Circle round-robin or balanced court-limited schedule for Team-Americano.
// Guarantees 0 rematches within a full cycle and max game-count diff <= 1 after any round Y.
function planTeamAmericano(round: number, pool: string[], maxCourts: number): CourtPlan[] {
  const teams = fixedTeamsOf(pool);
  const T = teams.length;
  if (T < 2 || maxCourts < 1) return [];
  const cap = Math.min(maxCourts, Math.floor(T / 2));
  if (cap < 1) return [];

  // Standard Berger circle method when courts fit all simultaneous team matches
  if (cap >= Math.floor(T / 2)) {
    const N = T % 2 === 0 ? T : T + 1;
    const totalR = N - 1;
    const r = ((round - 1) % totalR + totalR) % totalR;
    const arr: Array<number | null> = [0];
    for (let i = 1; i < N; i++) {
      const idx = ((i - 1 + r) % (N - 1)) + 1;
      arr.push(idx < T ? idx : null);
    }
    const plans: CourtPlan[] = [];
    for (let i = 0; i < N / 2; i++) {
      const a = arr[i];
      const b = arr[N - 1 - i];
      if (a !== null && b !== null) {
        plans.push({ teamA: teams[a], teamB: teams[b] });
      }
    }
    return plans.slice(0, cap);
  }

  // Court-limited balanced scheduler: select the 2*cap teams with fewest games played (keeping diff <= 1)
  // and find a disjoint set of cap unplayed matchups among them via small exact backtracking.
  const played = new Array(T).fill(0);
  const used = new Set<string>();
  const totalEdges = (T * (T - 1)) / 2;
  const ek = (a: number, b: number) => (a < b ? a + ":" + b : b + ":" + a);
  const pairSubset = (list: number[], allowRepeat: boolean): Array<[number, number]> | null => {
    if (list.length === 0) return [];
    const [first, ...rest] = list;
    for (let i = 0; i < rest.length; i++) {
      const mate = rest[i];
      if (!allowRepeat && used.has(ek(first, mate))) continue;
      const sub = pairSubset([...rest.slice(0, i), ...rest.slice(i + 1)], allowRepeat);
      if (sub) return [[first, mate], ...sub];
    }
    return null;
  };
  let lastRoundPlans: CourtPlan[] = [];
  for (let r = 1; r <= round; r++) {
    if (used.size >= totalEdges) used.clear();
    const order = Array.from({ length: T }, (_, i) => i).sort((a, b) => played[a] - played[b] || ((a + r) % T) - ((b + r) % T));
    const active = order.slice(0, cap * 2);
    const chosen = pairSubset(active, false) ?? pairSubset(active, true) ?? [];
    for (const [a, b] of chosen) {
      used.add(ek(a, b));
      played[a] += 1;
      played[b] += 1;
    }
    lastRoundPlans = chosen.map(([a, b]) => ({ teamA: teams[a], teamB: teams[b] }));
  }
  return lastRoundPlans;
}

// Mixed / 2-Topf-Americano: every pair has 1 player from Pool A and 1 from Pool B, fixed rotating schedule.
function planMixedAmericano(round: number, pool: string[], maxCourts: number, amPools?: Record<string, "A" | "B">): CourtPlan[] {
  const poolA: string[] = [];
  const poolB: string[] = [];
  pool.forEach((p, i) => {
    const tag = amPools?.[p] ?? (i % 2 === 0 ? "A" : "B");
    if (tag === "A") poolA.push(p);
    else poolB.push(p);
  });
  const c = Math.min(maxCourts, Math.floor(poolA.length / 2), Math.floor(poolB.length / 2));
  if (c < 1) return [];
  const need = c * 2;
  const shiftA = poolA.length > need ? (((round - 1) * (poolA.length - need)) % poolA.length) : 0;
  const shiftB = poolB.length > need ? (((round - 1) * (poolB.length - need)) % poolB.length) : 0;
  const actA = Array.from({ length: need }, (_, i) => poolA[(i + shiftA) % poolA.length]);
  const actB = Array.from({ length: need }, (_, i) => poolB[(i + shiftB) % poolB.length]);
  const rotB = (round - 1) % need;
  const pairs: Array<[string, string]> = actA.map((a, i) => [a, actB[(i + rotB) % need]]);
  // Rotate which pairs face each other across rounds
  const oppShift = Math.floor((round - 1) / Math.max(1, need)) % Math.max(1, need - 1);
  const plans: CourtPlan[] = [];
  for (let k = 0; k < c; k++) {
    const idxA = (2 * k) % need;
    const idxB = (2 * k + 1 + oppShift) % need;
    const p1 = pairs[idxA];
    const p2 = pairs[idxB === idxA ? (idxA + 1) % need : idxB];
    plans.push({ teamA: p1, teamB: p2 });
  }
  return plans;
}

// Team standings for Team-Americano (fixed pairs "Anna / Bruno", never any Mexicano bye compensation).
function computeTeamStandings(players: string[], matches: MatchItem[], groupKey?: Record<string, string>): StandingRow[] {
  const groups = groupKey ? Array.from(new Set(players.map((p) => groupKey[p] ?? ""))) : [""];
  const teamDefs: Array<{ key: string; label: string; a: string; b: string; group: string }> = [];
  const teamOfPlayer = new Map<string, string>();
  for (const g of groups) {
    const list = groupKey ? players.filter((p) => (groupKey[p] ?? "") === g) : players;
    for (let i = 0; i + 1 < list.length; i += 2) {
      const a = list[i];
      const b = list[i + 1];
      const label = a + " / " + b;
      teamDefs.push({ key: label, label, a, b, group: g });
      teamOfPlayer.set(a, label);
      teamOfPlayer.set(b, label);
    }
  }
  const map = new Map<string, { points: number; diff: number; wins: number; draws: number; losses: number; played: number }>();
  for (const t of teamDefs) map.set(t.key, { points: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0 });
  for (const m of matches) {
    if (m.scoreA === 0 && m.scoreB === 0) continue;
    const kA = teamOfPlayer.get(m.teamA[0]);
    const kB = teamOfPlayer.get(m.teamB[0]);
    if (kA && map.has(kA)) {
      const st = map.get(kA) as { points: number; diff: number; wins: number; draws: number; losses: number; played: number };
      st.points += m.scoreA;
      st.diff += m.scoreA - m.scoreB;
      st.played += 1;
      if (m.scoreA > m.scoreB) st.wins += 1;
      else if (m.scoreA === m.scoreB) st.draws += 1;
      else st.losses += 1;
    }
    if (kB && map.has(kB)) {
      const st = map.get(kB) as { points: number; diff: number; wins: number; draws: number; losses: number; played: number };
      st.points += m.scoreB;
      st.diff += m.scoreB - m.scoreA;
      st.played += 1;
      if (m.scoreB > m.scoreA) st.wins += 1;
      else if (m.scoreA === m.scoreB) st.draws += 1;
      else st.losses += 1;
    }
  }
  return Array.from(map.entries())
    .map(([player, st]) => ({ rank: 0, player, ...st, comp: 0 }))
    .sort((a, b) => b.points - a.points || b.diff - a.diff || b.wins - a.wins || a.player.localeCompare(b.player))
    .map((row, idx) => ({ ...row, rank: idx + 1 }));
}

type CourtPlan = { teamA: [string, string]; teamB: [string, string] };

const isPlayedMatch = (m: MatchItem): boolean => !(m.scoreA === 0 && m.scoreB === 0);
const pairKeyOf = (a: string, b: string): string => (a < b ? a + "|" + b : b + "|" + a);

// Partner and opponent counts from really played matches (0:0 and preview matches do not count).
function buildHistoryCounts(pool: string[], history: MatchItem[]): { partner: Map<string, number>; opponent: Map<string, number> } {
  const inPool = new Set(pool);
  const partner = new Map<string, number>();
  const opponent = new Map<string, number>();
  const inc = (map: Map<string, number>, a: string, b: string) => map.set(pairKeyOf(a, b), (map.get(pairKeyOf(a, b)) ?? 0) + 1);
  for (const m of history) {
    if (!isPlayedMatch(m)) continue;
    if (!inPool.has(m.teamA[0]) || !inPool.has(m.teamA[1]) || !inPool.has(m.teamB[0]) || !inPool.has(m.teamB[1])) continue;
    inc(partner, m.teamA[0], m.teamA[1]);
    inc(partner, m.teamB[0], m.teamB[1]);
    for (const a of m.teamA) for (const b of m.teamB) inc(opponent, a, b);
  }
  return { partner, opponent };
}

// Hidden Elo rating, recomputed from the played match history (chronological by round, then court).
function computeEloRatings(pool: string[], history: MatchItem[]): Map<string, number> {
  const inPool = new Set(pool);
  const elo = new Map<string, number>(pool.map((p) => [p, 1000]));
  const played = history
    .filter((m) => isPlayedMatch(m) && inPool.has(m.teamA[0]) && inPool.has(m.teamA[1]) && inPool.has(m.teamB[0]) && inPool.has(m.teamB[1]))
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.round - b.m.round || a.m.court - b.m.court || a.i - b.i)
    .map((x) => x.m);
  for (const m of played) {
    const e = (p: string) => elo.get(p) ?? 1000;
    const rA = (e(m.teamA[0]) + e(m.teamA[1])) / 2;
    const rB = (e(m.teamB[0]) + e(m.teamB[1])) / 2;
    const expA = 1 / (1 + Math.pow(10, (rB - rA) / 400));
    const actualA = m.scoreA / (m.scoreA + m.scoreB);
    const delta = 120 * (actualA - expA);
    for (const p of m.teamA) elo.set(p, e(p) + delta);
    for (const p of m.teamB) elo.set(p, e(p) - delta);
  }
  return elo;
}

const TEAM_SPLITS: Array<[[number, number], [number, number]]> = [
  [[0, 3], [1, 2]],
  [[0, 2], [1, 3]],
  [[0, 1], [2, 3]],
];

type PlanMode = "rotation" | "elo" | "swiss2";

// Cost of one court plan. Lower is better.
function courtCost(
  mode: PlanMode,
  four: string[], // players of this court, sorted by their order index
  split: [[number, number], [number, number]],
  courtIdx: number,
  orderIdx: Map<string, number>,
  counts: { partner: Map<string, number>; opponent: Map<string, number> },
  value: Map<string, number>, // rank value (points incl. compensation) or elo
  windowWeight: number
): number {
  const A = split[0].map((i) => four[i]);
  const B = split[1].map((i) => four[i]);
  let cost = 0;
  cost += 1000 * (counts.partner.get(pairKeyOf(A[0], A[1])) ?? 0);
  cost += 1000 * (counts.partner.get(pairKeyOf(B[0], B[1])) ?? 0);
  for (const a of A) for (const b of B) cost += 120 * (counts.opponent.get(pairKeyOf(a, b)) ?? 0);
  if (mode === "swiss2") return cost;
  const vA = (value.get(A[0]) ?? 0) + (value.get(A[1]) ?? 0);
  const vB = (value.get(B[0]) ?? 0) + (value.get(B[1]) ?? 0);
  cost += (mode === "elo" ? 1.5 : 8) * Math.abs(vA - vB);
  if (mode === "rotation") {
    const mid = 4 * courtIdx + 1.5;
    for (const p of four) cost += windowWeight * Math.abs((orderIdx.get(p) ?? 0) - mid);
  } else {
    const vals = four.map((p) => value.get(p) ?? 1000);
    cost += 2.0 * (Math.max(...vals) - Math.min(...vals));
  }
  return cost;
}

function bestSplit(mode: PlanMode, four: string[], courtIdx: number, orderIdx: Map<string, number>, counts: { partner: Map<string, number>; opponent: Map<string, number> }, value: Map<string, number>, windowWeight: number, crossOnly: boolean): { split: [[number, number], [number, number]]; cost: number } {
  let best: { split: [[number, number], [number, number]]; cost: number } | null = null;
  // splits: [0,3]vs[1,2], [0,2]vs[1,3]; [0,1]vs[2,3] pairs the two strongest against the two weakest.
  // Swiss calibration: with "four" = [W1, W2, L1, L2] (strength order), cross teams are split index 2 ([0,2] vs [1,3]) and index 1 ([0,3] vs [1,2]).
  for (let s = 0; s < TEAM_SPLITS.length; s++) {
    if (crossOnly && s === 2) continue;
    const c = courtCost(mode, four, TEAM_SPLITS[s], courtIdx, orderIdx, counts, value, windowWeight);
    if (!best || c < best.cost - 1e-9) best = { split: TEAM_SPLITS[s], cost: c };
  }
  return best as { split: [[number, number], [number, number]]; cost: number };
}

function combinations(n: number, k: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (start: number) => {
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i < n; i++) {
      cur.push(i);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}

// Plan the courts for the active players (sorted strongest first). Returns one plan per court.
function planCourts(mode: PlanMode, active: string[], orderIdx: Map<string, number>, counts: { partner: Map<string, number>; opponent: Map<string, number> }, value: Map<string, number>, windowWeight: number): CourtPlan[] {
  const n = active.length;
  const courts = Math.floor(n / 4);
  const cross = mode === "swiss2";
  const toPlan = (four: string[], split: [[number, number], [number, number]]): CourtPlan => ({ teamA: [four[split[0][0]], four[split[0][1]]], teamB: [four[split[1][0]], four[split[1][1]]] });
  const sortFour = (list: string[]) => [...list].sort((a, b) => (orderIdx.get(a) ?? 0) - (orderIdx.get(b) ?? 0));

  if (cross) {
    // Swiss calibration round: upper half W, lower half L, crossed W+L vs W+L.
    const half = n / 2;
    const W = active.slice(0, half);
    const L = active.slice(half);
    if (n <= 8) {
      let best: { plans: CourtPlan[]; cost: number } | null = null;
      const wParts = combinations(W.length, 2);
      const lParts = combinations(L.length, 2);
      // assign pairs of W and pairs of L to courts (courts ordered by strength)
      const recW = (restW: string[], restL: string[], plans: CourtPlan[], cost: number, courtIdx: number) => {
        if (courtIdx === courts) {
          if (!best || cost < best.cost - 1e-9) best = { plans: [...plans], cost };
          return;
        }
        for (const cw of combinations(restW.length, 2)) {
          for (const cl of combinations(restL.length, 2)) {
            const four = [restW[cw[0]], restW[cw[1]], restL[cl[0]], restL[cl[1]]];
            const bs = bestSplit(mode, four, courtIdx, orderIdx, counts, value, windowWeight, true);
            plans.push(toPlan(four, bs.split));
            recW(restW.filter((_, i) => !cw.includes(i)), restL.filter((_, i) => !cl.includes(i)), plans, cost + bs.cost, courtIdx + 1);
            plans.pop();
          }
        }
      };
      void wParts;
      void lParts;
      recW(W, L, [], 0, 0);
      return (best as { plans: CourtPlan[]; cost: number } | null)?.plans ?? [];
    }
    // larger: greedy blocks of 2 W + 2 L with a small overlap window
    const plans: CourtPlan[] = [];
    const restW = [...W];
    const restL = [...L];
    for (let c = 0; c < courts; c++) {
      let bestC: { four: string[]; split: [[number, number], [number, number]]; cost: number } | null = null;
      const cw = combinations(Math.min(restW.length, 4), 2);
      const cl = combinations(Math.min(restL.length, 4), 2);
      for (const a of cw) for (const b of cl) {
        const four = [restW[a[0]], restW[a[1]], restL[b[0]], restL[b[1]]];
        const bs = bestSplit(mode, four, c, orderIdx, counts, value, windowWeight, true);
        if (!bestC || bs.cost < bestC.cost - 1e-9) bestC = { four, split: bs.split, cost: bs.cost };
      }
      const bc = bestC as { four: string[]; split: [[number, number], [number, number]]; cost: number };
      plans.push(toPlan(bc.four, bc.split));
      for (const p of bc.four) {
        const iw = restW.indexOf(p);
        if (iw >= 0) restW.splice(iw, 1);
        const il = restL.indexOf(p);
        if (il >= 0) restL.splice(il, 1);
      }
    }
    return plans;
  }

  if (n <= 8) {
    // exact search over all court assignments and team splits
    let best: { plans: CourtPlan[]; cost: number } | null = null;
    const rec = (rest: string[], plans: CourtPlan[], cost: number, courtIdx: number) => {
      if (courtIdx === courts) {
        if (!best || cost < best.cost - 1e-9) best = { plans: [...plans], cost };
        return;
      }
      for (const comb of combinations(rest.length, 4)) {
        const four = sortFour(comb.map((i) => rest[i]));
        for (let s = 0; s < TEAM_SPLITS.length; s++) {
          const c = courtCost(mode, four, TEAM_SPLITS[s], courtIdx, orderIdx, counts, value, windowWeight);
          plans.push(toPlan(four, TEAM_SPLITS[s]));
          rec(rest.filter((_, i) => !comb.includes(i)), plans, cost + c, courtIdx + 1);
          plans.pop();
        }
      }
    };
    rec(active, [], 0, 0);
    return (best as { plans: CourtPlan[]; cost: number } | null)?.plans ?? [];
  }

  // larger fields: greedy blocks with overlap window (+-2 neighbours), then swap improvement passes
  const groups: string[][] = [];
  const rest = [...active];
  for (let c = 0; c < courts; c++) {
    let bestC: { four: string[]; cost: number } | null = null;
    for (const comb of combinations(Math.min(rest.length, 6), 4)) {
      const four = sortFour(comb.map((i) => rest[i]));
      const bs = bestSplit(mode, four, c, orderIdx, counts, value, windowWeight, false);
      if (!bestC || bs.cost < bestC.cost - 1e-9) bestC = { four, cost: bs.cost };
    }
    const bc = bestC as { four: string[]; cost: number };
    groups.push(bc.four);
    for (const p of bc.four) rest.splice(rest.indexOf(p), 1);
  }
  const groupCost = (g: string[], c: number) => bestSplit(mode, sortFour(g), c, orderIdx, counts, value, windowWeight, false).cost;
  for (let pass = 0; pass < 4; pass++) {
    let improved = false;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        for (let a = 0; a < 4; a++) {
          for (let b = 0; b < 4; b++) {
            const before = groupCost(groups[i], i) + groupCost(groups[j], j);
            const gi = [...groups[i]];
            const gj = [...groups[j]];
            const tmp = gi[a];
            gi[a] = gj[b];
            gj[b] = tmp;
            const after = groupCost(gi, i) + groupCost(gj, j);
            if (after < before - 1e-9) {
              groups[i] = gi;
              groups[j] = gj;
              improved = true;
            }
          }
        }
      }
    }
    if (!improved) break;
  }
  return groups.map((g, c) => {
    const four = sortFour(g);
    return toPlan(four, bestSplit(mode, four, c, orderIdx, counts, value, windowWeight, false).split);
  });
}


const SUPER8_SCHEDULE: Array<[[number, number], [number, number], [number, number], [number, number]]> = [
  [[0, 1], [2, 3], [4, 5], [6, 7]],
  [[0, 2], [4, 6], [1, 3], [5, 7]],
  [[0, 3], [5, 6], [1, 2], [4, 7]],
  [[0, 4], [1, 5], [2, 6], [3, 7]],
  [[0, 5], [2, 7], [1, 4], [3, 6]],
  [[0, 6], [3, 5], [1, 7], [2, 4]],
  [[0, 7], [1, 6], [2, 5], [3, 4]],
];

// Rei da Quadra: court ladder. Winners move up one court, losers move down one court, then partners are split on each court.
function planRei(round: number, pool: string[], standings: StandingRow[], maxCourts: number, ctx: PairCtx): CourtPlan[] {
  const playedOf = new Map(standings.map((s) => [s.player, s.played]));
  const rankOf = new Map(standings.map((s, i) => [s.player, i]));
  const byFair = (a: string, b: string) => (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0) || (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999);
  const active = [...pool].sort(byFair).slice(0, maxCourts * 4);
  const classic = (): CourtPlan[] => {
    const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
    const plans: CourtPlan[] = [];
    for (let c = 0; c < maxCourts; c++) {
      const base = c * 4;
      plans.push({ teamA: [byRank[base], byRank[base + 3]], teamB: [byRank[base + 1], byRank[base + 2]] });
    }
    return plans;
  };
  if (round <= 1 || !pool.some((p) => (playedOf.get(p) ?? 0) > 0)) return classic();
  const inPool = new Set(pool);
  const hist = ctx.history.filter((m) => isPlayedMatch(m) && inPool.has(m.teamA[0]) && inPool.has(m.teamB[0]));
  if (hist.length === 0) return classic();
  const lastRound = Math.max(...hist.map((m) => m.round));
  const last = hist.filter((m) => m.round === lastRound).sort((a, b) => a.court - b.court);
  const counts = buildHistoryCounts(pool, ctx.history);
  const splitFour = (four: string[]): CourtPlan => {
    // separate previous partners: choose the team split with the fewest repeated partnerships, then fewest repeated opponents
    let best: { s: [[number, number], [number, number]]; c: number } | null = null;
    for (const s of TEAM_SPLITS) {
      const A = s[0].map((i) => four[i]);
      const B = s[1].map((i) => four[i]);
      let c = 1000 * ((counts.partner.get(pairKeyOf(A[0], A[1])) ?? 0) + (counts.partner.get(pairKeyOf(B[0], B[1])) ?? 0));
      for (const a of A) for (const b of B) c += 120 * (counts.opponent.get(pairKeyOf(a, b)) ?? 0);
      if (!best || c < best.c - 1e-9) best = { s, c };
    }
    const s = (best as { s: [[number, number], [number, number]]; c: number }).s;
    return { teamA: [four[s[0][0]], four[s[0][1]]], teamB: [four[s[1][0]], four[s[1][1]]] };
  };
  const nCourts = Math.min(maxCourts, Math.floor(active.length / 4));
  if (nCourts <= 1) {
    // single open court: winners stay, losers rotate to the back; fairness by played games first
    const m = last[last.length - 1];
    const winners = m.scoreA > m.scoreB ? m.teamA : m.scoreB > m.scoreA ? m.teamB : ([] as string[]);
    const losers = m.scoreA > m.scoreB ? m.teamB : m.scoreB > m.scoreA ? m.teamA : ([] as string[]);
    const order = [...pool].sort((a, b) => byFair(a, b) || (losers.includes(a) ? 1 : 0) - (losers.includes(b) ? 1 : 0));
    const chosen: string[] = [];
    for (const w of winners) if (order.includes(w) && chosen.length < 4) chosen.push(w);
    for (const p of order) if (chosen.length < 4 && !chosen.includes(p)) chosen.push(p);
    if (chosen.length < 4) return classic();
    return [splitFour(chosen)];
  }
  // ladder positions: index of the previous match within the sorted previous courts (0 = top)
  const k = last.length;
  const slots: string[][] = Array.from({ length: nCourts }, () => []);
  const assigned = new Set<string>();
  last.forEach((m, i) => {
    const top = i === 0;
    const bottom = i === k - 1;
    const draw = m.scoreA === m.scoreB;
    const win = m.scoreA > m.scoreB ? m.teamA : m.teamB;
    const lose = m.scoreA > m.scoreB ? m.teamB : m.teamA;
    const put = (players: readonly string[], pos: number) => {
      const t = Math.max(0, Math.min(nCourts - 1, pos));
      for (const p of players) if (active.includes(p) && !assigned.has(p)) { slots[t].push(p); assigned.add(p); }
    };
    if (draw) {
      put(m.teamA, i);
      put(m.teamB, i);
    } else {
      put(win, top ? 0 : i - 1);
      put(lose, bottom ? nCourts - 1 : i + 1);
    }
  });
  // players who did not play last round (paused) enter at the bottom, fairness already limited the active set
  const waiting = active.filter((p) => !assigned.has(p)).sort(byFair);
  for (const p of waiting) {
    let target = nCourts - 1;
    while (target > 0 && slots[target].length >= 4) target--;
    slots[target].push(p);
    assigned.add(p);
  }
  // rebalance overflow / underflow: move surplus players from full courts to courts with free places (downwards first)
  for (let c = 0; c < nCourts; c++) {
    while (slots[c].length > 4) {
      const mover = slots[c].pop() as string;
      let t = c + 1;
      while (t < nCourts && slots[t].length >= 4) t++;
      if (t >= nCourts) {
        t = c - 1;
        while (t >= 0 && slots[t].length >= 4) t--;
      }
      if (t < 0) { slots[c].push(mover); break; }
      slots[t].push(mover);
    }
  }
  for (let c = 0; c < nCourts; c++) {
    while (slots[c].length < 4) {
      let src = -1;
      for (let d = 0; d < nCourts; d++) if (slots[d].length > 4) { src = d; break; }
      if (src < 0) break;
      slots[c].push(slots[src].pop() as string);
    }
  }
  const plans: CourtPlan[] = [];
  for (let c = 0; c < nCourts; c++) if (slots[c].length === 4) plans.push(splitFour(slots[c]));
  return plans.length === nCourts ? plans : classic();
}

// Mexicano pairing with a selectable logic. Classic keeps the previous behaviour.
function planMexicano(
  round: number,
  pool: string[],
  standings: StandingRow[],
  maxCourts: number,
  ctx: PairCtx
): CourtPlan[] {
  const playedOf = new Map(standings.map((s) => [s.player, s.played]));
  const rankOf = new Map(standings.map((s, i) => [s.player, i]));
  const pointsOf = new Map(standings.map((s) => [s.player, s.points]));
  const byFair = (a: string, b: string) => (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0) || (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999);
  const active = [...pool].sort(byFair).slice(0, maxCourts * 4);
  const classic = (): CourtPlan[] => {
    const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
    const plans: CourtPlan[] = [];
    for (let c = 0; c < maxCourts; c++) {
      const base = c * 4;
      plans.push({ teamA: [byRank[base], byRank[base + 3]], teamB: [byRank[base + 1], byRank[base + 2]] });
    }
    return plans;
  };
  if (ctx.algo === "classic") return classic();
  if (ctx.algo === "super8") {
    // Super 8: fixed schedule, exactly 8 players, 7 rounds, everyone partners everyone once.
    if (pool.length !== 8) return classic();
    const [a1, b1, a2, b2] = SUPER8_SCHEDULE[(round - 1) % SUPER8_SCHEDULE.length];
    const plans: CourtPlan[] = [{ teamA: [pool[a1[0]], pool[a1[1]]], teamB: [pool[b1[0]], pool[b1[1]]] }];
    if (maxCourts >= 2) plans.push({ teamA: [pool[a2[0]], pool[a2[1]]], teamB: [pool[b2[0]], pool[b2[1]]] });
    return plans;
  }
  if (ctx.algo === "rei") return planRei(round, pool, standings, maxCourts, ctx);
  const poolPlayed = pool.map((p) => playedOf.get(p) ?? 0);
  const anyPlayed = poolPlayed.some((x) => x > 0);
  if (!anyPlayed) return classic(); // first round: start pairing as before
  const counts = buildHistoryCounts(pool, ctx.history);
  if (ctx.algo === "swiss" && round === 2) {
    const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
    const orderIdx = new Map(byRank.map((p, i) => [p, i]));
    return planCourts("swiss2", byRank, orderIdx, counts, pointsOf, 0);
  }
  if (ctx.algo === "elo") {
    const elo = computeEloRatings(pool, ctx.history);
    const byElo = [...active].sort((a, b) => (elo.get(b) ?? 1000) - (elo.get(a) ?? 1000) || (pointsOf.get(b) ?? 0) - (pointsOf.get(a) ?? 0) || a.localeCompare(b));
    const orderIdx = new Map(byElo.map((p, i) => [p, i]));
    return planCourts("elo", byElo, orderIdx, counts, elo, 0);
  }
  // Partner-Rotation (also Swiss Mix from round 3)
  const byRank = [...active].sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
  const orderIdx = new Map(byRank.map((p, i) => [p, i]));
  const windowWeight = 40;
  return planCourts("rotation", byRank, orderIdx, counts, pointsOf, windowWeight);
}

function buildPoolMatches(
  round: number,
  format: FormatType,
  pool: string[],
  standings: StandingRow[],
  courtsAvailable: number,
  firstCourt: number,
  initialScores: Array<[number, number]> | undefined,
  scoreOffset: number,
  idPrefix: string,
  random = false,
  pair?: PairCtx
): { matches: MatchItem[]; used: number } {
  if (pool.length < 4 || courtsAvailable < 1) return { matches: [], used: 0 };
  const maxCourts = Math.min(courtsAvailable, Math.floor(pool.length / 4));
  const result: MatchItem[] = [];

  const mk = (courtIdx: number, teamA: [string, string], teamB: [string, string]): MatchItem => {
    const sc = initialScores?.[scoreOffset + courtIdx];
    return {
      id: idPrefix + "r" + round + "-c" + (firstCourt + courtIdx),
      round,
      court: firstCourt + courtIdx,
      teamA,
      teamB,
      scoreA: sc ? sc[0] : 0,
      scoreB: sc ? sc[1] : 0,
      completed: Boolean(sc),
      group: idPrefix ? idPrefix.replace(/-$/, "") : undefined,
    };
  };

  if (format === "americano") {
    const am = pair?.amAlgo ?? "team";
    if (am === "team") {
      const plans = planTeamAmericano(round, pool, maxCourts);
      plans.forEach((pl, c) => result.push(mk(c, pl.teamA, pl.teamB)));
      return { matches: result, used: plans.length };
    }
    if (am === "mixed") {
      const plans = planMixedAmericano(round, pool, maxCourts, pair?.amPools);
      plans.forEach((pl, c) => result.push(mk(c, pl.teamA, pl.teamB)));
      return { matches: result, used: plans.length };
    }
    if (pool.length === 8 && maxCourts >= 2) {
      const [a1, b1, a2, b2] = AMERICANO_8_SCHEDULE[(round - 1) % AMERICANO_8_SCHEDULE.length];
      result.push(mk(0, [pool[a1[0]], pool[a1[1]]], [pool[b1[0]], pool[b1[1]]]));
      result.push(mk(1, [pool[a2[0]], pool[a2[1]]], [pool[b2[0]], pool[b2[1]]]));
      return { matches: result, used: 2 };
    }
    // Rotate who plays, then rotate partners so pairings change every round.
    const k = pool.length;
    const shift = ((round - 1) * Math.max(1, k - maxCourts * 4)) % k;
    const rotated = pool.map((_, i) => pool[(i + shift) % k]);
    const playing = rotated.slice(0, maxCourts * 4);
    const order = playing.map((_, i) => playing[(i + (round - 1)) % playing.length]);
    for (let c = 0; c < maxCourts; c++) {
      const four = order.slice(c * 4, c * 4 + 4);
      const [pa, pb] = AMERICANO_4[(round - 1 + c) % AMERICANO_4.length];
      result.push(mk(c, [four[pa[0]], four[pa[1]]], [four[pb[0]], four[pb[1]]]));
    }
    return { matches: result, used: maxCourts };
  }

  // Mexicano: order by current standings, players with most byes play first, then pair 1+4 vs 2+3 per court.
  // Random round: shuffle the pool instead (within the group), byes still go to players with most byes.
  const playedOf = new Map(standings.map((s) => [s.player, s.played]));
  const rankOf = new Map(standings.map((s, i) => [s.player, i]));
  const shuffled = [...pool];
  if (random) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
  }
  const ordered = random
    ? shuffled.sort((a, b) => (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0))
    : [...pool].sort(
        (a, b) => (playedOf.get(a) ?? 0) - (playedOf.get(b) ?? 0) || (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999)
      );
  const byRank = random
    ? ordered.slice(0, maxCourts * 4)
    : ordered
        .slice(0, maxCourts * 4)
        .sort((a, b) => (rankOf.get(a) ?? 999) - (rankOf.get(b) ?? 999));
  if (pair && pair.algo !== "classic" && (!random || pair.algo === "super8" || pair.algo === "rei")) {
    const plans = planMexicano(round, pool, standings, maxCourts, pair);
    plans.forEach((pl, c) => result.push(mk(c, pl.teamA, pl.teamB)));
    return { matches: result, used: plans.length };
  }
  for (let c = 0; c < maxCourts; c++) {
    const base = c * 4;
    result.push(mk(c, [byRank[base], byRank[base + 3]], [byRank[base + 1], byRank[base + 2]]));
  }
  return { matches: result, used: maxCourts };
}

// Courts per group: every group that can play gets one court first, remaining courts go to the groups with the most players still waiting.
function allocateCourts(sizes: number[], courts: number): number[] {
  const demand = sizes.map((n) => Math.floor(n / 4));
  const share = sizes.map(() => 0);
  let left = courts;
  demand.forEach((d, i) => {
    if (d > 0 && left > 0) {
      share[i] = 1;
      left -= 1;
    }
  });
  while (left > 0) {
    let best = -1;
    demand.forEach((d, i) => {
      if (share[i] < d && (best === -1 || d - share[i] > demand[best] - share[best])) best = i;
    });
    if (best === -1) break;
    share[best] += 1;
    left -= 1;
  }
  return share;
}

function buildRoundMatches(
  round: number,
  format: FormatType,
  players: string[],
  standings: StandingRow[],
  cfg: RoundConfig
): MatchItem[] {
  const pools: Array<{ prefix: string; list: string[] }> =
    cfg.groups.length === 0
      ? [{ prefix: "", list: players }]
      : cfg.groups.map((g) => ({ prefix: g + "-", list: players.filter((p) => cfg.playerGroups[p] === g) }));

  const all: MatchItem[] = [];
  let nextCourt = 1;
  let scoreOffset = 0;
  // Closed courts (rain/weather) are skipped: build on virtual courts 1..n and map them to the open court numbers afterwards.
  const open: number[] = [];
  for (let c = 1; c <= cfg.courts; c++) if (!(cfg.closed ?? []).includes(c)) open.push(c);
  const nOpen = Math.max(1, open.length);
  if (open.length === 0) open.push(1);
  const remap = (list: MatchItem[]): MatchItem[] => list.map((m) => ({ ...m, court: open[m.court - 1] ?? m.court }));
  const shares = allocateCourts(pools.map((pl) => pl.list.length), nOpen);
  pools.forEach((pool, idx) => {
    const share = shares[idx];
    if (share < 1) return;
    const res = buildPoolMatches(round, format, pool.list, standings, share, nextCourt, cfg.initialScores, scoreOffset, pool.prefix, cfg.random === true, { algo: cfg.algo ?? "classic", history: cfg.history ?? [], amAlgo: cfg.amAlgo ?? "team", amMaxRounds: cfg.amMaxRounds ?? null, amPools: cfg.amPools });
    all.push(...res.matches);
    nextCourt += res.used;
    scoreOffset += res.used;
  });
  if (cfg.priorities && cfg.groups.length >= 2 && nOpen > 1) {
    const prios: Record<string, number[]> = {};
    Object.keys(cfg.priorities).forEach((g) => {
      prios[g] = (cfg.priorities as Record<string, number[]>)[g].map((c) => open.indexOf(c) + 1).filter((i) => i > 0);
    });
    return remap(assignCourtsByPriority(all, cfg.groups, cfg.playerGroups, nOpen, prios));
  }
  return remap(all);
}

// Court priorities per group: each group gets its highest free priority court first (pass by pass).
// Extra matches of a larger group spill over to its next priority courts, including courts of groups with fewer matches.
function assignCourtsByPriority(
  list: MatchItem[],
  groups: string[],
  pg: Record<string, string>,
  courts: number,
  prios: Record<string, number[]>
): MatchItem[] {
  const groupOfMatch = (m: MatchItem): string => {
    const g = pg[m.teamA[0]];
    return g && groups.includes(g) ? g : groups[0];
  };
  const byGroup: Record<string, MatchItem[]> = {};
  groups.forEach((g) => (byGroup[g] = []));
  list.forEach((m) => byGroup[groupOfMatch(m)].push(m));
  const orderOf = (g: string): number[] => {
    const chosen = (prios[g] ?? []).filter((c, i, a) => c >= 1 && c <= courts && a.indexOf(c) === i);
    const rest: number[] = [];
    for (let c = 1; c <= courts; c++) if (!chosen.includes(c)) rest.push(c);
    return [...chosen, ...rest];
  };
  const free = new Set<number>();
  for (let c = 1; c <= courts; c++) free.add(c);
  const assigned = new Map<string, number>();
  const placed: Record<string, number> = {};
  groups.forEach((g) => (placed[g] = 0));
  for (let pass = 0; pass < courts && free.size > 0; pass++) {
    for (const g of groups) {
      const todo = byGroup[g];
      if (placed[g] >= todo.length || free.size === 0) continue;
      const order = orderOf(g);
      const candidates = [order[pass], ...order].filter((c, i, a) => c !== undefined && a.indexOf(c) === i) as number[];
      const court = candidates.find((c) => free.has(c));
      if (court === undefined) continue;
      assigned.set(todo[placed[g]].id, court);
      placed[g] += 1;
      free.delete(court);
    }
  }
  return list.map((m) => (assigned.has(m.id) ? { ...m, court: assigned.get(m.id) as number } : m));
}

// Build the matches of one group round on a given list of courts (court numbers, in priority order).
function buildGroupRound(
  group: string,
  round: number,
  format: FormatType,
  pool: string[],
  standings: StandingRow[],
  courtsList: number[],
  random = false,
  pair?: PairCtx
): MatchItem[] {
  if (courtsList.length === 0) return [];
  const res = buildPoolMatches(round, format, pool, standings, courtsList.length, 1, undefined, 0, group + "-g" + round + "-", random, pair);
  return res.matches.map((m, i) => ({ ...m, court: courtsList[i] ?? m.court, group, id: group + "-g" + round + "-c" + (courtsList[i] ?? m.court) }));
}

// byePts > 0 (Mexicano only): every missing game compared to the most-played player of the same table/group gives byePts compensation points.
// byePts = Math.floor(targetValue / 2), valid for "Gesamtanzahl" (e.g. 21 -> 10) and "Gewinnzahl" (e.g. 6 -> 3).
// points = real points + comp. Only really played games count in "played".
function computeStandings(players: string[], matches: MatchItem[], byePts = 0, groupKey?: Record<string, string>): StandingRow[] {
  const map = new Map<string, { points: number; diff: number; wins: number; draws: number; losses: number; played: number }>();
  for (const p of players) {
    map.set(p, { points: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0 });
  }
  for (const m of matches) {
    // A match without any entered result (0:0, e.g. skipped when the round was closed) is not a played game.
    if (m.scoreA === 0 && m.scoreB === 0) continue;
    const diffA = m.scoreA - m.scoreB;
    const diffB = m.scoreB - m.scoreA;
    for (const p of m.teamA) {
      const st = map.get(p);
      if (st) {
        st.points += m.scoreA;
        st.diff += diffA;
        st.played += 1;
        if (m.scoreA > m.scoreB) st.wins += 1;
        else if (m.scoreA === m.scoreB) st.draws += 1;
        else st.losses += 1;
      }
    }
    for (const p of m.teamB) {
      const st = map.get(p);
      if (st) {
        st.points += m.scoreB;
        st.diff += diffB;
        st.played += 1;
        if (m.scoreB > m.scoreA) st.wins += 1;
        else if (m.scoreA === m.scoreB) st.draws += 1;
        else st.losses += 1;
      }
    }
  }
  const maxPlayedOf = new Map<string, number>();
  if (byePts > 0) {
    for (const [p, st] of map.entries()) {
      const k = groupKey?.[p] ?? "";
      maxPlayedOf.set(k, Math.max(maxPlayedOf.get(k) ?? 0, st.played));
    }
  }
  return Array.from(map.entries())
    .map(([player, st]) => {
      const comp = byePts > 0 ? Math.max(0, (maxPlayedOf.get(groupKey?.[player] ?? "") ?? 0) - st.played) * byePts : 0;
      return { rank: 0, player, ...st, points: st.points + comp, comp };
    })
    .sort((a, b) => b.points - a.points || b.diff - a.diff || b.wins - a.wins || a.player.localeCompare(b.player))
    .map((row, idx) => ({ ...row, rank: idx + 1 }));
}

function ParahybaLogo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="Parahyba Padel Logo">
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#0A1F56" stroke="#F78812" strokeWidth="2.5" />
      <ellipse cx="26" cy="24" rx="11" ry="13" stroke="#F78812" strokeWidth="3.2" fill="#051338" />
      <circle cx="22" cy="20" r="1.6" fill="#F78812" />
      <circle cx="26" cy="20" r="1.6" fill="#F78812" />
      <circle cx="30" cy="20" r="1.6" fill="#F78812" />
      <circle cx="22" cy="25" r="1.6" fill="#F78812" />
      <circle cx="26" cy="25" r="1.6" fill="#F78812" />
      <circle cx="30" cy="25" r="1.6" fill="#F78812" />
      <circle cx="24" cy="30" r="1.6" fill="#F78812" />
      <circle cx="28" cy="30" r="1.6" fill="#F78812" />
      <rect x="23.5" y="37" width="5" height="14" rx="2" fill="#F78812" />
      <path d="M35 16 H45 C51 16 54 20 54 25.5 C54 31 51 35 45 35 H35" stroke="#FF9B1A" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="49" cy="47" r="5.5" fill="#D8F028" />
    </svg>
  );
}

type ScanTarget = "setup" | "late";
type ScanPhase = "choose" | "reading" | "review";
type ScanStatus = "ok" | "dup" | "noise";

interface ScanRow {
  id: string;
  name: string;
  checked: boolean;
  group: GroupName;
}

// Simulated OCR output of a Gripo/WhatsApp registration screenshot (prototype demo).
const DEMO_OCR_LINES: string[] = [
  "Confirmados (8)",
  "1. Lucas M.",
  "2. Beatriz Almeida",
  "3. Rafael S.",
  "4. Pedro Henrique ✅",
  "5. Juliana Costa",
  "Quadra 1 - 19h",
  "6. Mariana L.",
  "7. Felipe Souza",
  "+55 83 99999-1234",
  "8. Camila R.",
  "9. Bruno Tavares",
];

function cleanScanName(raw: string): string {
  return raw
    .replace(/^\s*\d+\s*[.)\-:]\s*/, "")
    .replace(/[^\p{L}\p{M}\s.'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyScanLine(raw: string, existing: string[]): ScanStatus {
  const name = cleanScanName(raw);
  const letters = name.replace(/[^\p{L}]/gu, "");
  if (letters.length < 2) return "noise";
  if (/\d{1,2}\s*[:h]\s*\d{0,2}/i.test(raw) || /quadra|confirmad|lista de espera|inscrit|\bvs\b/i.test(raw)) return "noise";
  if (existing.some((p) => p.trim().toLowerCase() === name.toLowerCase())) return "dup";
  return "ok";
}

// QR Code (Model 2, byte mode, error correction M, versions 1..20), compact encoder for the prototype.
const QR_M_BLOCKS: number[][] = [
  // [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
  [10, 1, 16, 0, 0],
  [16, 1, 28, 0, 0],
  [26, 1, 44, 0, 0],
  [18, 2, 32, 0, 0],
  [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0],
  [18, 4, 31, 0, 0],
  [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37],
  [26, 4, 43, 1, 44],
  [30, 1, 50, 4, 51],
  [22, 6, 36, 2, 37],
  [22, 8, 37, 1, 38],
  [24, 4, 40, 5, 41],
  [24, 5, 41, 5, 42],
  [28, 7, 45, 3, 46],
  [28, 10, 46, 1, 47],
  [28, 9, 43, 4, 44],
  [26, 3, 44, 11, 45],
  [24, 3, 41, 13, 42],
];
const QR_ALIGN: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]];

function qrUtf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return out;
}

function qrMul(a: number, b: number): number {
  let r = 0;
  let x = a;
  let y = b;
  while (y > 0) {
    if (y & 1) r ^= x;
    y >>= 1;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  return r;
}

function qrRsDivisor(degree: number): number[] {
  let result: number[] = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = qrMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = qrMul(root, 2);
  }
  return result;
}

function qrRsRemainder(data: number[], divisor: number[]): number[] {
  const result: number[] = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    for (let i = 0; i < divisor.length; i++) result[i] ^= qrMul(divisor[i], factor);
  }
  return result;
}

function qrEncode(text: string): boolean[][] | null {
  const bytes = qrUtf8(text);
  let version = 0;
  for (let v = 1; v <= 20; v++) {
    const b = QR_M_BLOCKS[v - 1];
    const dataCw = b[1] * b[2] + b[3] * b[4];
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 <= dataCw * 8) {
      version = v;
      break;
    }
  }
  if (!version) return null;
  const blk = QR_M_BLOCKS[version - 1];
  const dataCw = blk[1] * blk[2] + blk[3] * blk[4];
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(4, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const cap = dataCw * 8;
  pushBits(0, Math.min(4, cap - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  for (let pad = 0xec; data.length < dataCw; pad ^= 0xec ^ 0x11) data.push(pad);

  const divisor = qrRsDivisor(blk[0]);
  const blocks: number[][] = [];
  const ecs: number[][] = [];
  let off = 0;
  for (let g = 0; g < 2; g++) {
    const n = g === 0 ? blk[1] : blk[3];
    const len = g === 0 ? blk[2] : blk[4];
    for (let k = 0; k < n; k++) {
      const d = data.slice(off, off + len);
      off += len;
      blocks.push(d);
      ecs.push(qrRsRemainder(d, divisor));
    }
  }
  const all: number[] = [];
  const maxLen = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.length) all.push(b[i]);
  for (let i = 0; i < blk[0]; i++) for (const e of ecs) all.push(e[i]);

  const size = 17 + 4 * version;
  const mod: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const setF = (x: number, y: number, dark: boolean) => {
    mod[y][x] = dark;
    fn[y][x] = true;
  };
  const drawFinder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        setF(x, y, d !== 2 && d !== 4);
      }
    }
  };
  const drawAlign = (cx: number, cy: number) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  };
  const drawFormat = (mask: number) => {
    const data = (0 << 3) | mask; // ECC M = 0b00
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const fbits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((fbits >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
    setF(8, 7, bit(6));
    setF(8, 8, bit(7));
    setF(7, 8, bit(8));
    for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
    setF(8, size - 8, true);
  };
  // function patterns
  for (let i = 0; i < size; i++) {
    setF(6, i, i % 2 === 0);
    setF(i, 6, i % 2 === 0);
  }
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);
  const align = QR_ALIGN[version - 1];
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const last = align.length - 1;
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      drawAlign(align[i], align[j]);
    }
  }
  drawFormat(0);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const vbits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const b = ((vbits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const c = Math.floor(i / 3);
      setF(a, c, b);
      setF(c, a, b);
    }
  }
  // data placement
  let bi = 0;
  const totalBits = all.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fn[y][x] && bi < totalBits) {
          mod[y][x] = ((all[bi >> 3] >> (7 - (bi & 7))) & 1) === 1;
          bi++;
        }
      }
    }
  }
  const maskFn = (m: number, x: number, y: number): boolean => {
    switch (m) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  };
  const applyMask = (m: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && maskFn(m, x, y)) mod[y][x] = !mod[y][x];
  };
  const penalty = (): number => {
    let p = 0;
    const lines: boolean[][] = [];
    for (let y = 0; y < size; y++) lines.push(mod[y].slice());
    for (let x = 0; x < size; x++) lines.push(mod.map((row) => row[x]));
    for (const line of lines) {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && line[i] === line[i - 1]) run++;
        else {
          if (run >= 5) p += 3 + (run - 5);
          run = 1;
        }
      }
      const s = line.map((b) => (b ? "1" : "0")).join("");
      let idx = s.indexOf("10111010000");
      while (idx !== -1) {
        p += 40;
        idx = s.indexOf("10111010000", idx + 1);
      }
      idx = s.indexOf("00001011101");
      while (idx !== -1) {
        p += 40;
        idx = s.indexOf("00001011101", idx + 1);
      }
    }
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = mod[y][x];
        if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
      }
    }
    let dark = 0;
    for (const row of mod) for (const c of row) if (c) dark++;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    p += k * 10;
    return p;
  };
  let best = 0;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m);
    drawFormat(m);
    const s = penalty();
    if (s < bestScore) {
      bestScore = s;
      best = m;
    }
    applyMask(m);
  }
  applyMask(best);
  drawFormat(best);
  return mod;
}

type InviteStatus = "open" | "active" | "revoked" | "expired";

interface CoOrganizer {
  id: string;
  name: string;
  note: string; // optional e-mail or note, never required
  role: "main" | "co";
  status: InviteStatus;
  token: string; // demo token of the current one-time link
}

// Demo entries so the one-time-link flow can be tested right away in the prototype.
const INITIAL_CO_ORGANIZERS: CoOrganizer[] = [
  { id: "main1", name: "Patrick", note: "", role: "main", status: "active", token: "" },
  { id: "co1", name: "Bia Santos", note: "bia.santos@exemplo.com", role: "co", status: "open", token: "DEMO_INVITE_TOKEN_01" },
];

function isHttpsUrl(value: string): boolean {
  return /^https:\/\/[^\s/]+\.[^\s]+$/i.test(value.trim()) || /^https:\/\/[^\s/]+$/i.test(value.trim());
}

interface TournamentTemplate {
  id: string;
  name: string;
  format: FormatType;
  scoreUnit: ScoreUnit;
  scoreMode: ScoreMode;
  targetValue: number;
  groupDefs: GroupDef[];
  courtNames: string[];
  courtStreams: string[];
  courtPrios: Record<string, number[]>;
  minPlayers: string;
  maxPlayers: string;
}

const TEMPLATE_KEY = "parahyba-padel-templates-v1";

const DEFAULT_TEMPLATES: TournamentTemplate[] = [
  {
    id: "tpl-mex-abend",
    name: "Mexicano Abend (2 Plätze)",
    format: "mexicano",
    scoreUnit: "games",
    scoreMode: "total",
    targetValue: 6,
    groupDefs: [
      { id: "g-iniciante", name: "Iniciante", active: false },
      { id: "g-intermediario", name: "Intermediário", active: false },
      { id: "g-avancado", name: "Avançado", active: false },
    ],
    courtNames: ["Quadra 1", "Quadra 2"],
    courtStreams: ["", ""],
    courtPrios: {},
    minPlayers: "8",
    maxPlayers: "16",
  },
  {
    id: "tpl-ame-3g",
    name: "Americano 3 Gruppen (3 Plätze)",
    format: "americano",
    scoreUnit: "games",
    scoreMode: "total",
    targetValue: 6,
    groupDefs: [
      { id: "g-iniciante", name: "Iniciante", active: true },
      { id: "g-intermediario", name: "Intermediário", active: true },
      { id: "g-avancado", name: "Avançado", active: true },
    ],
    courtNames: ["Quadra 1", "Quadra 2", "Quadra 3"],
    courtStreams: ["", "", ""],
    courtPrios: { "g-iniciante": [1, 2], "g-intermediario": [2, 3], "g-avancado": [3, 1] },
    minPlayers: "12",
    maxPlayers: "24",
  },
  {
    id: "tpl-demo-2plus1",
    name: "Gruppen 2+1 Plätze (Demo)",
    format: "mexicano",
    scoreUnit: "games",
    scoreMode: "total",
    targetValue: 6,
    groupDefs: [
      { id: "g-iniciante", name: "Iniciante", active: true },
      { id: "g-intermediario", name: "Intermediário", active: false },
      { id: "g-avancado", name: "Avançado", active: true },
    ],
    courtNames: ["Quadra 1", "Quadra 2", "Quadra 3"],
    courtStreams: ["", "", ""],
    courtPrios: { "g-iniciante": [1, 2], "g-avancado": [3, 1] },
    minPlayers: "12",
    maxPlayers: "24",
  },
];

const DEMO_2PLUS1_PLAYERS: Array<[string, string]> = [
  ["Lucas M.", "g-iniciante"],
  ["Rafael S.", "g-iniciante"],
  ["Camila R.", "g-iniciante"],
  ["Bruno T.", "g-iniciante"],
  ["Mariana L.", "g-iniciante"],
  ["Diego P.", "g-iniciante"],
  ["Fernanda C.", "g-iniciante"],
  ["Thiago A.", "g-iniciante"],
  ["Ana P.", "g-avancado"],
  ["João V.", "g-avancado"],
  ["Beatriz M.", "g-avancado"],
  ["Caio F.", "g-avancado"],
];

function cleanPrios(prios: Record<string, number[]>, courts: number): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  Object.keys(prios).forEach((g) => {
    const seen: number[] = [];
    (prios[g] ?? []).forEach((c) => {
      if (c >= 1 && c <= courts && !seen.includes(c)) seen.push(c);
    });
    out[g] = seen.slice(0, Math.max(0, courts - 1));
  });
  return out;
}

export default function App() {
  const [view, setView] = useState<ViewId>("live");
  const [phase, setPhase] = useState<Phase>("live");
  const [courtsOpen, setCourtsOpen] = useState<boolean>(false);
  const [coOpen, setCoOpen] = useState<boolean>(false);
  const [moreOpen, setMoreOpen] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [viewerFilter, setViewerFilter] = useState<string>("");
  const [viewerFilterFocus, setViewerFilterFocus] = useState<boolean>(false);
  const [scanPreview, setScanPreview] = useState<string>("");
  const [scanUploaded, setScanUploaded] = useState<boolean>(false);
  const [role, setRole] = useState<RoleId>("organizer");
  const [lang, setLang] = useState<Lang>("de");
  const tx = (de: string, pt: string): string => (lang === "pt" ? pt : de);
  const [tournaments, setTournaments] = useState<OverviewTournament[]>(INITIAL_TOURNAMENTS);
  const [activeIsTest, setActiveIsTest] = useState<boolean>(false);
  const [title, setTitle] = useState<string>("Torneio Americano Solidário");
  const [startDate, setStartDate] = useState<string>("2026-12-19");
  const [startTime, setStartTime] = useState<string>("16:30");
  const [endTime, setEndTime] = useState<string>("");
  const [scoreUnit, setScoreUnit] = useState<ScoreUnit>("games");
  const [scoreMode, setScoreMode] = useState<ScoreMode>("total");
  const [targetValue, setTargetValue] = useState<number>(6);
  const [targetInput, setTargetInput] = useState<string>("6");
  const [groupDefs, setGroupDefs] = useState<GroupDef[]>(INITIAL_GROUP_DEFS);
  const [newGroupName, setNewGroupName] = useState<string>("");
  const selectedGroups: GroupName[] = groupDefs.filter((g) => g.active).map((g) => g.id);
  const [playerGroups, setPlayerGroups] = useState<Record<string, GroupName>>({});
  const [groupFilter, setGroupFilter] = useState<string>("Alle");
  const [courtNames, setCourtNames] = useState<string[]>(["Quadra 1", "Quadra 2"]);
  const [closedCourts, setClosedCourts] = useState<number[]>([]);
  const [courtMsg, setCourtMsg] = useState<string | null>(null);
  const [courtMoveFor, setCourtMoveFor] = useState<string | null>(null);
  const [courtStreams, setCourtStreams] = useState<string[]>(["https://youtube.com/live/parahyba-quadra-1", ""]);
  const [minPlayers, setMinPlayers] = useState<string>("");
  const [maxPlayers, setMaxPlayers] = useState<string>("");
  const [courtPrios, setCourtPrios] = useState<Record<string, number[]>>({});
  const [mergeOpen, setMergeOpen] = useState<boolean>(false);
  const [mergeSel, setMergeSel] = useState<GroupName[]>([]);
  const [mergeName, setMergeName] = useState<string>("");
  const [mergeNameEdited, setMergeNameEdited] = useState<boolean>(false);
  const [startBlockMsg, setStartBlockMsg] = useState<string>("");
  const mergeBoxRef = useRef<HTMLDivElement | null>(null);
  const [prioOpen, setPrioOpen] = useState<boolean>(false);
  const [templates, setTemplates] = useState<TournamentTemplate[]>(DEFAULT_TEMPLATES);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [tplSaveOpen, setTplSaveOpen] = useState<boolean>(false);
  const [tplName, setTplName] = useState<string>("");
  const [tplDeleteAsk, setTplDeleteAsk] = useState<boolean>(false);
  const [langMenuOpen, setLangMenuOpen] = useState<boolean>(false);
  const [groupTableFilter, setGroupTableFilter] = useState<string>("Alle");
  const [roundAnim, setRoundAnim] = useState<{ id: number; leaving: MatchItem[] } | null>(null);
  const [groupRounds, setGroupRounds] = useState<Record<string, number>>({});
  const [groupAnims, setGroupAnims] = useState<Record<string, { id: number; leaving: MatchItem[] }>>({});
  const groupAnimTimers = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});
  const [groupRandomRounds, setGroupRandomRounds] = useState<Record<string, number[]>>({});
  const roundAnimTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [latePlayer, setLatePlayer] = useState<string>("");
  const [lateGroup, setLateGroup] = useState<GroupName>("g-iniciante");
  const [scanTarget, setScanTarget] = useState<ScanTarget | null>(null);
  const [scanPhase, setScanPhase] = useState<ScanPhase>("choose");
  const [scanRows, setScanRows] = useState<ScanRow[]>([]);
  const [scanFile, setScanFile] = useState<string>("");
  const [coOrganizers, setCoOrganizers] = useState<CoOrganizer[]>(INITIAL_CO_ORGANIZERS);
  const [inviteName, setInviteName] = useState<string>("");
  const [inviteNote, setInviteNote] = useState<string>("");
  const [inviteCardId, setInviteCardId] = useState<string>("co1");
  const [inviteSheetOpen, setInviteSheetOpen] = useState<boolean>(false);
  const [accessInfoOpen, setAccessInfoOpen] = useState<boolean>(false);
  const [activationId, setActivationId] = useState<string>("");
  const [activationDone, setActivationDone] = useState<boolean>(false);
  const [installOpen, setInstallOpen] = useState<boolean>(false);
  const [loggedInAs, setLoggedInAs] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [modeInfoOpen, setModeInfoOpen] = useState<boolean>(false);
  const [format, setFormat] = useState<FormatType>("mexicano");
  const [mexAlgo, setMexAlgo] = useState<MexAlgo>("classic");
  const [amAlgo, setAmAlgo] = useState<AmAlgo>("team");
  const [amMaxRounds, setAmMaxRounds] = useState<string>("");
  const [amPools, setAmPools] = useState<Record<string, "A" | "B">>({});
  const [amInfoOpen, setAmInfoOpen] = useState<boolean>(false);
  const [amInfoTab, setAmInfoTab] = useState<AmAlgo | "compare">("team");
  const [changelogOpen, setChangelogOpen] = useState<boolean>(false);
  const [sysOpen, setSysOpen] = useState<boolean>(false);
  const [appPage, setAppPage] = useState<AppPage>(null);
  const [appPageBack, setAppPageBack] = useState<AppPage>(null);
  const [managedInitial] = useState<ManagedTournament[]>(() => demoManagedTournaments());
  const [managedTournaments, setManagedTournaments] = useState<ManagedTournament[]>(() => demoManagedTournaments());
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [photoDeleteConfirm, setPhotoDeleteConfirm] = useState<boolean>(false);
  const [cacheSettings, setCacheSettings] = useState<CacheSettings>(DEFAULT_CACHE_SETTINGS);
  const [cacheSavedNote, setCacheSavedNote] = useState<string>("");
  const [cacheFocus, setCacheFocus] = useState<string>("");
  const [archivedIds, setArchivedIds] = useState<string[]>([]);
  const [archiveConfirm, setArchiveConfirm] = useState<string | null>(null);
  const [sysDemo, setSysDemo] = useState<"normal" | "warn">("normal");
  const [algoInfoOpen, setAlgoInfoOpen] = useState<boolean>(false);
  const [algoInfoTab, setAlgoInfoTab] = useState<MexAlgo | "compare">("classic");
  const [eloListOpen, setEloListOpen] = useState<boolean>(false);
  const [players, setPlayers] = useState<string[]>(INITIAL_PLAYERS);
  const [newPlayer, setNewPlayer] = useState<string>("");

  const [matches, setMatches] = useState<MatchItem[]>(() => {
    const cfg: RoundConfig = { courts: 2, groups: [], playerGroups: {} };
    const r1 = buildRoundMatches(1, "mexicano", INITIAL_PLAYERS, [], {
      ...cfg,
      initialScores: [
        [4, 2],
        [3, 3],
      ],
    });
    const st1 = computeStandings(INITIAL_PLAYERS, r1);
    const r2 = buildRoundMatches(2, "mexicano", INITIAL_PLAYERS, st1, cfg);
    return [...r1, ...r2];
  });

  const [photos, setPhotos] = useState<DemoPhoto[]>(INITIAL_PHOTOS);
  const [photoCompressNote, setPhotoCompressNote] = useState<string>("");
  const [showGpsPublic, setShowGpsPublic] = useState<boolean>(false);
  const [randomRounds, setRandomRounds] = useState<number[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [countdown, setCountdown] = useState<number>(15);
  const [toast, setToast] = useState<string>("");
  const [online, setOnline] = useState<boolean>(true);
  const [pendingChanges, setPendingChanges] = useState<number>(0);
  const [revision, setRevision] = useState<number>(1);
  const [picker, setPicker] = useState<ScorePicker | null>(null);
  const [newOnes, setNewOnes] = useState<string[]>([]);
  const [dragPlayer, setDragPlayer] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dropGroup, setDropGroup] = useState<GroupName | null>(null);
  const [dropSpot, setDropSpot] = useState<DropSpot | null>(null);
  const [moveFor, setMoveFor] = useState<string | null>(null);
  const moveOpenedAt = useRef(0);
  const pendingTap = useRef<string | null>(null);
  const appRootRef = useRef<HTMLDivElement | null>(null);
  const [pressHold, setPressHold] = useState<string | null>(null);
  const cardDrag = useRef<CardDragState | null>(null);
  const [pickHover, setPickHover] = useState<number | null>(null);
  const pickDrag = useRef<PickDrag>({ active: false, moved: false, sx: 0, sy: 0, hover: null });

  useEffect(() => {
    if (!autoRefresh || view !== "tv") return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 15 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, view]);

  useEffect(() => {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      const raw = window.localStorage.getItem(TEMPLATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setTemplates(parsed as TournamentTemplate[]);
      }
    } catch (e) {
      // localStorage unavailable: keep defaults in memory
    }
  }, []);

  const persistTemplates = (next: TournamentTemplate[]) => {
    setTemplates(next);
    try {
      if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(TEMPLATE_KEY, JSON.stringify(next));
    } catch (e) {
      // ignore storage errors
    }
  };

  const currentRound = useMemo(() => {
    return matches.reduce((max, m) => (m.round > max ? m.round : max), 1);
  }, [matches]);

  const byePts = format === "mexicano" ? Math.floor(targetValue / 2) : 0;
  const teamMode = format === "americano" && amAlgo === "team";
  const standings = useMemo(
    () =>
      teamMode
        ? computeTeamStandings(players, matches, selectedGroups.length > 0 ? playerGroups : undefined)
        : computeStandings(players, matches, byePts, selectedGroups.length > 0 ? playerGroups : undefined),
    [players, matches, byePts, selectedGroups, playerGroups, teamMode]
  );
  const shownStandings = useMemo(() => {
    const rows = selectedGroups.length > 0 && groupFilter !== "Alle"
      ? standings.filter((s) => {
          const first = teamMode ? s.player.split(" / ")[0] : s.player;
          return playerGroups[first] === groupFilter;
        })
      : standings;
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }, [standings, selectedGroups, groupFilter, playerGroups, teamMode]);

  const currentRoundMatches = useMemo(
    () => matches.filter((m) => m.round === currentRound),
    [matches, currentRound]
  );

  const completedRounds = useMemo(() => {
    const done = matches.filter((m) => m.completed);
    const byRound = new Map<number, MatchItem[]>();
    for (const m of done) {
      const list = byRound.get(m.round) ?? [];
      list.push(m);
      byRound.set(m.round, list);
    }
    return Array.from(byRound.entries()).sort((a, b) => b[0] - a[0]);
  }, [matches]);

  const roundCfg: RoundConfig = {
    courts: courtNames.length,
    groups: selectedGroups,
    playerGroups,
    priorities: courtPrios,
    closed: closedCourts,
    algo: format === "mexicano" ? mexAlgo : "classic",
    history: matches,
    amAlgo,
    amMaxRounds: (() => { const n = parseInt(amMaxRounds, 10); return Number.isFinite(n) && n > 0 ? n : null; })(),
    amPools,
  };

  const nextRoundPreview = useMemo(() => {
    return buildRoundMatches(currentRound + 1, format, players, standings, roundCfg);
  }, [currentRound, format, players, standings, courtNames, selectedGroups, playerGroups, closedCourts, courtPrios, mexAlgo, amAlgo, amMaxRounds, amPools, matches]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  function noteChange() {
    if (online) {
      setRevision((r) => r + 1);
    } else {
      setPendingChanges((n) => n + 1);
    }
  }

  function syncPending(reason: string) {
    if (pendingChanges > 0) {
      setRevision((r) => r + pendingChanges);
      showToast(reason + " " + pendingChanges + (pendingChanges === 1 ? tx(" offene Änderung", " alteração pendente") : tx(" offene Änderungen", " alterações pendentes")) + tx(" synchronisiert (Organizer-wins).", " sincronizada(s) (vale o organizador)."));
    } else {
      showToast(reason + tx(" Keine offenen Änderungen.", " Nenhuma alteração pendente."));
    }
    setPendingChanges(0);
    setOnline(true);
  }

  function handleGoOffline() {
    setOnline(false);
    showToast(tx("Offline-Modus: Das Turnier läuft komplett lokal im Browser weiter.", "Modo offline: o torneio continua totalmente local no navegador."));
  }

  function handleGoOnline() {
    syncPending(tx("Wieder online:", "Online novamente:"));
  }

  function handleSyncNow() {
    syncPending(tx("Jetzt synchronisiert:", "Sincronizado agora:"));
  }

  function handleRoleChange(next: RoleId) {
    setRole(next);
    if (next === "viewer" && (appPage === "system" || appPage === "photos" || appPage === "cache")) setAppPage(null);
    setLoggedInAs("");
    setMenuOpen(false);
    if (next === "viewer") {
      if (view === "setup" || view === "overview" || view === "tv") setView("live");
      if (activeIsTest) {
        setActiveIsTest(false);
        setTitle("Torneio Americano Solidário");
        showToast(tx("Zuschauer-Ansicht: Test-Turniere sind nicht sichtbar, zurück zum Club-Turnier.", "Visão do espectador: torneios de teste não aparecem, voltando ao torneio do clube."));
      }
      return;
    }
    if (next === "organizer" && activeIsTest) {
      setActiveIsTest(false);
      setTitle("Torneio Americano Solidário");
      setView("overview");
      showToast(tx("Organisator: Das Test-Turnier ist für den Club unsichtbar (is_test = 1).", "Organizador: o torneio de teste fica invisível para o clube (is_test = 1)."));
      return;
    }
    if (view !== "setup" && view !== "live") setView("overview");
  }

  function handleCreateTestTournament() {
    const n = tournaments.filter((t) => t.isTest).length + 1;
    const next: OverviewTournament = {
      id: "test-" + Date.now(),
      title: "Test-Turnier " + n + " (Patrick)",
      date: "21/12/2026",
      format: "Mexicano",
      status: "Entwurf",
      players: 8,
      isTest: true,
    };
    setTournaments((prev) => [next, ...prev]);
    showToast(tx("Test-Turnier angelegt (is_test = 1). Für Organisator und Zuschauer unsichtbar.", "Torneio de teste criado (is_test = 1). Invisível para organizador e espectadores."));
  }

  function handleDeleteTestTournament(id: string) {
    const t = tournaments.find((x) => x.id === id);
    setTournaments((prev) => prev.filter((x) => x.id !== id));
    if (t && activeIsTest && title === t.title) {
      setActiveIsTest(false);
      setTitle("Torneio Americano Solidário");
    }
    showToast(tx("Test-Turnier gelöscht, inklusive zugehöriger Test-Fotos (Demo).", "Torneio de teste excluído, incluindo as fotos de teste (demo)."));
  }

  function handleOpenTournament(t: OverviewTournament) {
    setRandomRounds([]);
    setActiveIsTest(t.isTest);
    setTitle(t.title);
    setView("live");
    setPhase(t.status === "Laufend" ? "live" : t.status === "Abgeschlossen" ? "finished" : "upcoming");
    showToast(
      t.isTest
        ? tx("Test-Turnier geöffnet (nur Super-Admin).", "Torneio de teste aberto (somente Super-Admin).")
        : role === "superadmin"
          ? tx("Club-Turnier geöffnet, Super-Admin kann es bearbeiten.", "Torneio do clube aberto, o Super-Admin pode editá-lo.")
          : tx("Turnier geöffnet.", "Torneio aberto.")
    );
  }

  function toggleCourtClosed(c: number) {
    if (!closedCourts.includes(c) && closedCourts.length + 1 >= courtNames.length) {
      setCourtMsg(tx("Mindestens ein Platz muss offen bleiben.", "Pelo menos uma quadra precisa ficar aberta."));
      setTimeout(() => setCourtMsg(null), 4000);
      return;
    }
    setCourtMsg(null);
    const nm = courtNames[c - 1] ?? "Quadra " + c;
    if (closedCourts.includes(c)) {
      setClosedCourts((prev) => prev.filter((x) => x !== c));
      showToast(nm + tx(" wieder freigegeben. Sie steht ab der nächsten Runde zur Verfügung.", " liberada novamente. Fica disponível a partir da próxima rodada."));
    } else {
      setClosedCourts((prev) => [...prev, c]);
      showToast(nm + tx(" gesperrt (Wetter/Regen). Neue Runden belegen sie nicht mehr.", " bloqueada (clima/chuva). As novas rodadas não a usam mais."));
    }
    noteChange();
  }

  function moveMatchCourt(id: string, c: number) {
    const occupied = matches.some((o) => o.id !== id && o.court === c && !o.completed && o.scoreA === 0 && o.scoreB === 0 && (perGroupRounds ? o.round === groupRoundOf(matchGroup(o)) : o.round === currentRound) && !o.queued);
    setMatches((prev) => prev.map((m) => (m.id === id ? { ...m, court: c, queued: occupied } : m)));
    setCourtMoveFor(null);
    noteChange();
    const nm = courtNames[c - 1] ?? "Quadra " + c;
    showToast(occupied ? tx("Spiel wartet auf ", "Partida aguarda ") + nm + "." : tx("Spiel auf ", "Partida movida para ") + nm + tx(" verlegt.", "."));
  }

  function handleAddPlayer() {
    const trimmed = newPlayer.trim();
    if (!trimmed) return;
    if (players.includes(trimmed)) {
      showToast(tx("Spieler ist bereits in der Liste.", "O jogador já está na lista."));
      return;
    }
    if (maxReached) {
      showToast(maxReachedMsg);
      return;
    }
    setPlayers((prev) => [...prev, trimmed]);
    if (groupsActive) {
      const g = smallestGroup();
      setPlayerGroups((prev) => ({ ...prev, [trimmed]: g }));
      setNewOnes((prev) => [...prev, trimmed]);
      setMoveFor(trimmed);
      showToast(trimmed + tx(" zu ", " adicionado a ") + groupNameOf(g) + tx(" hinzugefügt (zum Verschieben ziehen)", " (arraste para mover)"));
    }
    setNewPlayer("");
    noteChange();
  }

  function handlePlayerKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddPlayer();
    }
  }

  function handleRemovePlayer(name: string) {
    if (players.length <= 4) {
      showToast(tx("Mindestens 4 Spieler erforderlich.", "São necessários pelo menos 4 jogadores."));
      return;
    }
    setPlayers((prev) => prev.filter((p) => p !== name));
    setNewOnes((prev) => prev.filter((n) => n !== name));
    noteChange();
  }

  const groupSize = (g: GroupName): number => players.filter((p) => groupOf(p) === g).length;

  // Short form for long combined names in narrow badges: "Iniciante / Intermediário" -> "Ini / Int".
  const shortGroupName = (name: string): string =>
    name.includes(" / ") && name.length > 16 ? name.split(" / ").map((part) => part.trim().slice(0, 3)).join(" / ") : name;

  function openMergeDialog() {
    const small = selectedGroups.filter((g) => groupSize(g) < 4);
    // Preselect the small groups only if at least two are small; with one small group start empty so nothing is merged by accident.
    // If every active group is small, start empty so "all together" is never preselected by accident.
    setMergeSel(small.length >= 2 && small.length < selectedGroups.length ? small : []);
    setMergeName("");
    setMergeNameEdited(false);
    setMergeOpen(true);
    setStartBlockMsg("");
    setTimeout(() => {
      try {
        mergeBoxRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch (e) {
        mergeBoxRef.current?.scrollIntoView();
      }
    }, 60);
  }

  function requestPrepareTournament() {
    if (super8Bad) {
      setStartBlockMsg(super8Warn);
      return;
    }
    if (players.length < 4) {
      setMergeOpen(false);
      setStartBlockMsg(tx("Insgesamt mindestens 4 Spieler nötig, aktuell ", "No total são necessários pelo menos 4 jogadores, atualmente ") + players.length + ".");
      return;
    }
    setStartBlockMsg("");
    if (selectedGroups.length >= 2 && selectedGroups.some((g) => groupSize(g) < 4)) {
      openMergeDialog();
      return;
    }
    handleStartTournament();
  }

  function toggleMergeSel(g: GroupName) {
    setMergeSel((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
    setMergeNameEdited(false);
  }

  function toggleMergeAll() {
    setMergeSel((prev) => (selectedGroups.every((g) => prev.includes(g)) ? [] : [...selectedGroups]));
    setMergeNameEdited(false);
  }

  // Merge the selected groups into the first selected one. Returns the resulting state.
  function mergeSelectedGroups() {
    const sel = selectedGroups.filter((g) => mergeSel.includes(g));
    const all = sel.length === selectedGroups.length;
    const target = sel[0];
    const mergedName = mergeNameEdited && mergeName.trim() ? mergeName.trim() : sel.map((g) => groupNameOf(g)).join(" / ");
    const members: string[] = [];
    sel.forEach((g) => players.filter((p) => groupOf(p) === g).forEach((p) => members.push(p)));
    const memberSet = new Set(members);
    const firstIdx = players.findIndex((p) => memberSet.has(p));
    const before = players.slice(0, firstIdx).filter((p) => !memberSet.has(p));
    const after = players.slice(firstIdx).filter((p) => !memberSet.has(p));
    const nextPlayers = [...before, ...members, ...after];
    const nextPG: Record<string, GroupName> = { ...playerGroups };
    members.forEach((p) => (nextPG[p] = target));
    let nextDefs: GroupDef[];
    let nextGroups: GroupName[];
    const nextPrios: Record<string, number[]> = { ...courtPrios };
    if (all) {
      nextDefs = groupDefs.map((d) => ({ ...d, active: false }));
      nextGroups = [];
    } else {
      nextDefs = groupDefs.filter((d) => !(sel.includes(d.id) && d.id !== target)).map((d) => (d.id === target ? { ...d, name: mergedName } : d));
      nextGroups = selectedGroups.filter((g) => !sel.includes(g) || g === target);
      sel.forEach((g) => {
        if (g !== target) delete nextPrios[g];
      });
    }
    return { sel, all, target, mergedName, members, nextPlayers, nextPG, nextDefs, nextGroups, nextPrios };
  }

  function startWithState(pl: string[], groups: GroupName[], pg: Record<string, GroupName>, prios: Record<string, number[]>) {
    setNewOnes([]);
    const r1 = buildRoundMatches(1, format, pl, [], { courts: courtNames.length, groups, playerGroups: pg, priorities: prios });
    setMatches(r1);
    const gr: Record<string, number> = {};
    groups.forEach((g) => (gr[g] = 1));
    setGroupRounds(gr);
    setGroupAnims({});
    setGroupRandomRounds({});
    setRandomRounds([]);
    noteChange();
    setView("live");
    setPhase("upcoming");
    showToast(tx("Turnier im ", "Torneio no modo ") + (format === "americano" ? "Americano" : "Mexicano") + tx("-Modus gestartet.", " iniciado."));
  }

  function limitsOk(): boolean {
    if (minLimit !== null && maxLimit !== null && minLimit > maxLimit) {
      showToast(tx("Min. Spieler ist grösser als Max. Spieler. Bitte Angaben korrigieren.", "O mínimo de jogadores é maior que o máximo. Corrija os valores."));
      return false;
    }
    if (minLimit !== null && players.length < minLimit) {
      showToast(tx("Minimum von ", "Mínimo de ") + minLimit + tx(" Spielern noch nicht erreicht (", " jogadores ainda não atingido (") + players.length + tx(" eingetragen). Bitte Spieler ergänzen oder das Minimum anpassen.", " cadastrados). Adicione jogadores ou ajuste o mínimo."));
      return false;
    }
    if (maxLimit !== null && players.length > maxLimit) {
      showToast(tx("Es sind mehr Spieler eingetragen (", "Há mais jogadores cadastrados (") + players.length + tx(") als das Maximum von ", ") do que o máximo de ") + maxLimit + tx(". Bitte Spieler entfernen oder das Maximum anpassen.", ". Remova jogadores ou ajuste o máximo."));
      return false;
    }
    return true;
  }

  function confirmMerge() {
    const sel = selectedGroups.filter((g) => mergeSel.includes(g));
    if (sel.length < 2) return;
    const total = sel.reduce((n, g) => n + groupSize(g), 0);
    if (total < 4) return;
    const m = mergeSelectedGroups();
    const remainingSmall = m.nextGroups.some((g) => m.nextPlayers.filter((p) => (m.nextPG[p] && m.nextGroups.includes(m.nextPG[p]) ? m.nextPG[p] : m.nextGroups[0]) === g).length < 4);
    setPlayers(m.nextPlayers);
    setPlayerGroups(m.nextPG);
    setGroupDefs(m.nextDefs);
    setCourtPrios(m.nextPrios);
    setGroupFilter("Alle");
    noteChange();
    if (remainingSmall) {
      setMergeSel([]);
      setMergeName("");
      setMergeNameEdited(false);
      showToast(tx("Gruppen zusammengelegt. Noch eine Gruppe unter 4 Spielern.", "Grupos unidos. Ainda há um grupo com menos de 4 jogadores."));
      return;
    }
    if (!limitsOk()) {
      setMergeOpen(false);
      return;
    }
    setMergeOpen(false);
    startWithState(m.nextPlayers, m.nextGroups, m.nextPG, m.nextPrios);
    if (m.all) showToast(tx("Alle Gruppen zusammengelegt. Alle spielen zusammen ohne Gruppenaufteilung.", "Todos os grupos unidos. Todos jogam juntos sem divisão em grupos."));
  }

  function startWithoutSmallGroups() {
    if (!limitsOk()) return;
    setMergeOpen(false);
    handleStartTournament(true);
  }

  function handleStartTournament(skipChecks = false) {
    setNewOnes([]);
    if (players.length < 4) {
      showToast(tx("Bitte mindestens 4 Spieler erfassen.", "Cadastre pelo menos 4 jogadores."));
      return;
    }
    if (!skipChecks && !limitsOk()) return;
    if (minLimit !== null && maxLimit !== null && minLimit > maxLimit) {
      showToast(tx("Min. Spieler ist grösser als Max. Spieler. Bitte Angaben korrigieren.", "O mínimo de jogadores é maior que o máximo. Corrija os valores."));
      return;
    }
    if (minLimit !== null && players.length < minLimit) {
      showToast(tx("Minimum von ", "Mínimo de ") + minLimit + tx(" Spielern noch nicht erreicht (", " jogadores ainda não atingido (") + players.length + tx(" eingetragen). Bitte Spieler ergänzen oder das Minimum anpassen.", " cadastrados). Adicione jogadores ou ajuste o mínimo."));
      return;
    }
    if (maxLimit !== null && players.length > maxLimit) {
      showToast(tx("Es sind mehr Spieler eingetragen (", "Há mais jogadores cadastrados (") + players.length + tx(") als das Maximum von ", ") do que o máximo de ") + maxLimit + tx(". Bitte Spieler entfernen oder das Maximum anpassen.", ". Remova jogadores ou ajuste o máximo."));
      return;
    }
    const r1 = buildRoundMatches(1, format, players, [], roundCfg);
    setMatches(r1);
    const gr: Record<string, number> = {};
    selectedGroups.forEach((g) => (gr[g] = 1));
    setGroupRounds(gr);
    setGroupAnims({});
    setGroupRandomRounds({});
    setRandomRounds([]);
    noteChange();
    setView("live");
    setPhase("upcoming");
    showToast(tx("Turnier im ", "Torneio no modo ") + (format === "americano" ? "Americano" : "Mexicano") + tx("-Modus gestartet.", " iniciado."));
  }

  function handleAdjustScore(matchId: string, team: "A" | "B", delta: number) {
    setMatches((prev) =>
      prev.map((m) => {
        if (m.id !== matchId) return m;
        if (scoreMode === "total") {
          const base = team === "A" ? m.scoreA : m.scoreB;
          const next = Math.max(0, Math.min(targetValue, base + delta));
          return team === "A"
            ? { ...m, scoreA: next, scoreB: targetValue - next, completed: true }
            : { ...m, scoreA: targetValue - next, scoreB: next, completed: true };
        }
        if (team === "A") {
          return { ...m, scoreA: Math.max(0, Math.min(targetValue, m.scoreA + delta)), completed: true };
        }
        return { ...m, scoreB: Math.max(0, Math.min(targetValue, m.scoreB + delta)), completed: true };
      })
    );
    noteChange();
  }

  function applyScore(m: MatchItem, team: "A" | "B", value: number): MatchItem {
    const next = Math.max(0, Math.min(targetValue, Math.round(value)));
    if (scoreMode === "total") {
      return team === "A"
        ? { ...m, scoreA: next, scoreB: targetValue - next, completed: true }
        : { ...m, scoreA: targetValue - next, scoreB: next, completed: true };
    }
    return team === "A" ? { ...m, scoreA: next, completed: true } : { ...m, scoreB: next, completed: true };
  }

  function handleSetScore(matchId: string, team: "A" | "B", raw: string) {
    const digits = raw.replace(/\D/g, "");
    const value = digits === "" ? 0 : parseInt(digits, 10);
    setMatches((prev) => prev.map((m) => (m.id === matchId ? applyScore(m, team, value) : m)));
    noteChange();
  }

  function pickLayout(target: number): { vertical: boolean; cols: number; cell: number } {
    if (target <= 10) return { vertical: true, cols: 1, cell: 42 };
    return { vertical: false, cols: target <= 24 ? 5 : 6, cell: 44 };
  }

  function placePicker(cx: number, cy: number, target: number): { left: number; top: number; cols: number; cell: number; vertical: boolean } {
    const lay = pickLayout(target);
    const mid = Math.round(target / 2);
    const vw = typeof window !== "undefined" ? window.innerWidth : 390;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const pad = 8;
    const rows = lay.vertical ? target + 1 : Math.ceil((target + 1) / lay.cols);
    const w = lay.cols * lay.cell + pad * 2;
    const h = rows * lay.cell + pad * 2 + (lay.vertical ? 0 : 26);
    const midCol = lay.vertical ? 0 : mid % lay.cols;
    const midRow = lay.vertical ? mid : Math.floor(mid / lay.cols);
    let left = cx - (pad + midCol * lay.cell + lay.cell / 2);
    let top = cy - (pad + (lay.vertical ? 0 : 26) + midRow * lay.cell + lay.cell / 2);
    left = Math.max(6, Math.min(left, vw - w - 6));
    top = Math.max(6, Math.min(top, vh - h - 6));
    return { left, top, cols: lay.cols, cell: lay.cell, vertical: lay.vertical };
  }

  function commitPick(matchId: string, team: "A" | "B", value: number) {
    setMatches((prev) => prev.map((m) => (m.id === matchId ? applyScore(m, team, value) : m)));
    noteChange();
    setPicker(null);
    setPickHover(null);
  }

  function hoverFromPoint(x: number, y: number): number | null {
    if (typeof document === "undefined") return null;
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const item = el && el.closest ? (el.closest("[data-pick-val]") as HTMLElement | null) : null;
    if (!item) return null;
    const v = parseInt(item.getAttribute("data-pick-val") || "", 10);
    return Number.isFinite(v) ? v : null;
  }

  function handlePickPointerDown(e: { clientX: number; clientY: number; preventDefault: () => void; currentTarget: HTMLElement; pointerId: number }, m: MatchItem, team: "A" | "B") {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* pointer capture optional */
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const pos = placePicker(cx, cy, targetValue);
    pickDrag.current = { active: true, moved: false, sx: e.clientX, sy: e.clientY, hover: null };
    setPickHover(null);
    setPicker({ matchId: m.id, team, value: team === "A" ? m.scoreA : m.scoreB, cx, cy, ...pos });
  }

  useEffect(() => {
    if (!picker || typeof window === "undefined") return;
    const onMove = (ev: PointerEvent) => {
      const d = pickDrag.current;
      if (!d.active) return;
      if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) >= 6) d.moved = true;
      if (!d.moved) return;
      const v = hoverFromPoint(ev.clientX, ev.clientY);
      d.hover = v;
      setPickHover(v);
    };
    const onUp = (ev: PointerEvent) => {
      const d = pickDrag.current;
      if (!d.active) return;
      d.active = false;
      const v = d.moved ? hoverFromPoint(ev.clientX, ev.clientY) : null;
      if (d.moved && v !== null) {
        commitPick(picker.matchId, picker.team, v);
      } else {
        setPickHover(null);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setPicker(null);
        setPickHover(null);
      }
    };
    const onDown = (ev: PointerEvent) => {
      const t = ev.target as HTMLElement | null;
      if (pickDrag.current.active) return;
      if (t && t.closest && (t.closest("[data-pick-overlay]") || t.closest("[data-pick-trigger]"))) return;
      setPicker(null);
      setPickHover(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey as unknown as EventListener);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey as unknown as EventListener);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [picker, targetValue, scoreMode]);

  function renderScorePicker() {
    if (!picker) return null;
    const values = Array.from({ length: targetValue + 1 }, (_, i) => i);
    return (
      <div
        data-pick-overlay="1"
        role="listbox"
        aria-label={tx("Resultat wählen", "Escolher placar")}
        style={{
          position: "fixed",
          left: picker.left,
          top: picker.top,
          zIndex: 1000,
          padding: 8,
          borderRadius: 14,
          background: "#051338",
          border: "2px solid #F78812",
          boxShadow: "0 14px 36px rgba(0,0,0,0.55)",
          touchAction: "none",
          userSelect: "none",
        }}
      >
        {!picker.vertical && (
          <div style={{ height: 26, fontSize: 11, fontWeight: 800, color: "#C9D8F5", textAlign: "center" }}>{tx("Team ", "Dupla ") + picker.team}</div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(" + picker.cols + ", " + picker.cell + "px)", gridAutoRows: picker.cell + "px" }}>
          {values.map((v) => {
            const hovered = pickHover === v;
            const current = picker.value === v;
            return (
              <button
                key={v}
                type="button"
                data-pick-val={v}
                role="option"
                aria-selected={current}
                onClick={() => commitPick(picker.matchId, picker.team, v)}
                style={{
                  margin: 2,
                  borderRadius: 10,
                  border: hovered ? "2px solid #D8F028" : current ? "2px solid #F78812" : "1px solid rgba(247, 136, 18, 0.35)",
                  background: hovered ? "#F78812" : current ? "rgba(247, 136, 18, 0.25)" : "#0A1F56",
                  color: hovered ? "#051338" : "#FFFFFF",
                  fontSize: 19,
                  fontWeight: 900,
                  fontVariantNumeric: "tabular-nums",
                  cursor: "pointer",
                  touchAction: "none",
                  padding: 0,
                }}
              >
                {v}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  function handleSwapScore(matchId: string) {
    setMatches((prev) => prev.map((m) => (m.id === matchId ? { ...m, scoreA: m.scoreB, scoreB: m.scoreA, completed: true } : m)));
    noteChange();
    showToast(tx("Resultat getauscht.", "Placar invertido."));
  }

  function handleFinishTournament() {
    setMatches((prev) => prev.map((m) => (m.round === currentRound ? { ...m, completed: true } : m)));
    setPhase("finished");
    noteChange();
    showToast(tx("Turnier abgeschlossen. Resultate sind gesperrt, Fotos und Livestream-Links bleiben bearbeitbar.", "Torneio encerrado. Os resultados estão bloqueados, fotos e links de transmissão continuam editáveis."));
  }

  function handleReopenTournament() {
    setPhase("live");
    showToast(tx("Turnier wieder geöffnet (Demo).", "Torneio reaberto (demo)."));
  }

  function handleDemoPhase(next: Phase) {
    setPhase(next);
    if (view !== "tv") setView("live");
  }


  const startRoundTransition = (leaving: MatchItem[]) => {
    let reduce = false;
    try {
      reduce = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {
      reduce = false;
    }
    if (reduce || leaving.length === 0) {
      setRoundAnim(null);
      return;
    }
    if (roundAnimTimer.current) clearTimeout(roundAnimTimer.current);
    setRoundAnim({ id: Date.now(), leaving });
    roundAnimTimer.current = setTimeout(() => setRoundAnim(null), 460);
  };


  const perGroupRounds = selectedGroups.length >= 2;
  const groupRoundOf = (g: GroupName): number => groupRounds[g] ?? 1;
  const matchGroup = (m: MatchItem): GroupName => {
    if (m.group && selectedGroups.includes(m.group)) return m.group;
    const g = playerGroups[m.teamA[0]];
    return g && selectedGroups.includes(g) ? g : selectedGroups[0];
  };
  const currentGroupMatches = (g: GroupName): MatchItem[] => matches.filter((m) => matchGroup(m) === g && m.round === groupRoundOf(g));
  const groupDoneCount = (g: GroupName): number => currentGroupMatches(g).filter((m) => m.completed).length;
  // A waiting group (no current match, e.g. no free court at the start) counts as ready once it has at least 4 players.
  const groupReady = (g: GroupName): boolean => {
    const list = currentGroupMatches(g);
    if (list.length === 0) return players.filter((p) => groupOf(p) === g).length >= 4;
    return list.every((m) => m.completed);
  };

  const startGroupTransition = (g: GroupName, leaving: MatchItem[]) => {
    let reduce = false;
    try {
      reduce = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {
      reduce = false;
    }
    if (reduce || leaving.length === 0) return;
    const prevTimer = groupAnimTimers.current[g];
    if (prevTimer) clearTimeout(prevTimer);
    setGroupAnims((prev) => ({ ...prev, [g]: { id: Date.now(), leaving } }));
    groupAnimTimers.current[g] = setTimeout(() => {
      setGroupAnims((prev) => {
        const next = { ...prev };
        delete next[g];
        return next;
      });
    }, 460);
  };

  const courtsAreShared = (): boolean => courtNames.length - closedCourts.length < selectedGroups.filter((x) => groupSize(x) >= 4).length;

  // Courts for the next round of group g: its own freed courts first (in its priority order), then other truly free courts.
  const courtsForNextGroupRound = (g: GroupName): number[] => {
    const courts = courtNames.length;
    const own = currentGroupMatches(g).map((m) => m.court).filter((c) => !closedCourts.includes(c));
    const occupied = new Set<number>();
    // Fewer open courts than playing groups (e.g. a court closed for rain): groups share courts, a finished round no longer blocks its court.
    const shareMode = courtsAreShared();
    selectedGroups.forEach((og) => {
      if (og !== g) currentGroupMatches(og).forEach((m) => { if (!shareMode || !m.completed) occupied.add(m.court); });
    });
    const chosen = (courtPrios[g] ?? []).filter((c, i, a) => c >= 1 && c <= courts && a.indexOf(c) === i);
    const rest: number[] = [];
    for (let c = 1; c <= courts; c++) if (!chosen.includes(c)) rest.push(c);
    const order = [...chosen, ...rest].filter((c) => !closedCourts.includes(c));
    const freeOwn = order.filter((c) => own.includes(c) && !occupied.has(c));
    const freeOther = order.filter((c) => !own.includes(c) && !occupied.has(c));
    return [...freeOwn, ...freeOther];
  };

  const advanceGroupRound = (g: GroupName, random = false) => {
    if (phase !== "live" || !groupReady(g)) return;
    const members = players.filter((p) => groupOf(p) === g);
    if (courtsAreShared()) {
      // Shared courts: a finished group that has played fewer rounds goes first.
      const lagging = selectedGroups.find((og) => og !== g && groupSize(og) >= 4 && groupRoundOf(og) < groupRoundOf(g) && groupReady(og));
      if (lagging) {
        showToast(groupNameOf(lagging) + tx(" ist zuerst dran, die Plätze werden geteilt.", " joga primeiro, as quadras são compartilhadas."));
        return;
      }
    }
    const courtsList = courtsForNextGroupRound(g);
    const demand = Math.floor(members.length / 4);
    const ownCount = currentGroupMatches(g).length;
    // Keep the group's own freed courts; use an extra free court only if the group has waiting players for it.
    const extraAllowed = Math.max(0, demand - ownCount);
    const use = courtsList.slice(0, Math.max(0, Math.min(ownCount + extraAllowed, demand, courtsList.length)));
    if (use.length === 0) {
      showToast(tx("Aktuell ist kein Platz frei für ", "Nenhuma quadra livre para ") + groupNameOf(g) + ".");
      return;
    }
    const nextRound = groupRoundOf(g) + 1;
    const groupStandings = computeStandings(members, matches, byePts);
    const next = buildGroupRound(g, nextRound, format, members, groupStandings, use, random, { algo: mexAlgo, history: matches, amAlgo, amMaxRounds: parsedAmMaxRounds, amPools });
    const leaving = currentGroupMatches(g);
    startGroupTransition(g, leaving);
    setMatches((prev) => [...prev, ...next]);
    setGroupRounds((prev) => ({ ...prev, [g]: nextRound }));
    if (random) setGroupRandomRounds((prev) => ({ ...prev, [g]: [...(prev[g] ?? []), nextRound] }));
    noteChange();
    showToast(groupNameOf(g) + tx(": Runde ", ": rodada ") + nextRound + (random ? tx(" zufällig gemischt.", " sorteada.") : tx(" gestartet.", " iniciada.")));
  };

  const renderGroupMatchBlocks = (source: MatchItem[]) => (
    <div style={{ display: "grid", gap: 12 }}>
      {selectedGroups.map((g) => {
        const round = phase === "upcoming" ? 1 : groupRoundOf(g);
        const listAll = source.filter((m) => matchGroup(m) === g && m.round === round).sort((a, b) => a.court - b.court);
        const list = listAll.filter(matchHasFilteredPlayer);
        if (listAll.length === 0 && phase !== "live") return null;
        const done = list.filter((m) => m.completed).length;
        const ready = list.length > 0 && done === list.length;
        const open = list.length - done;
        const anim = groupAnims[g];
        const members = players.filter((p) => groupOf(p) === g).length;
        return (
          <div key={g} data-group-block={g} style={{ border: "1.5px solid rgba(247, 136, 18, 0.4)", borderRadius: 12, padding: 8, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 8, minWidth: 0 }}>
              <span style={{ fontWeight: 900, fontSize: 14, color: "#FF9B1A", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {shortGroupName(groupNameOf(g)) + " · " + tx("Runde ", "Rodada ") + round + ((groupRandomRounds[g] ?? []).includes(round) ? " 🎲" : "")}
              </span>
              <span data-group-progress={g} style={{ flexShrink: 0, fontSize: 11, fontWeight: 900, padding: "2px 8px", borderRadius: 999, background: ready ? "rgba(216, 240, 40, 0.18)" : "rgba(255,255,255,0.08)", color: ready ? "#D8F028" : "#C9D8F5" }}>
                {done + "/" + list.length + " " + tx("fertig", "concluídos")}
              </span>
            </div>
            {list.length === 0 ? (
              <div style={{ fontSize: 12, color: "#C9D8F5", padding: "6px 2px" }}>{members < 4 ? tx("Weniger als 4 Spieler: diese Gruppe spielt gerade nicht.", "Menos de 4 jogadores: este grupo não joga agora.") : tx("Kein freier Platz für diese Gruppe.", "Nenhuma quadra livre para este grupo.")}</div>
            ) : viewerFilterOn && list.length === 0 ? (
              renderViewerFilterEmpty("group-" + g)
            ) : (
              <div className="pp-round-stage" data-group-stage={g} style={{ position: "relative", overflow: "hidden" }}>
                {anim && (
                  <div key={"out-" + anim.id} className="pp-round-out" data-group-round-out={g} aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 0, pointerEvents: "none" }}>
                    <div style={{ display: "grid", gap: 8 }}>{anim.leaving.map((m) => renderMatchCard(m))}</div>
                  </div>
                )}
                <div key={anim ? "in-" + anim.id : "static"} className={anim ? "pp-round-in" : undefined} data-group-round-in={anim ? g : undefined}>
                  <div style={{ display: "grid", gap: 8 }}>{list.map((m) => renderMatchCard(m))}</div>
                </div>
              </div>
            )}
            {isOrg && phase === "live" && (list.length > 0 || members >= 4) && (
              <div style={{ display: "flex", gap: 6, marginTop: 8, minWidth: 0 }}>
                {ready && list.length === 0 && courtsForNextGroupRound(g).length === 0 ? (
                  <button type="button" data-group-next-locked={g} disabled aria-disabled="true" style={{ flex: 1, padding: "9px 10px", fontSize: 13, whiteSpace: "nowrap", minWidth: 0, borderRadius: 10, border: "1.5px solid rgba(201, 216, 245, 0.35)", background: "rgba(255,255,255,0.04)", color: "#C9D8F5", fontWeight: 800, cursor: "not-allowed" }}>
                    {tx("Wartet auf freien Platz", "Aguardando quadra livre")}
                  </button>
                ) : ready ? (
                  <button type="button" data-group-next={g} onClick={() => advanceGroupRound(g)} style={{ ...actionBtn, flex: 1, padding: "9px 10px", fontSize: 13, whiteSpace: "nowrap", minWidth: 0 }}>
                    {list.length === 0 ? tx("Runde starten", "Iniciar rodada") + " (" + shortGroupName(groupNameOf(g)) + ") →" : tx("Nächste Runde", "Próxima rodada") + " (" + shortGroupName(groupNameOf(g)) + ") →"}
                  </button>
                ) : (
                  <button type="button" data-group-next-locked={g} disabled aria-disabled="true" style={{ flex: 1, padding: "9px 10px", fontSize: 13, whiteSpace: "nowrap", minWidth: 0, borderRadius: 10, border: "1.5px solid rgba(201, 216, 245, 0.35)", background: "rgba(255,255,255,0.04)", color: "#C9D8F5", fontWeight: 800, cursor: "not-allowed" }}>
                    {open === 1 ? tx("Noch 1 Spiel offen", "Falta 1 jogo") : tx("Noch ", "Faltam ") + open + tx(" Spiele offen", " jogos")}
                  </button>
                )}
                {format === "mexicano" && ready && (
                  <button type="button" data-group-random={g} onClick={() => advanceGroupRound(g, true)} aria-label={tx("Random-Runde", "Rodada aleatória") + " " + groupNameOf(g)} style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028", padding: "6px 10px", flexShrink: 0 }}>
                    🎲
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderGroupHistory = () => {
    const pastAll = matches.filter((m) => m.round < groupRoundOf(matchGroup(m)));
    if (pastAll.length === 0) return null;
    const past = pastAll.filter(matchHasFilteredPlayer);
    const keys: string[] = [];
    past.forEach((m) => {
      const k = matchGroup(m) + "|" + m.round;
      if (!keys.includes(k)) keys.push(k);
    });
    keys.sort((a, b) => Number(b.split("|")[1]) - Number(a.split("|")[1]));
    return (
      <div style={cardStyle}>
        <button type="button" onClick={() => setHistoryOpen((o) => !o)} aria-expanded={historyOpen} style={sectionToggleStyle}>
          <span style={{ color: "#FF9B1A" }}>{tx("BISHERIGE RUNDEN", "RODADAS ANTERIORES")} ({keys.length})</span>
          <span style={{ color: "#D8F028" }}>{historyOpen ? "▲" : "▼"}</span>
        </button>
        {(historyOpen || viewerFilterOn) && (
          <div data-group-history="1" style={{ marginTop: 10 }}>
            {viewerFilterOn && past.length === 0 && renderViewerFilterEmpty("past")}
            {keys.map((k) => {
              const [g, r] = k.split("|");
              const list = past.filter((m) => matchGroup(m) === g && m.round === Number(r)).sort((a, b) => a.court - b.court);
              return (
                <div key={k} style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "#D8F028", marginBottom: 4 }}>{groupNameOf(g) + " · " + tx("Runde ", "Rodada ") + r}</div>
                  {list.map((m) => (
                    <div key={m.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, background: "#0A1F56", borderRadius: 8, padding: "7px 10px", marginBottom: 5, fontSize: 13 }}>
                      <span>{courtLabel(m.court)}: {renderPlayerName(m.teamA[0])} &amp; {renderPlayerName(m.teamA[1])} vs. {renderPlayerName(m.teamB[0])} &amp; {renderPlayerName(m.teamB[1])}</span>
                      <strong style={{ color: "#FF9B1A", whiteSpace: "nowrap" }}>{m.scoreA} : {m.scoreB}</strong>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  function handleGenerateRandomRound() {
    const finalized = matches.map((m) => (m.round === currentRound ? { ...m, completed: true } : m));
    const freshStandings = computeStandings(players, finalized, byePts, selectedGroups.length > 0 ? playerGroups : undefined);
    const nextRound = currentRound + 1;
    const nextMatches = buildRoundMatches(nextRound, "mexicano", players, freshStandings, { ...roundCfg, random: true });
    startRoundTransition(matches.filter((m) => m.round === currentRound));
    setMatches([...finalized, ...nextMatches]);
    setRandomRounds((prev) => (prev.includes(nextRound) ? prev : [...prev, nextRound]));
    noteChange();
    showToast(
      tx("Runde ", "Rodada ") + nextRound + tx(" zufällig gemischt", " sorteada aleatoriamente") + (selectedGroups.length > 0 ? tx(" (innerhalb jeder Gruppe)", " (dentro de cada grupo)") : "") + tx(". Die nächste Runde kann wieder nach Rangliste generiert werden.", ". A próxima rodada pode ser gerada novamente pela classificação.")
    );
  }

  function handleGenerateNextRound() {
    const finalized = matches.map((m) => (m.round === currentRound ? { ...m, completed: true } : m));
    const freshStandings = computeStandings(players, finalized, byePts, selectedGroups.length > 0 ? playerGroups : undefined);
    const nextRound = currentRound + 1;
    const nextMatches = buildRoundMatches(nextRound, format, players, freshStandings, roundCfg);
    startRoundTransition(matches.filter((m) => m.round === currentRound));
    setMatches([...finalized, ...nextMatches]);
    noteChange();
    showToast(
      format === "mexicano"
        ? tx("Runde ", "Rodada ") + nextRound + tx(" nach Live-Rangliste (1+4 vs. 2+3) erzeugt.", " gerada pela classificação ao vivo (1+4 vs. 2+3).")
        : tx("Runde ", "Rodada ") + nextRound + (amAlgo === "team" ? tx(" nach Team-Spielplan erzeugt.", " gerada pela tabela de duplas.") : tx(" mit neuer Partner-Rotation erzeugt.", " gerada com nova rotação de parceiros."))
    );
  }

  function handleTargetChange(e: ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    setTargetInput(raw);
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n) && n >= 1) setTargetValue(Math.min(99, n));
  }

  function handleTargetBlur() {
    setTargetInput(String(targetValue));
  }

  function handleScoreModeChange(mode: ScoreMode) {
    setScoreMode(mode);
    if (mode === "total") {
      setMatches((prev) =>
        prev.map((m) => (m.scoreA + m.scoreB > targetValue ? { ...m, scoreA: Math.floor(targetValue / 2), scoreB: targetValue - Math.floor(targetValue / 2) } : { ...m, scoreB: m.completed ? targetValue - m.scoreA : m.scoreB }))
      );
    }
  }

  function reassignPlayers(activeIds: GroupName[], removedId: GroupName | null) {
    if (activeIds.length === 0) return;
    setPlayerGroups((prev) => {
      const out: Record<string, GroupName> = { ...prev };
      players.forEach((pl, i) => {
        if (!out[pl] || !activeIds.includes(out[pl]) || (removedId !== null && out[pl] === removedId)) out[pl] = activeIds[0];
      });
      return out;
    });
  }

  function handleToggleGroup(g: GroupName) {
    const wasActive = selectedGroups.includes(g);
    const nextDefs = groupDefs.map((d) => (d.id === g ? { ...d, active: !d.active } : d));
    const next = nextDefs.filter((d) => d.active).map((d) => d.id);
    setGroupDefs(nextDefs);
    setGroupFilter("Alle");
    if (wasActive) reassignPlayers(next, g);
    else reassignPlayers(next, null);
    if (next.length > 0 && !next.includes(lateGroup)) setLateGroup(next[0]);
    noteChange();
  }

  function handleRenameGroup(id: GroupName, name: string) {
    setGroupDefs((prev) => prev.map((d) => (d.id === id ? { ...d, name } : d)));
  }

  function handleAddGroup() {
    const name = newGroupName.trim();
    if (!name) return;
    if (groupDefs.some((d) => d.name.trim().toLowerCase() === name.toLowerCase())) {
      showToast(tx("Diese Gruppe gibt es schon.", "Esse grupo já existe."));
      return;
    }
    const id = "g-" + Date.now();
    const nextDefs = [...groupDefs, { id, name, active: true }];
    setGroupDefs(nextDefs);
    setNewGroupName("");
    reassignPlayers(nextDefs.filter((d) => d.active).map((d) => d.id), null);
    setGroupFilter("Alle");
    noteChange();
    showToast(tx("Gruppe «", "Grupo «") + name + tx("» hinzugefügt.", "» adicionado."));
  }

  function handleRemoveGroup(id: GroupName) {
    const target = groupDefs.find((d) => d.id === id);
    const nextDefs = groupDefs.filter((d) => d.id !== id);
    const next = nextDefs.filter((d) => d.active).map((d) => d.id);
    setGroupDefs(nextDefs);
    if (target && target.active) reassignPlayers(next, id);
    if (groupFilter === id) setGroupFilter("Alle");
    if (next.length > 0 && !next.includes(lateGroup)) setLateGroup(next[0]);
    noteChange();
    showToast(tx("Gruppe «", "Grupo «") + (target ? target.name : "") + tx("» entfernt.", "» removido.") + (target && target.active && players.some((p) => playerGroups[p] === id) ? (next.length > 0 ? tx(" Ihre Spieler sind jetzt in «", " Seus jogadores agora estão em «") + groupNameOf(next[0], nextDefs) + "»." : tx(" Es ist keine Gruppe mehr aktiv.", " Nenhum grupo está mais ativo.")) : ""));
  }

  const groupOf = (p: string): GroupName => (selectedGroups.includes(playerGroups[p]) ? playerGroups[p] : selectedGroups[0]);

  function smallestGroup(extra: Record<string, GroupName> = {}): GroupName {
    const counts: Record<string, number> = {};
    selectedGroups.forEach((g) => (counts[g] = 0));
    players.forEach((p) => {
      const g = groupOf(p);
      if (g in counts) counts[g] += 1;
    });
    Object.values(extra).forEach((g) => {
      if (g in counts) counts[g] += 1;
    });
    let best = selectedGroups[0];
    selectedGroups.forEach((g) => {
      if (counts[g] < counts[best]) best = g;
    });
    return best;
  }

  // Move player into group g at position index within that group (index counted without the player; undefined = end).
  function placePlayer(player: string, g: GroupName, index?: number) {
    setPlayerGroups((prev) => ({ ...prev, [player]: g }));
    setPlayers((prev) => {
      const rest = prev.filter((p) => p !== player);
      const members = rest.filter((p) => (playerGroups[p] ?? "") === g || groupOf(p) === g);
      let at: number;
      if (index === undefined || index >= members.length) {
        at = members.length > 0 ? rest.indexOf(members[members.length - 1]) + 1 : rest.length;
      } else {
        at = rest.indexOf(members[Math.max(0, index)]);
      }
      const next = [...rest];
      next.splice(at, 0, player);
      return next;
    });
  }

  function movePlayerWithinGroup(player: string, dir: -1 | 1) {
    const g = groupOf(player);
    const members = players.filter((p) => groupOf(p) === g);
    const i = members.indexOf(player);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= members.length) return;
    const other = members[j];
    setPlayers((prev) => {
      const next = [...prev];
      const a = next.indexOf(player);
      const b = next.indexOf(other);
      next[a] = other;
      next[b] = player;
      return next;
    });
    setNewOnes((prev) => prev.filter((n) => n !== player));
    noteChange();
  }

  function movePlayerToGroup(player: string, g: GroupName) {
    const from = groupOf(player);
    if (from !== g) placePlayer(player, g);
    setPlayerGroups((prev) => ({ ...prev, [player]: g }));
    setNewOnes((prev) => prev.filter((n) => n !== player));
    setMoveFor(null);
    noteChange();
    if (from !== g) showToast(player + tx(" nach ", " para ") + groupNameOf(g) + tx(" verschoben.", " movido."));
  }

  function groupUnderPoint(x: number, y: number): GroupName | null {
    if (typeof document === "undefined") return null;
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const zone = el && el.closest ? (el.closest("[data-group-drop]") as HTMLElement | null) : null;
    return zone ? zone.getAttribute("data-group-drop") : null;
  }

  // Where would the dragged player land? index = position within the target group, counted without the dragged player.
  function dropSpotAt(x: number, y: number, dragged: string): DropSpot | null {
    if (typeof document === "undefined") return null;
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const zone = el && el.closest ? (el.closest("[data-group-drop]") as HTMLElement | null) : null;
    if (!zone) return null;
    const g = zone.getAttribute("data-group-drop") ?? "";
    const cards = ([...zone.querySelectorAll("[data-card-player]")] as HTMLElement[]).filter((c) => c.getAttribute("data-card-player") !== dragged);
    const grid = zone.querySelector(".pp-group-grid") as HTMLElement | null;
    const twoCol = !!grid && getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length >= 2;
    if (cards.length === 0) return { group: g, index: 0, twoCol };
    const cardEl = el && el.closest ? (el.closest("[data-card-player]") as HTMLElement | null) : null;
    if (cardEl && zone.contains(cardEl)) {
      const name = cardEl.getAttribute("data-card-player");
      if (name === dragged) {
        const members = players.filter((p) => groupOf(p) === g);
        return { group: g, index: members.indexOf(dragged), twoCol };
      }
      const i = cards.indexOf(cardEl);
      const r = cardEl.getBoundingClientRect();
      const before = twoCol ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
      return { group: g, index: before ? i : i + 1, twoCol };
    }
    // Group header, gaps or free area of the group: append at the end.
    return { group: g, index: cards.length, twoCol };
  }

  function beginCardPointer(e: { clientX: number; clientY: number; pointerType: string; button: number; target: EventTarget | null }, player: string, fromHandle: boolean) {
    const t = e.target as HTMLElement | null;
    if (!fromHandle && t && t.closest && t.closest("[data-remove-player]")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!fromHandle && e.pointerType !== "mouse") {
      const d: CardDragState = { player, sx: e.clientX, sy: e.clientY, active: false, mouse: false, fromHandle: false, moved: false, timer: null };
      d.timer = setTimeout(() => {
        if (cardDrag.current !== d || d.moved) return;
        d.active = true;
        d.timer = null;
        setPressHold(player);
        setDragPlayer(player);
        setDragPos({ x: d.sx, y: d.sy });
        setMoveFor(null);
      }, 220);
      cardDrag.current = d;
      return;
    }
    cardDrag.current = { player, sx: e.clientX, sy: e.clientY, active: fromHandle, mouse: e.pointerType === "mouse", fromHandle, moved: false };
    if (fromHandle) {
      setDragPlayer(player);
      setDragPos({ x: e.clientX, y: e.clientY });
      setMoveFor(null);
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onMove = (ev: PointerEvent) => {
      const d = cardDrag.current;
      if (!d) return;
      const dist = Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy);
      if (!d.mouse && !d.fromHandle && !d.active) {
        if (dist > 8) {
          d.moved = true;
          if (d.timer) {
            clearTimeout(d.timer);
            d.timer = null;
          }
        }
        return;
      }
      if (d.active && d.timer === undefined) {
        // long-press drag on touch: keep the page from scrolling
      }
      if (!d.active && dist > 6) {
        d.active = true;
        setDragPlayer(d.player);
        setMoveFor(null);
      }
      if (!d.active) return;
      if (ev.cancelable) ev.preventDefault();
      d.moved = true;
      setDragPos({ x: ev.clientX, y: ev.clientY });
      setDropGroup(groupUnderPoint(ev.clientX, ev.clientY));
      setDropSpot(dropSpotAt(ev.clientX, ev.clientY, d.player));
      const vh = window.innerHeight;
      if (ev.clientY < 56) window.scrollBy(0, -14);
      else if (ev.clientY > vh - 56) window.scrollBy(0, 14);
    };
    const onUp = (ev: PointerEvent) => {
      const d = cardDrag.current;
      if (!d) return;
      cardDrag.current = null;
      if (d.timer) clearTimeout(d.timer);
      setPressHold(null);
      if (d.active && d.timer === null && !d.mouse && !d.fromHandle && !d.moved) {
        setDragPlayer(null);
        setDropGroup(null);
        setDropSpot(null);
        return;
      }
      if (d.active && (d.moved || !d.fromHandle)) {
        const spot = dropSpotAt(ev.clientX, ev.clientY, d.player);
        if (spot) {
          const from = groupOf(d.player);
          const members = players.filter((p) => groupOf(p) === from);
          const sameSpot = from === spot.group && members.indexOf(d.player) === spot.index;
          if (!sameSpot) {
            placePlayer(d.player, spot.group, spot.index);
            setNewOnes((prev) => prev.filter((n) => n !== d.player));
            noteChange();
            showToast(
              from !== spot.group
                ? d.player + tx(" nach ", " para ") + groupNameOf(spot.group) + tx(" verschoben (Position ", " movido (posição ") + (spot.index + 1) + ")."
                : d.player + tx(" auf Position ", " para a posição ") + (spot.index + 1) + tx(" verschoben.", " movido.")
            );
          }
        }
        setDragPlayer(null);
        setDropGroup(null);
        setDropSpot(null);
        return;
      }
      if (!d.moved) {
        // Open on the following click so the tap's own click cannot hit the menu.
        pendingTap.current = d.player;
      }
    };
    const onClick = () => {
      const p = pendingTap.current;
      if (!p) return;
      pendingTap.current = null;
      moveOpenedAt.current = Date.now();
      setMoveFor((cur) => (cur === p ? null : p));
    };
    const onCancel = () => {
      pendingTap.current = null;
      if (cardDrag.current && cardDrag.current.timer) clearTimeout(cardDrag.current.timer);
      setPressHold(null);
      cardDrag.current = null;
      setDragPlayer(null);
      setDropGroup(null);
      setDropSpot(null);
    };
    const onTouchMove = (ev: TouchEvent) => {
      const d = cardDrag.current;
      if (d && d.active && ev.cancelable) ev.preventDefault();
    };
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("click", onClick);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  });

  const renderMergeDialog = () => {
    const sel = selectedGroups.filter((g) => mergeSel.includes(g));
    const small = selectedGroups.filter((g) => groupSize(g) < 4);
    const big = selectedGroups.filter((g) => groupSize(g) >= 4);
    const allSel = sel.length === selectedGroups.length && selectedGroups.length >= 2;
    const total = sel.reduce((n, g) => n + groupSize(g), 0);
    const remainingAfter = selectedGroups.length - sel.length + 1;
    const showName = sel.length >= 2 && !allSel && remainingAfter >= 2;
    const suggested = sel.map((g) => groupNameOf(g)).join(" / ");
    const nameValue = mergeNameEdited ? mergeName : suggested;
    const canMerge = sel.length >= 2 && total >= 4;
    const stillSmall = sel.length >= 2 && selectedGroups.some((g) => !sel.includes(g) && groupSize(g) < 4);
    const allChecked = selectedGroups.length > 0 && selectedGroups.every((g) => mergeSel.includes(g));
    const spieler = (n: number) => n + " " + (n === 1 ? tx("Spieler", "jogador") : tx("Spieler", "jogadores"));
    const smallText = small.map((g) => groupNameOf(g) + " (" + groupSize(g) + ")").join(", ");
    const withoutLabel =
      small.length === 1
        ? tx("Ohne Gruppe ", "Começar sem o grupo ") + groupNameOf(small[0]) + tx(" starten", "")
        : tx("Ohne ", "Começar sem ") + small.length + tx(" kleine Gruppen starten", " grupos pequenos");
    const btnBase: CSSProperties = { width: "100%", minHeight: 46, borderRadius: 11, fontSize: 14, fontWeight: 900, padding: "10px 12px", boxSizing: "border-box" };
    return (
      <div ref={mergeBoxRef} data-merge-dialog="1" role="dialog" aria-label={tx("Zu wenige Spieler in Gruppe", "Poucos jogadores no grupo")} style={{ position: "relative", marginBottom: 10, padding: 12, borderRadius: 14, border: "2px solid #FF9B1A", background: "#0A1F56", color: "#FFFFFF", boxShadow: "0 0 0 3px rgba(247, 136, 18, 0.18)", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ fontSize: 16, fontWeight: 900, color: "#FF9B1A", minWidth: 0 }}>{tx("Zu wenige Spieler in Gruppe", "Poucos jogadores no grupo")}</div>
          <button type="button" data-merge-close="1" onClick={() => setMergeOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "none", color: "#FFFFFF", cursor: "pointer", fontWeight: 900, fontSize: 18, lineHeight: 1 }}>×</button>
        </div>
        <div data-merge-small="1" style={{ fontSize: 13, color: "#C9D8F5", marginTop: 4, marginBottom: 10 }}>
          {tx("Unter 4 Spielern: ", "Com menos de 4 jogadores: ") + smallText}
        </div>
        <button type="button" data-merge-all="1" aria-pressed={allChecked} onClick={toggleMergeAll} style={{ ...btnBase, marginBottom: 8, cursor: "pointer", background: allChecked ? "rgba(216, 240, 40, 0.16)" : "transparent", border: "1.5px solid #D8F028", color: "#D8F028" }}>
          {(allChecked ? "✓ " : "") + tx("Alle Gruppen wählen", "Selecionar todos os grupos")}
        </button>
        <div style={{ display: "grid", gap: 6 }}>
          {selectedGroups.map((g) => {
            const n = groupSize(g);
            const checked = mergeSel.includes(g);
            const isSmall = n < 4;
            return (
              <label key={g} data-merge-row={g} data-small={isSmall ? "1" : undefined} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "2px 10px", borderRadius: 10, cursor: "pointer", background: checked ? "rgba(247, 136, 18, 0.16)" : "rgba(255,255,255,0.04)", border: checked ? "2px solid #F78812" : "1.5px solid rgba(201, 216, 245, 0.3)", minWidth: 0 }}>
                <span style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <input type="checkbox" data-merge-check={g} checked={checked} onChange={() => toggleMergeSel(g)} aria-label={groupNameOf(g)} style={{ width: 22, height: 22, accentColor: "#F78812", cursor: "pointer" }} />
                </span>
                <span style={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 14, color: isSmall ? "#FF9B1A" : "#FFFFFF", overflowWrap: "anywhere" }}>{groupNameOf(g) + " · " + spieler(n)}</span>
              </label>
            );
          })}
        </div>
        {showName && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#C9D8F5", marginBottom: 4 }}>{tx("Name der zusammengelegten Gruppe", "Nome do grupo unido")}</div>
            <input
              type="text"
              data-merge-name="1"
              aria-label={tx("Name der zusammengelegten Gruppe", "Nome do grupo unido")}
              value={nameValue}
              onChange={(e) => {
                setMergeName(e.target.value);
                setMergeNameEdited(true);
              }}
              style={{ width: "100%", boxSizing: "border-box", minHeight: 44, borderRadius: 10, border: "1.5px solid #F78812", background: "#051338", color: "#FFFFFF", fontSize: 15, fontWeight: 800, padding: "8px 10px" }}
            />
          </div>
        )}
        {allSel && (
          <div data-merge-all-hint="1" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 10, background: "rgba(216, 240, 40, 0.10)", border: "1px solid rgba(216, 240, 40, 0.5)", color: "#D8F028", fontSize: 13, fontWeight: 700 }}>
            {tx("Alle spielen zusammen ohne Gruppenaufteilung (eine gemeinsame Turnierrunde und Tabelle).", "Todos jogam juntos sem divisão em grupos (uma rodada e uma classificação comuns).")}
          </div>
        )}
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          <button type="button" data-merge-confirm="1" disabled={!canMerge} aria-disabled={!canMerge} onClick={confirmMerge} style={{ ...btnBase, cursor: canMerge ? "pointer" : "not-allowed", background: canMerge ? "#F78812" : "rgba(255,255,255,0.06)", border: canMerge ? "1.5px solid #F78812" : "1.5px solid rgba(201, 216, 245, 0.3)", color: canMerge ? "#051338" : "#8A97B5" }}>
            {stillSmall ? tx("Ausgewählte zusammenlegen", "Unir selecionados") : tx("Zusammenlegen & starten", "Unir e começar")}
          </button>
          {!canMerge && (
            <div data-merge-hint="1" style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A", textAlign: "center" }}>
              {sel.length < 2
                ? tx("Mindestens 2 Gruppen wählen.", "Selecione pelo menos 2 grupos.")
                : total === 3
                  ? tx("Noch 1 Spieler bis 4", "Falta 1 jogador para 4")
                  : tx("Noch ", "Faltam ") + (4 - total) + tx(" Spieler bis 4", " jogadores para 4")}
            </div>
          )}
          {big.length > 0 && small.length > 0 && (
            <button type="button" data-merge-without="1" onClick={startWithoutSmallGroups} style={{ ...btnBase, cursor: "pointer", background: "transparent", border: "1.5px solid #FF9B1A", color: "#FFD08A" }}>
              {withoutLabel}
            </button>
          )}
          <button type="button" data-merge-cancel="1" onClick={() => setMergeOpen(false)} style={{ ...btnBase, minHeight: 44, cursor: "pointer", background: "transparent", border: "1.5px solid rgba(201, 216, 245, 0.6)", color: "#C9D8F5" }}>
            {tx("Abbrechen", "Cancelar")}
          </button>
        </div>
      </div>
    );
  };

  const renderGroupedPlayers = () => {
    const counts: Record<string, number> = {};
    selectedGroups.forEach((g) => (counts[g] = players.filter((p) => groupOf(p) === g).length));
    const maxCount = Math.max(0, ...selectedGroups.map((g) => counts[g]));
    return (
      <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
        {selectedGroups.map((g) => {
          const members = players.filter((p) => groupOf(p) === g);
          const sparse = maxCount - members.length >= 2;
          const over = dropGroup === g && dragPlayer !== null;
          return (
            <div
              key={g}
              data-group-drop={g}
              data-group-section="1"
              style={{
                border: over ? "2px dashed #D8F028" : "1.5px solid rgba(247, 136, 18, 0.4)",
                background: over ? "rgba(216, 240, 40, 0.10)" : "rgba(7, 25, 71, 0.6)",
                borderRadius: 12,
                padding: 8,
                minWidth: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8, minWidth: 0 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, fontWeight: 900, fontSize: 14, color: "#FF9B1A" }}>
                  {sparse && <span title={tx("Gruppe ist deutlich kleiner", "Grupo bem menor")} style={{ width: 8, height: 8, borderRadius: 999, background: "#F78812", display: "inline-block", flexShrink: 0 }} />}
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{groupNameOf(g)}</span>
                </span>
                <span data-group-count={g} style={{ flexShrink: 0, background: "#F78812", color: "#051338", fontWeight: 900, fontSize: 12, padding: "2px 9px", borderRadius: 999 }}>
                  {members.length} {members.length === 1 ? tx("Spieler", "jogador") : tx("Spieler", "jogadores")}
                </span>
              </div>
              {members.length === 0 ? (
                <div style={{ position: "relative", border: "1.5px dashed rgba(201, 216, 245, 0.45)", borderRadius: 10, padding: "12px 8px", textAlign: "center", fontSize: 12, color: "#C9D8F5" }}>
                  {dropSpot && dragPlayer && dropSpot.group === g && <span data-insert-line="empty" aria-hidden="true" style={{ position: "absolute", left: 6, right: 6, top: 4, height: 4, borderRadius: 2, background: "#FF9B1A" }} />}
                  {tx("Spieler hierher ziehen", "Arraste jogadores para cá")}
                </div>
              ) : (
                <div className="pp-group-grid">
                  {members.map((p, pos) => {
                    const isNew = newOnes.includes(p);
                    const others = members.filter((q) => q !== dragPlayer);
                    const spotHere = dropSpot !== null && dragPlayer !== null && dropSpot.group === g;
                    const lineBefore = spotHere && dropSpot!.index < others.length && others[dropSpot!.index] === p;
                    const lineAfter = spotHere && p !== dragPlayer && dropSpot!.index === others.length && others[others.length - 1] === p;
                    const twoCol = spotHere && dropSpot!.twoCol;
                    const lineStyle = (side: "before" | "after"): CSSProperties =>
                      twoCol
                        ? { position: "absolute", top: 0, bottom: 0, width: 4, borderRadius: 2, background: "#FF9B1A", boxShadow: "0 0 8px rgba(247, 136, 18, 0.9)", zIndex: 5, pointerEvents: "none", [side === "before" ? "left" : "right"]: -5 }
                        : { position: "absolute", left: 0, right: 0, height: 4, borderRadius: 2, background: "#FF9B1A", boxShadow: "0 0 8px rgba(247, 136, 18, 0.9)", zIndex: 5, pointerEvents: "none", [side === "before" ? "top" : "bottom"]: -5 };
                    return (
                      <div key={p} data-card-player={p} style={{ position: "relative", minWidth: 0, gridColumn: moveFor === p ? "1 / -1" : undefined }}>
                        {lineBefore && <span data-insert-line="before" aria-hidden="true" style={lineStyle("before")} />}
                        {lineAfter && !lineBefore && <span data-insert-line="after" aria-hidden="true" style={lineStyle("after")} />}
                        <div
                          data-player-card="1"
                          data-new={isNew ? "1" : undefined}
                          data-menu-open={moveFor === p ? "1" : undefined}
                          onPointerDown={(e) => beginCardPointer(e, p, false)}
                          style={{
                            display: "flex",
                            alignItems: "stretch",
                            gap: 0,
                            boxSizing: "border-box",
                            minWidth: 0,
                            minHeight: 44,
                            overflow: "hidden",
                            background: isNew ? "rgba(56, 189, 248, 0.18)" : "#0A1F56",
                            border: moveFor === p ? "2px solid #F78812" : isNew ? "2px solid #38BDF8" : "1px solid rgba(247, 136, 18, 0.45)",
                            borderRadius: 10,
                            padding: 0,
                            fontSize: 14,
                            fontWeight: 700,
                            opacity: dragPlayer === p ? 0.45 : 1,
                            transform: pressHold === p ? "scale(1.03)" : undefined,
                            boxShadow: pressHold === p ? "0 0 0 2px #F78812, 0 0 14px rgba(247, 136, 18, 0.7)" : undefined,
                            cursor: "grab",
                            userSelect: "none",
                            WebkitUserSelect: "none",
                            touchAction: pressHold === p ? "none" : undefined,
                          }}
                        >
                          <span
                            data-drag-handle="1"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              beginCardPointer(e, p, true);
                            }}
                            aria-label={p + tx(" verschieben", " mover")}
                            title={tx("Zum Verschieben ziehen", "Arraste para mover")}
                            style={{
                              flexShrink: 0,
                              width: 44,
                              alignSelf: "stretch",
                              minHeight: 44,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              touchAction: "none",
                              color: "#FFD08A",
                              fontSize: 18,
                              letterSpacing: "-1px",
                              background: "rgba(247, 136, 18, 0.16)",
                              borderRight: "1px solid rgba(247, 136, 18, 0.45)",
                              cursor: "grab",
                            }}
                          >
                            <svg data-grip-icon="1" width="18" height="24" viewBox="0 0 24 24" aria-hidden="true" style={{ display: "block" }}>
                              <circle cx="12" cy="6" r="1.8" fill="currentColor" />
                              <circle cx="12" cy="12" r="1.8" fill="currentColor" />
                              <circle cx="12" cy="18" r="1.8" fill="currentColor" />
                            </svg>
                          </span>
                          <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, padding: "4px 6px 4px 9px" }}>
                            <span data-group-pos={pos + 1} style={{ flexShrink: 0, minWidth: 18, fontSize: 12, fontWeight: 900, color: "#FFD08A", fontVariantNumeric: "tabular-nums" }}>{pos + 1 + "."}</span>
                            <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p}</span>
                            {isNew && (
                              <span data-neu-badge="1" style={{ flexShrink: 0, background: "#38BDF8", color: "#051338", fontSize: 9, fontWeight: 900, padding: "1px 5px", borderRadius: 999, letterSpacing: "0.3px" }}>{tx("NEU", "NOVO")}</span>
                            )}
                          </span>
                          <button
                            type="button"
                            data-remove-player="1"
                            onClick={() => handleRemovePlayer(p)}
                            style={{ flexShrink: 0, width: 36, minHeight: 36, alignSelf: "center", marginRight: 4, borderRadius: 8, background: "rgba(255,255,255,0.06)", border: "none", color: "#C9D8F5", cursor: "pointer", fontWeight: 800, fontSize: 17, lineHeight: 1 }}
                            aria-label={p + tx(" entfernen", " remover")}
                          >
                            ×
                          </button>
                        </div>
                        {moveFor === p && renderInlineMoveMenu(p, g)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {newOnes.some((n) => players.includes(n)) && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12, color: "#38BDF8", fontWeight: 700 }}>
            <span>{"● " + tx("Blau markiert = neu hinzugefügt. Zum Verschieben ziehen oder antippen und Zielgruppe wählen.", "Marcado em azul = recém-adicionado. Arraste ou toque para mover.")}</span>
            <button type="button" onClick={() => setNewOnes([])} style={{ ...pillBtn(false), padding: "3px 10px", fontSize: 12, border: "1.5px solid #38BDF8", color: "#38BDF8" }}>OK</button>
          </div>
        )}
      </div>
    );
  };

  const renderInlineMoveMenu = (p: string, cur: GroupName) => (
    <div
      data-move-menu="1"
      data-move-menu-for={p}
      role="group"
      aria-label={p + tx(" verschieben", " mover")}
      style={{ position: "relative", marginTop: 8, marginBottom: 2, padding: "10px 10px 10px", borderRadius: 12, background: "#051338", border: "2px solid #F78812", boxShadow: "0 0 0 3px rgba(247, 136, 18, 0.18)", color: "#FFFFFF", minWidth: 0 }}
    >
      <span aria-hidden="true" style={{ position: "absolute", top: -7, left: 22, width: 12, height: 12, background: "#051338", borderLeft: "2px solid #F78812", borderTop: "2px solid #F78812", transform: "rotate(45deg)" }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 900, color: "#D8F028", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{"«" + p + "»" + tx(" verschieben", " mover")}</div>
        <button type="button" data-move-menu-close="1" onClick={() => setMoveFor(null)} aria-label={tx("Schliessen", "Fechar")} style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 10, background: "rgba(255,255,255,0.08)", border: "none", color: "#FFFFFF", cursor: "pointer", fontWeight: 900, fontSize: 18, lineHeight: 1 }}>
          ×
        </button>
      </div>
      {(() => {
        const members = players.filter((q) => groupOf(q) === cur);
        const idx = members.indexOf(p);
        if (members.length < 2) return null;
        const posBtn = (dir: -1 | 1) => {
          const dis = dir === -1 ? idx <= 0 : idx >= members.length - 1;
          return (
            <button
              type="button"
              data-pos-move={dir === -1 ? "up" : "down"}
              disabled={dis}
              aria-disabled={dis}
              onClick={() => movePlayerWithinGroup(p, dir)}
              style={{ flex: 1, minWidth: 0, minHeight: 46, borderRadius: 11, fontSize: 14, fontWeight: 900, cursor: dis ? "not-allowed" : "pointer", whiteSpace: "nowrap", background: dis ? "rgba(255,255,255,0.04)" : "#0A1F56", border: dis ? "1.5px solid rgba(201, 216, 245, 0.25)" : "1.5px solid #F78812", color: dis ? "#6B7A99" : "#FFFFFF" }}
            >
              {dir === -1 ? tx("↑ Nach oben", "↑ Para cima") : tx("↓ Nach unten", "↓ Para baixo")}
            </button>
          );
        };
        return (
          <div data-pos-row="1" style={{ marginBottom: 10 }}>
            <div data-pos-label="1" style={{ fontSize: 12, fontWeight: 800, color: "#C9D8F5", marginBottom: 6 }}>
              {tx("Position in Gruppe", "Posição no grupo") + " (" + (idx + 1) + "/" + members.length + ")"}
            </div>
            <div style={{ display: "flex", gap: 7 }}>
              {posBtn(-1)}
              {posBtn(1)}
            </div>
          </div>
        );
      })()}
      <div style={{ display: "grid", gap: 7 }}>
        {selectedGroups.map((og) => {
          const n = players.filter((q) => groupOf(q) === og).length;
          const isCur = og === cur;
          return (
            <button
              key={og}
              type="button"
              data-move-target={og}
              data-current={isCur ? "1" : undefined}
              aria-pressed={isCur}
              onClick={() => {
                if (isCur) setMoveFor(null);
                else movePlayerToGroup(p, og);
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, width: "100%", minHeight: 46, boxSizing: "border-box", padding: "9px 12px", borderRadius: 11, cursor: "pointer", fontSize: 15, fontWeight: 800, textAlign: "left", background: isCur ? "rgba(216, 240, 40, 0.16)" : "#0A1F56", border: isCur ? "2px solid #D8F028" : "1.5px solid rgba(247, 136, 18, 0.6)", color: "#FFFFFF" }}
            >
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{groupNameOf(og) + " · " + n + " " + (n === 1 ? tx("Spieler", "jogador") : tx("Spieler", "jogadores"))}</span>
              {isCur && <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 900, color: "#D8F028" }}>{tx("✓ aktuell", "✓ atual")}</span>}
            </button>
          );
        })}
      </div>
      <button type="button" data-move-menu-cancel="1" onClick={() => setMoveFor(null)} style={{ marginTop: 8, width: "100%", minHeight: 42, borderRadius: 11, background: "transparent", border: "1.5px solid rgba(201, 216, 245, 0.6)", color: "#C9D8F5", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
        {tx("Abbrechen", "Cancelar")}
      </button>
    </div>
  );

  const ghostLeft = () => {
    const el = appRootRef.current;
    return dragPos.x - (el ? el.getBoundingClientRect().left : 0);
  };
  const ghostTop = () => {
    const el = appRootRef.current;
    return dragPos.y - (el ? el.getBoundingClientRect().top : 0);
  };

  const renderDragGhost = () =>
    dragPlayer ? (
      <div data-drag-ghost="1" style={{ position: "absolute", left: ghostLeft() + 12, top: ghostTop() + 12, zIndex: 1200, pointerEvents: "none", background: "#0A1F56", border: "2px solid #D8F028", borderRadius: 10, padding: "6px 10px", fontWeight: 800, fontSize: 13, color: "#FFFFFF", boxShadow: "0 10px 24px rgba(0,0,0,0.5)", maxWidth: 200, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {dragPlayer}
      </div>
    ) : null;

  function handleAssignGroup(player: string, g: GroupName) {
    setPlayerGroups((prev) => ({ ...prev, [player]: g }));
    noteChange();
  }

  function handleCourtCount(delta: number) {
    const n = Math.max(1, Math.min(8, courtNames.length + delta));
    setCourtNames((prev) => {
      if (n > prev.length) return [...prev, ...Array.from({ length: n - prev.length }, (_, i) => "Quadra " + (prev.length + i + 1))];
      return prev.slice(0, n);
    });
    setCourtStreams((prev) => {
      const next = prev.slice(0, n);
      while (next.length < n) next.push("");
      return next;
    });
    setCourtPrios((prev) => cleanPrios(prev, n));
    setClosedCourts((prev) => (prev.filter((c) => c <= n).length >= n ? [] : prev.filter((c) => c <= n)));
    noteChange();
  }

  function handleCourtName(index: number, value: string) {
    setCourtNames((prev) => prev.map((n, i) => (i === index ? value : n)));
  }

  function handleCourtStream(index: number, value: string) {
    setCourtStreams((prev) => {
      const next = [...prev];
      while (next.length < courtNames.length) next.push("");
      next[index] = value;
      return next;
    });
  }

  function handleAddLatePlayer() {
    const trimmed = latePlayer.trim();
    if (!trimmed) return;
    if (super8On) {
      showToast(tx("Nachzügler sind bei Super 8 gesperrt: ", "Inscrições tardias bloqueadas no Super 8: ") + super8Msg);
      return;
    }
    if (players.includes(trimmed)) {
      showToast(tx("Spieler ist bereits im Turnier.", "O jogador já está no torneio."));
      return;
    }
    if (maxReached) {
      showToast(maxReachedMsg);
      return;
    }
    setPlayers((prev) => [...prev, trimmed]);
    if (groupsActive) {
      const g = smallestGroup();
      setPlayerGroups((prev) => ({ ...prev, [trimmed]: g }));
      setNewOnes((prev) => [...prev, trimmed]);
    }
    setLatePlayer("");
    noteChange();
    showToast(
      trimmed +
        tx(" nachträglich hinzugefügt (0 ", " adicionado depois (0 ") +
        unitLabel +
        tx("). Wird ab der nächsten Runde eingeplant.", "). Entra a partir da próxima rodada.")
    );
  }

  function handleLateKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddLatePlayer();
    }
  }

  function openScan(target: "setup" | "late") {
    setScanTarget(target);
    setScanPhase("choose");
    setScanRows([]);
    setScanFile("");
    setScanPreview("");
    setScanUploaded(false);
  }

  function startScan(fileName: string) {
    setScanFile(fileName);
    setScanPhase("reading");
    setTimeout(() => {
      setScanRows(
        DEMO_OCR_LINES.map((line, i) => ({
          id: "ocr-" + i,
          name: line,
          checked: classifyScanLine(line, players) === "ok",
          group: selectedGroups.length > 0 ? selectedGroups[i % selectedGroups.length] : "g-iniciante",
        }))
      );
      setScanPhase("review");
    }, 1300);
  }

  function handleScanFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setScanUploaded(true);
    setScanPreview("");
    try {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") setScanPreview(reader.result);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      try {
        setScanPreview(URL.createObjectURL(file));
      } catch (err2) {
        setScanPreview("");
      }
    }
    startScan(file.name || tx("Gewähltes Bild", "Imagem escolhida"));
  }

  function handleDemoScan() {
    setScanUploaded(false);
    setScanPreview("");
    startScan(tx("Beispiel-Screenshot Gripo/WhatsApp", "Print de exemplo Gripo/WhatsApp"));
  }

  function updateScanRow(id: string, patch: Partial<ScanRow>) {
    setScanRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function closeScan() {
    setScanTarget(null);
    setScanPhase("choose");
    setScanRows([]);
  }

  function handleApplyScan() {
    const added: string[] = [];
    const groupsToAdd: Record<string, GroupName> = {};
    const seen = players.map((p) => p.trim().toLowerCase());
    scanRows.forEach((r) => {
      if (!r.checked) return;
      if (classifyScanLine(r.name, players) === "noise") return;
      const name = cleanScanName(r.name);
      if (!name || seen.includes(name.toLowerCase()) || added.some((a) => a.toLowerCase() === name.toLowerCase())) return;
      added.push(name);
      groupsToAdd[name] = selectedGroups.includes(r.group) ? r.group : selectedGroups[0];
    });
    if (added.length === 0) {
      showToast(tx("Keine neuen Spieler ausgewählt.", "Nenhum jogador novo selecionado."));
      return;
    }
    let skippedByMax = 0;
    if (super8On && selectedGroups.length < 2 && players.length + added.length > 8) {
      const room = Math.max(0, 8 - players.length);
      skippedByMax = added.length - room;
      added.splice(room);
      if (added.length === 0) {
        showToast(super8Msg);
        return;
      }
    }
    if (maxLimit !== null && players.length + added.length > maxLimit) {
      const room = Math.max(0, maxLimit - players.length);
      skippedByMax = added.length - room;
      added.splice(room);
      if (added.length === 0) {
        showToast(maxReachedMsg);
        return;
      }
    }
    setPlayers((prev) => [...prev, ...added]);
    if (groupsActive) {
      const balanced: Record<string, GroupName> = {};
      added.forEach((n) => {
        balanced[n] = smallestGroup(balanced);
      });
      setPlayerGroups((prev) => ({ ...prev, ...balanced }));
      setNewOnes((prev) => [...prev, ...added]);
    }
    noteChange();
    const wasLate = scanTarget === "late";
    closeScan();
    showToast(
      added.length +
        (added.length === 1 ? tx(" Spieler", " jogador") : tx(" Spieler", " jogadores")) +
        tx(" aus dem Scan übernommen", " adicionado(s) pelo escaneamento") +
        (wasLate ? tx(". Neue Spieler werden ab der nächsten Runde eingeplant.", ". Os novos jogadores entram a partir da próxima rodada.") : ".") +
        (skippedByMax > 0 ? " " + skippedByMax + tx(" nicht übernommen: Maximum von ", " não adicionado(s): máximo de ") + (maxLimit ?? 0) + tx(" Spielern erreicht.", " jogadores atingido.") : "")
    );
  }

  function renderScanPanel() {
    const rowStatus = (r: ScanRow): ScanStatus => {
      const base = classifyScanLine(r.name, players);
      if (base !== "ok") return base;
      const key = cleanScanName(r.name).toLowerCase();
      const dupInList = scanRows.some((o) => o.id !== r.id && o.checked && cleanScanName(o.name).toLowerCase() === key && scanRows.indexOf(o) < scanRows.indexOf(r));
      return dupInList ? "dup" : "ok";
    };
    const selectedCount = scanRows.filter((r) => r.checked && rowStatus(r) !== "noise").length;
    return (
      <div
        role="dialog"
        aria-label={tx("Spieler per Foto oder Screenshot importieren", "Importar jogadores por foto ou print")}
        style={{
          background: "#051338",
          border: "1.5px solid #D8F028",
          borderRadius: 14,
          padding: "12px 14px",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: "#D8F028" }}>
            {"📷 " + tx("Spielerliste scannen", "Escanear lista de jogadores")}
            {scanTarget === "late" ? tx(" (Nachmeldung)", " (inscrição tardia)") : ""}
          </div>
          <button type="button" onClick={closeScan} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "3px 10px" }}>
            ✕
          </button>
        </div>

        {scanPhase === "choose" && (
          <div>
            <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 10, lineHeight: 1.45 }}>
              {tx(
                "Foto der Anmeldeliste aufnehmen oder Screenshot aus Gripo bzw. WhatsApp wählen. Die Erkennung läuft direkt im Browser, das Bild wird nicht hochgeladen.",
                "Tire uma foto da lista de inscritos ou escolha um print do Gripo ou do WhatsApp. O reconhecimento acontece direto no navegador, a imagem não é enviada."
              )}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <label style={{ ...actionBtn, display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
                {tx("Screenshot oder Foto wählen", "Escolher print ou foto")}
                <input type="file" accept="image/*" onChange={handleScanFile} style={{ display: "none" }} />
              </label>
              <button type="button" onClick={handleDemoScan} style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028" }}>
                {tx("Demo-Screenshot laden", "Carregar print de exemplo")}
              </button>
            </div>
          </div>
        )}

        {(scanPhase === "reading" || scanPhase === "review") && scanUploaded && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10, background: "#0A1F56", borderRadius: 10, padding: 8 }}>
            {scanPreview ? (
              <img src={scanPreview} alt={tx("Hochgeladenes Bild", "Imagem enviada")} style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid rgba(216, 240, 40, 0.6)", flexShrink: 0 }} />
            ) : (
              <span style={{ fontSize: 28 }}>{"🖼"}</span>
            )}
            <div style={{ fontSize: 12, color: "#C9D8F5", lineHeight: 1.4 }}>
              <div style={{ fontWeight: 800, color: "#FFFFFF", wordBreak: "break-all" }}>{scanFile}</div>
              {tx("Dein hochgeladenes Bild (Vorschau).", "Sua imagem enviada (prévia).")}
            </div>
          </div>
        )}
        {scanPhase === "reading" && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", fontSize: 13, fontWeight: 700 }}>
            <span style={{ width: 14, height: 14, borderRadius: 999, background: "#D8F028", display: "inline-block" }} />
            {tx("Namen werden erkannt...", "Reconhecendo nomes...")} <span style={{ color: "#C9D8F5", fontWeight: 500 }}>{scanFile}</span>
          </div>
        )}

        {scanPhase === "review" && (
          <div>
            <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, lineHeight: 1.45 }}>
              {tx(
                "Gefundene Zeilen: " + scanRows.length + ". Bitte prüfen, korrigieren und anhaken, wer übernommen wird.",
                "Linhas encontradas: " + scanRows.length + ". Confira, corrija e marque quem deve ser adicionado."
              )}
            </div>
            {scanUploaded && (
              <div style={{ fontSize: 11, color: "#D8F028", marginBottom: 8, lineHeight: 1.4 }}>
                {tx(
                  "Prototyp: Dein Bild wird angezeigt, die Namensliste ist ein Beispiel. Bitte prüfen, korrigieren und anhaken. In der fertigen App erkennt Tesseract.js die Namen direkt im Browser.",
                  "Protótipo: sua imagem é exibida e a lista de nomes é um exemplo. Confira, corrija e marque. No app final, o Tesseract.js reconhece os nomes direto no navegador."
                )}
              </div>
            )}
            <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
              {scanRows.map((r) => {
                const st = rowStatus(r);
                return (
                  <div
                    key={r.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                      background: st === "ok" ? "#0A1F56" : "rgba(10, 31, 86, 0.45)",
                      border: st === "ok" ? "1px solid rgba(247, 136, 18, 0.45)" : "1px dashed rgba(201, 216, 245, 0.35)",
                      borderRadius: 10,
                      padding: "6px 9px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={r.checked}
                      onChange={() => updateScanRow(r.id, { checked: !r.checked })}
                      aria-label={r.name}
                      style={{ width: 18, height: 18, accentColor: "#D8F028" }}
                    />
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => updateScanRow(r.id, { name: e.target.value })}
                      aria-label={tx("Erkannter Name", "Nome reconhecido")}
                      style={{
                        flex: 1,
                        minWidth: 130,
                        padding: "6px 9px",
                        borderRadius: 8,
                        border: "1px solid rgba(247, 136, 18, 0.5)",
                        background: "#071947",
                        color: st === "ok" ? "#FFFFFF" : "#C9D8F5",
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    />
                    {st !== "ok" && (
                      <span style={{ fontSize: 11, fontWeight: 800, color: st === "dup" ? "#FF9B1A" : "#FDA4AF", whiteSpace: "nowrap" }}>
                        {st === "dup" ? tx("Bereits in der Liste", "Já está na lista") : tx("Kein Spielername", "Não é nome de jogador")}
                      </span>
                    )}
                    {groupsActive && st === "ok" && (
                      <select
                        value={selectedGroups.includes(r.group) ? r.group : selectedGroups[0]}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) => updateScanRow(r.id, { group: e.target.value as GroupName })}
                        aria-label={r.name + tx(" Gruppe", " grupo")}
                        style={{ background: "#071947", color: "#D8F028", border: "1px solid rgba(216, 240, 40, 0.6)", borderRadius: 8, fontSize: 11, fontWeight: 700, padding: "4px 5px" }}
                      >
                        {selectedGroups.map((gr) => (
                          <option key={gr} value={gr}>{groupNameOf(gr)}</option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" onClick={handleApplyScan} style={actionBtn}>
                {tx("Ausgewählte übernehmen", "Adicionar selecionados")} ({selectedCount})
              </button>
              <button type="button" onClick={() => { setScanPhase("choose"); setScanRows([]); }} style={pillBtn(false)}>
                {tx("Anderes Bild wählen", "Escolher outra imagem")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- v0.9.12 one-time link & one-time QR code for organizers ----
  function inviteSlug(): string {
    const base = titleLabel(title)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return base || "torneio";
  }

  function inviteLinkOf(c: CoOrganizer): string {
    return "https://parahyba-padel.pages.dev/t/" + inviteSlug() + "/einladen#" + c.token;
  }

  function newInviteToken(): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const bytes = new Uint8Array(16);
    let filled = false;
    try {
      if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        crypto.getRandomValues(bytes);
        filled = true;
      }
    } catch {
      filled = false;
    }
    if (!filled) for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    let out = "";
    for (let i = 0; i < bytes.length; i++) out += alphabet[bytes[i] % 64];
    return out;
  }

  function inviteStatusLabel(s: InviteStatus): string {
    if (s === "open") return tx("Offen", "Aberto");
    if (s === "active") return tx("Aktiv", "Ativo");
    if (s === "revoked") return tx("Widerrufen", "Revogado");
    return tx("Abgelaufen", "Expirado");
  }

  function inviteStatusStyle(s: InviteStatus): CSSProperties {
    const color = s === "active" ? "#D8F028" : s === "revoked" ? "#FDA4AF" : s === "expired" ? "#FF9B1A" : "#9CC4FF";
    return { fontSize: 11, fontWeight: 800, color, border: "1px solid " + color, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" };
  }

  function inviteShareText(c: CoOrganizer): string {
    const link = inviteLinkOf(c);
    const t = titleLabel(title);
    return tx(
      "Hallo " + c.name + "! Hier ist dein persönlicher Einmal-Link als Organisator für «" + t + "»:\n" + link + "\n\nDer Link funktioniert nur einmal. Öffne ihn und tippe auf «Zugang aktivieren». Danach ist er ungültig. Link: 24 Std. gültig.",
      "Olá, " + c.name + "! Aqui está seu link único pessoal como organizador de «" + t + "»:\n" + link + "\n\nO link funciona só uma vez. Abra e toque em «Ativar acesso». Depois disso ele fica inválido. Link: válido por 24 h."
    );
  }

  function openInviteSheet() {
    setMenuOpen(false);
    setAppPage(null);
    setAccessInfoOpen(false);
    setInviteSheetOpen(true);
  }

  function handleCreateInvite() {
    const name = inviteName.trim().replace(/\s+/g, " ");
    if (name.length < 2) {
      showToast(tx("Bitte den Namen der Person eingeben (Pflicht).", "Digite o nome da pessoa (obrigatório)."));
      return;
    }
    if (coOrganizers.some((c) => c.role === "co" && c.name.toLowerCase() === name.toLowerCase() && c.status !== "revoked")) {
      showToast(tx("Diese Person ist bereits eingeladen. Nutze «Neuer Link» in ihrer Zeile.", "Esta pessoa já foi convidada. Use «Novo link» na linha dela."));
      return;
    }
    const id = "co" + Date.now();
    const entry: CoOrganizer = { id, name, note: inviteNote.trim(), role: "co", status: "open", token: newInviteToken() };
    setCoOrganizers((prev) => [...prev, entry]);
    setInviteName("");
    setInviteNote("");
    setInviteCardId(id);
    showToast(tx("Einmal-Link für ", "Link único para ") + name + tx(" erstellt. Jetzt per WhatsApp, E-Mail oder QR-Code teilen.", " criado. Agora compartilhe por WhatsApp, e-mail ou código QR."));
  }

  function handleInviteNameKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCreateInvite();
    }
  }

  function handleRevokeInvite(id: string) {
    const target = coOrganizers.find((c) => c.id === id);
    if (!target) return;
    setCoOrganizers((prev) => prev.map((c) => (c.id === id ? { ...c, status: "revoked" as InviteStatus } : c)));
    if (inviteCardId === id) setInviteCardId("");
    if (loggedInAs && loggedInAs === target.name) {
      setLoggedInAs("");
      setRole("viewer");
      setView("live");
    }
    showToast(tx("Zugang widerrufen: ", "Acesso revogado: ") + target.name + tx(". Einmal-Link, QR-Code und Sitzung gelten nicht mehr.", ". Link único, código QR e sessão não valem mais."));
  }

  function handleNewInviteLink(id: string) {
    const target = coOrganizers.find((c) => c.id === id);
    if (!target) return;
    setCoOrganizers((prev) => prev.map((c) => (c.id === id ? { ...c, status: "open" as InviteStatus, token: newInviteToken() } : c)));
    setInviteCardId(id);
    showToast(tx("Neuer Einmal-Link für ", "Novo link único para ") + target.name + tx(" erstellt. Der alte Link ist ungültig.", " criado. O link antigo ficou inválido."));
  }

  function openActivation(id: string) {
    setActivationId(id);
    setActivationDone(false);
  }

  function handleActivateInvite() {
    const target = coOrganizers.find((c) => c.id === activationId);
    if (!target || target.status !== "open") return;
    setCoOrganizers((prev) => prev.map((c) => (c.id === target.id ? { ...c, status: "active" as InviteStatus } : c)));
    if (inviteCardId === target.id) setInviteCardId("");
    setActivationDone(true);
    setRole("organizer");
    setMenuOpen(false);
    setInviteSheetOpen(false);
    setAccessInfoOpen(false);
    setAppPage(null);
    if (activeIsTest) {
      setActiveIsTest(false);
      setTitle("Torneio Americano Solidário");
    }
    setView("live");
    setLoggedInAs(target.name);
    showToast(tx("Zugang aktiviert! Dieser Einmal-Link ist ab sofort ungültig.", "Acesso ativado! Este link único agora é inválido."));
  }

  function handleCoLogout() {
    setLoggedInAs("");
    setRole("viewer");
    setMenuOpen(false);
    setView("live");
    showToast(tx("Abgemeldet. Die Seite ist wieder die Zuschauer-Ansicht.", "Desconectado. A página voltou à visão do espectador."));
  }

  function handleCopyInvite(c: CoOrganizer) {
    const link = inviteLinkOf(c);
    const ok = () => showToast(tx("Link kopiert.", "Link copiado."));
    const fail = () => showToast(tx("Kopieren nicht möglich. Bitte den Link oben markieren und kopieren.", "Não foi possível copiar. Selecione o link acima e copie."));
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(link).then(ok, fail);
        return;
      }
    } catch {
      // fall through to the manual hint
    }
    fail();
  }

  function renderInviteQr(c: CoOrganizer) {
    const matrix = qrEncode(inviteLinkOf(c));
    if (!matrix) return null;
    const n = matrix.length;
    const quiet = 4;
    const dim = n + quiet * 2;
    let d = "";
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (matrix[y][x]) d += "M" + (x + quiet) + " " + (y + quiet) + "h1v1h-1z";
      }
    }
    return (
      <svg
        role="img"
        data-invite-qr="1"
        aria-label={tx("Einmal-QR-Code für ", "Código QR único para ") + c.name}
        viewBox={"0 0 " + dim + " " + dim}
        width={176}
        height={176}
        shapeRendering="crispEdges"
        style={{ background: "#FFFFFF", borderRadius: 8, flexShrink: 0 }}
      >
        <rect width={dim} height={dim} fill="#FFFFFF" />
        <path d={d} fill="#051338" />
      </svg>
    );
  }

  function renderInviteCard(c: CoOrganizer) {
    const link = inviteLinkOf(c);
    const share = inviteShareText(c);
    const waHref = "https://wa.me/?text=" + encodeURIComponent(share);
    const mailHref =
      "mailto:" + (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.note) ? encodeURIComponent(c.note) : "") +
      "?subject=" + encodeURIComponent(tx("Dein Organisator-Zugang: ", "Seu acesso de organizador: ") + titleLabel(title)) +
      "&body=" + encodeURIComponent(share);
    const shareBtn: CSSProperties = { ...pillBtn(false), padding: "8px 12px", fontSize: 13, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 };
    return (
      <div data-invite-card={c.id} style={{ marginTop: 8, background: "#071947", border: "1.5px solid #D8F028", borderRadius: 12, padding: "10px 12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: "#D8F028", flex: 1, minWidth: 0 }}>{tx("Einmal-Link & QR-Code für ", "Link único e código QR para ") + c.name}</div>
          <button type="button" onClick={() => setInviteCardId("")} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "3px 10px" }}>
            ✕
          </button>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
          <div style={{ display: "grid", gap: 6, justifyItems: "center", maxWidth: 190 }}>
            {renderInviteQr(c)}
            <div style={{ fontSize: 11, color: "#C9D8F5", textAlign: "center", lineHeight: 1.4 }}>
              {tx("Zum Scannen vor Ort zeigen. Das Handy öffnet damit den Einmal-Link.", "Mostre para escanear no local. O celular abre o link único.")}
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 220, display: "grid", gap: 8 }}>
            <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#FF9B1A", border: "1px solid rgba(255, 155, 26, 0.7)", borderRadius: 999, padding: "2px 8px" }}>
                {tx("QR: 15 Min. gültig · Link: 24 Std. gültig", "QR: válido por 15 min · Link: válido por 24 h")}
              </span>
            </div>
            <div
              data-invite-link="1"
              data-invite-link-value={link}
              aria-label={tx("Persönlicher Einmal-Link", "Link único pessoal")}
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(247, 136, 18, 0.6)", background: "#051338", color: "#FFFFFF", fontSize: 12, lineHeight: 1.45, fontFamily: "ui-monospace, Menlo, Consolas, monospace", userSelect: "all" }}
            >
              {link.split(/(?<=[/#])/).map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && <wbr />}
                  {part}
                </Fragment>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                data-invite-whatsapp="1"
                onClick={() => showToast(tx("Demo-Link für WhatsApp vorbereitet.", "Link demo preparado para o WhatsApp."))}
                style={{ ...shareBtn, background: "linear-gradient(90deg, #F78812, #FF9B1A)", color: "#051338", border: "1.5px solid #FF9B1A" }}
              >
                {"💬 " + tx("Per WhatsApp teilen", "Enviar por WhatsApp")}
              </a>
              <a href={mailHref} data-invite-mail="1" style={shareBtn}>
                {"✉️ " + tx("Per E-Mail öffnen", "Abrir no e-mail")}
              </a>
              <button type="button" onClick={() => handleCopyInvite(c)} style={shareBtn}>
                {"📋 " + tx("Link kopieren", "Copiar link")}
              </button>
              <button type="button" data-invite-test={c.id} onClick={() => openActivation(c.id)} style={{ ...shareBtn, border: "1.5px solid #D8F028", color: "#D8F028" }}>
                {"▶ " + tx("Einmal-Link hier testen", "Simular abertura")}
              </button>
            </div>
            <div style={{ fontSize: 11, color: "#C9D8F5", lineHeight: 1.45 }}>
              {tx(
                "WhatsApp und E-Mail öffnen deine eigene App mit fertiger Nachricht und Link. Das Token steht hinter «#», deshalb verbrauchen Vorschau-Bots den Link nicht.",
                "WhatsApp e e-mail abrem seu próprio app com a mensagem e o link prontos. O token fica depois de «#», por isso robôs de pré-visualização não consomem o link."
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderCoOrganizers() {
    const inputStyle: CSSProperties = { flex: 1, minWidth: 160, padding: "10px 12px", borderRadius: 10, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#071947", color: "#FFFFFF", fontSize: 14 };
    const smallBtn = (color: string): CSSProperties => ({ ...pillBtn(false), padding: "4px 10px", fontSize: 12, border: "1.5px solid " + color, color });
    const coCount = coOrganizers.filter((c) => c.role === "co").length;
    return (
      <div style={cardStyle} data-invite-panel="1">
        <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 6 }}>
          {tx("ORGANISATOR EINLADEN (EINMAL-LINK & QR-CODE)", "CONVIDAR ORGANIZADOR (LINK ÚNICO E CÓDIGO QR)")}
        </div>
        <div style={{ fontSize: 12, color: "#FFFFFF", lineHeight: 1.45, background: "rgba(156, 196, 255, 0.12)", border: "1px solid rgba(156, 196, 255, 0.5)", borderRadius: 10, padding: "7px 10px", marginBottom: 10 }}>
          {tx(
            "Hinweis Prototyp: Keine Datenbank/Server verbunden. Das Einlösen zwischen zwei Handys funktioniert erst in der fertigen App (Cloudflare Worker + D1).",
            "Aviso do protótipo: nenhum banco de dados/servidor conectado. O uso entre dois celulares só funciona no app pronto (Cloudflare Worker + D1)."
          )}
        </div>
        <div style={{ fontSize: 12, color: "#C9D8F5", lineHeight: 1.45, marginBottom: 10 }}>
          {tx(
            "So geht es: 1. Name eintragen und «Einmal-Link erstellen» tippen. 2. Auf der Karte «Per WhatsApp teilen», «Per E-Mail öffnen» oder «Link kopieren» wählen, oder den QR-Code vor Ort zeigen. 3. Die Person öffnet den Link und tippt auf «Zugang aktivieren». Danach ist der Link ungültig.",
            "Como fazer: 1. Digite o nome e toque em «Criar link único». 2. No cartão, escolha «Enviar por WhatsApp», «Abrir no e-mail» ou «Copiar link», ou mostre o código QR no local. 3. A pessoa abre o link e toca em «Ativar acesso». Depois disso o link fica inválido."
          )}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input
            type="text"
            value={inviteName}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setInviteName(e.target.value)}
            onKeyDown={handleInviteNameKeyDown}
            placeholder={tx("Name (Pflicht), z. B. Bia Santos", "Nome (obrigatório), ex.: Bia Santos")}
            aria-label={tx("Name des Co-Organisators (Pflicht)", "Nome do co-organizador (obrigatório)")}
            style={inputStyle}
          />
          <input
            type="text"
            value={inviteNote}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setInviteNote(e.target.value)}
            onKeyDown={handleInviteNameKeyDown}
            placeholder={tx("E-Mail / Notiz (optional)", "E-mail / observação (opcional)")}
            aria-label={tx("E-Mail oder Notiz (optional)", "E-mail ou observação (opcional)")}
            style={inputStyle}
          />
          <button type="button" data-invite-create="1" onClick={handleCreateInvite} style={actionBtn}>
            {tx("Einmal-Link erstellen", "Criar link único")}
          </button>
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A", marginBottom: 6 }}>
          {tx("ORGANISATOREN", "ORGANIZADORES") + " (" + coCount + " " + tx("weitere", "adicionais") + ")"}
        </div>
        <div style={{ display: "grid", gap: 6 }}>
          {coOrganizers.map((c) => {
            const cardOpen = inviteCardId === c.id && c.status === "open";
            return (
              <div key={c.id} data-invite-row={c.id} data-invite-status={c.status} style={{ background: "#0A1F56", border: "1px solid rgba(247, 136, 18, 0.45)", borderRadius: 10, padding: "8px 10px", fontSize: 13 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ display: "grid", gap: 2 }}>
                    <span style={{ fontWeight: 800 }}>{c.name}</span>
                    <span style={{ fontSize: 11, color: "#C9D8F5", wordBreak: "break-all" }}>
                      {(c.role === "main" ? tx("Haupt-Organisator", "Organizador principal") : tx("Co-Organisator", "Co-organizador")) + (c.note ? " · " + c.note : "")}
                    </span>
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span style={inviteStatusStyle(c.status)}>{inviteStatusLabel(c.status)}</span>
                    {c.role === "co" && c.status === "open" && (
                      <>
                        <button type="button" data-invite-share={c.id} onClick={() => setInviteCardId(cardOpen ? "" : c.id)} style={smallBtn("#D8F028")}>
                          {tx("QR / Teilen", "QR / Compartilhar")}
                        </button>
                        <button type="button" data-invite-test={c.id} onClick={() => openActivation(c.id)} style={smallBtn("#9CC4FF")}>
                          {tx("Testen", "Testar")}
                        </button>
                        <button type="button" data-invite-revoke={c.id} onClick={() => handleRevokeInvite(c.id)} style={smallBtn("#FDA4AF")}>
                          {tx("Widerrufen", "Revogar")}
                        </button>
                      </>
                    )}
                    {c.role === "co" && c.status === "active" && (
                      <>
                        <button type="button" data-invite-retest={c.id} onClick={() => openActivation(c.id)} style={smallBtn("#9CC4FF")}>
                          {tx("Link erneut testen", "Testar link de novo")}
                        </button>
                        <button type="button" data-invite-new={c.id} onClick={() => handleNewInviteLink(c.id)} style={smallBtn("#D8F028")}>
                          {tx("Neuer Link", "Novo link")}
                        </button>
                        <button type="button" data-invite-revoke={c.id} onClick={() => handleRevokeInvite(c.id)} style={smallBtn("#FDA4AF")}>
                          {tx("Widerrufen", "Revogar")}
                        </button>
                      </>
                    )}
                    {c.role === "co" && (c.status === "revoked" || c.status === "expired") && (
                      <>
                        <button type="button" data-invite-new={c.id} onClick={() => handleNewInviteLink(c.id)} style={smallBtn("#D8F028")}>
                          {tx("Neuer Link", "Novo link")}
                        </button>
                        <button type="button" data-invite-retest={c.id} onClick={() => openActivation(c.id)} style={smallBtn("#9CC4FF")}>
                          {tx("Link erneut testen", "Testar link de novo")}
                        </button>
                      </>
                    )}
                  </span>
                </div>
                {cardOpen && renderInviteCard(c)}
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 11, color: "#C9D8F5", marginTop: 8, lineHeight: 1.45 }}>
          {tx(
            "«Neuer Link» hilft bei Handywechsel oder gelöschtem Browser-Speicher: Die Person bekommt einen frischen Einmal-Link. «Widerrufen» sperrt Zugang und offene Links sofort.",
            "«Novo link» ajuda quando a pessoa troca de celular ou apaga os dados do navegador: ela recebe um novo link único. «Revogar» bloqueia o acesso e os links abertos na hora."
          )}
        </div>
      </div>
    );
  }

  function renderInviteSheet() {
    return (
      <div
        role="dialog"
        aria-modal="true"
        data-invite-sheet="1"
        aria-label={tx("Organisator einladen", "Convidar organizador")}
        onClick={() => setInviteSheetOpen(false)}
        style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(2, 8, 28, 0.78)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "16px 10px", overflowY: "auto" }}
      >
        <div onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()} style={{ width: "100%", maxWidth: 720 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: "#D8F028" }}>{"🔗 " + tx("Organisator einladen", "Convidar organizador") + " · " + titleLabel(title)}</div>
            <button type="button" onClick={() => setInviteSheetOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "3px 10px" }}>
              ✕
            </button>
          </div>
          {renderCoOrganizers()}
        </div>
      </div>
    );
  }

  function renderAccessInfo() {
    const demo = coOrganizers.find((c) => c.id === "co1") || coOrganizers.find((c) => c.role === "co");
    return (
      <div
        role="dialog"
        data-access-info="1"
        aria-label={tx("Organisator-Zugang", "Acesso de organizador")}
        style={{ background: "#051338", border: "1.5px solid #D8F028", borderRadius: 14, padding: "12px 14px", marginBottom: 14 }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: "#D8F028" }}>{"🔗 " + tx("Organisator-Zugang", "Acesso de organizador")}</div>
          <button type="button" onClick={() => setAccessInfoOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "3px 10px" }}>
            ✕
          </button>
        </div>
        <div style={{ fontSize: 13, color: "#E5F0FF", marginBottom: 10, lineHeight: 1.5 }}>
          {tx(
            "Um als Organisator zu starten, öffne den persönlichen Einmal-Link (z. B. aus WhatsApp/E-Mail) oder scanne den Einmal-QR-Code des Haupt-Organisators.",
            "Para entrar como organizador, abra o link único pessoal (por exemplo, do WhatsApp/e-mail) ou escaneie o código QR único do organizador principal."
          )}
        </div>
        {demo && (
          <button
            type="button"
            data-access-demo="1"
            onClick={() => {
              setAccessInfoOpen(false);
              openActivation(demo.id);
            }}
            style={actionBtn}
          >
            {tx("Demo: Einmal-Link öffnen (", "Demo: abrir link único (") + demo.name + ")"}
          </button>
        )}
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(247, 136, 18, 0.35)", fontSize: 11, color: "#C9D8F5" }}>
          <div style={{ marginBottom: 6 }}>{tx("Nur im Prototyp: Ansicht wechseln zum Ausprobieren", "Somente no protótipo: trocar a visualização para testar")}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" onClick={() => { setAccessInfoOpen(false); handleRoleChange("organizer"); }} style={{ ...pillBtn(false), padding: "4px 10px", fontSize: 12 }}>
              {tx("Als Organisator ansehen", "Ver como organizador")}
            </button>
            <button type="button" onClick={() => { setAccessInfoOpen(false); handleRoleChange("superadmin"); }} style={{ ...pillBtn(false), padding: "4px 10px", fontSize: 12 }}>
              {tx("Als Super-Admin ansehen", "Ver como Super-Admin")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderInstallModal() {
    return (
      <div
        role="dialog"
        aria-label={tx("App installieren", "Instalar app")}
        style={{ background: "#051338", border: "1.5px solid #D8F028", borderRadius: 14, padding: "12px 14px", marginBottom: 14 }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ParahybaLogo size={36} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 900, color: "#D8F028" }}>{tx("App installieren", "Instalar app")}</div>
              <div style={{ fontSize: 12, color: "#C9D8F5" }}>{tx("Parahyba Padel auf den Homescreen", "Parahyba Padel na tela inicial")}</div>
            </div>
          </div>
          <button type="button" onClick={() => setInstallOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "3px 10px" }}>
            ✕
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 10 }}>
          <div style={{ background: "#0A1F56", border: "1px solid rgba(247, 136, 18, 0.45)", borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ fontSize: 13, fontWeight: 900, color: "#FF9B1A", marginBottom: 8 }}>{tx("Android / Chrome", "Android / Chrome")}</div>
            <button
              type="button"
              onClick={() => {
                setInstallOpen(false);
                showToast(tx("Installation gestartet (Demo). In der echten App öffnet sich der Installationsdialog des Browsers.", "Instalação iniciada (demo). No app real, abre-se a janela de instalação do navegador."));
              }}
              style={actionBtn}
            >
              {"📲 " + tx("Jetzt installieren", "Instalar agora")}
            </button>
          </div>
          <div style={{ background: "#0A1F56", border: "1px solid rgba(247, 136, 18, 0.45)", borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ fontSize: 13, fontWeight: 900, color: "#FF9B1A", marginBottom: 6 }}>{tx("iPhone / iPad (Safari)", "iPhone / iPad (Safari)")}</div>
            <div style={{ fontSize: 13, lineHeight: 1.5 }}>{"1. " + tx("Teilen-Symbol tippen", "Toque no ícone de compartilhar")}</div>
            <div style={{ fontSize: 13, lineHeight: 1.5 }}>{"2. " + tx("«Zum Home-Bildschirm» wählen", "Escolha «Adicionar à Tela de Início»")}</div>
          </div>
        </div>
        <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 10, lineHeight: 1.45 }}>
          {tx(
            "Danach startet die App mit dem Parahyba-Padel-Icon im Vollbild ohne Browser-Leiste und funktioniert auch offline.",
            "Depois disso, o app abre com o ícone do Parahyba Padel em tela cheia, sem a barra do navegador, e funciona também offline."
          )}
        </div>
      </div>
    );
  }

  function renderActivation() {
    if (!activationId) return null;
    const c = coOrganizers.find((x) => x.id === activationId);
    if (!c) return null;
    const close = () => {
      setActivationId("");
      setActivationDone(false);
    };
    const dead = !activationDone && c.status !== "open";
    const deadTitle =
      c.status === "revoked"
        ? tx("Dieser Einmal-Link wurde widerrufen.", "Este link único foi revogado.")
        : tx("Dieser Einmal-Link wurde bereits verwendet oder ist abgelaufen.", "Este link único já foi usado ou expirou.");
    return (
      <div
        role="dialog"
        aria-modal="true"
        data-activation="1"
        data-activation-state={activationDone ? "done" : dead ? "dead" : "confirm"}
        aria-label={tx("Als Organisator anmelden?", "Entrar como organizador?")}
        style={{ position: "fixed", inset: 0, zIndex: 1300, background: "rgba(2, 8, 28, 0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14, overflowY: "auto" }}
      >
        <div style={{ width: "100%", maxWidth: 440, background: "#051338", border: "1.5px solid " + (dead ? "#FDA4AF" : "#D8F028"), borderRadius: 16, padding: "16px 16px" }}>
          <div style={{ fontSize: 11, color: "#C9D8F5", marginBottom: 6, wordBreak: "break-all", fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>
            {"parahyba-padel.pages.dev/t/" + inviteSlug() + "/einladen#" + (activationDone ? "…" : c.token)}
          </div>
          {activationDone ? (
            <>
              <div style={{ fontSize: 18, fontWeight: 900, color: "#D8F028", marginBottom: 8 }}>{"✓ " + tx("Zugang aktiviert", "Acesso ativado")}</div>
              <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>
                {tx(
                  "Du bist jetzt als Co-Organisator für «" + titleLabel(title) + "» angemeldet. Dieser Einmal-Link ist ab sofort ungültig, und das Token wurde aus der Adresszeile entfernt.",
                  "Agora você está conectado como co-organizador de «" + titleLabel(title) + "». Este link único agora é inválido, e o token foi removido da barra de endereço."
                )}
              </div>
              <button type="button" data-activation-close="1" onClick={close} style={actionBtn}>
                {tx("Zum Turnier", "Ir para o torneio")}
              </button>
            </>
          ) : dead ? (
            <>
              <div style={{ fontSize: 18, fontWeight: 900, color: "#FDA4AF", marginBottom: 8 }}>{deadTitle}</div>
              <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>
                {tx("Bitte neuen Einmal-Link beim Haupt-Organisator anfragen.", "Peça um novo link único ao organizador principal.")}
              </div>
              <button type="button" data-activation-close="1" onClick={close} style={actionBtn}>
                {tx("Schliessen", "Fechar")}
              </button>
            </>
          ) : (
            <>
              <div style={{ fontSize: 18, fontWeight: 900, color: "#D8F028", marginBottom: 8 }}>{tx("Als Organisator anmelden?", "Entrar como organizador?")}</div>
              <div style={{ display: "grid", gap: 4, fontSize: 13, marginBottom: 10 }}>
                <div><span style={{ color: "#C9D8F5" }}>{tx("Turnier: ", "Torneio: ")}</span><strong>{titleLabel(title)}</strong></div>
                <div><span style={{ color: "#C9D8F5" }}>{tx("Person: ", "Pessoa: ")}</span><strong>{c.name}</strong></div>
                <div><span style={{ color: "#C9D8F5" }}>{tx("Rolle: ", "Função: ")}</span><strong>{tx("Co-Organisator", "Co-organizador")}</strong></div>
              </div>
              <div style={{ fontSize: 12, color: "#E5F0FF", lineHeight: 1.5, background: "rgba(156, 196, 255, 0.12)", border: "1px solid rgba(156, 196, 255, 0.5)", borderRadius: 10, padding: "7px 10px", marginBottom: 12 }}>
                {tx(
                  "Vorschau-Bots (z. B. WhatsApp/E-Mail) verbrauchen diesen Link noch nicht. Erst dein Tipp auf «Zugang aktivieren» löst ihn einmalig ein.",
                  "Robôs de pré-visualização (por exemplo, WhatsApp/e-mail) ainda não consomem este link. Só o seu toque em «Ativar acesso» usa o link, uma única vez."
                )}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" data-activation-activate="1" onClick={handleActivateInvite} style={actionBtn}>
                  {tx("Zugang aktivieren", "Ativar acesso")}
                </button>
                <button type="button" data-activation-cancel="1" onClick={close} style={pillBtn(false)}>
                  {tx("Nur zuschauen", "Só assistir")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }
  async function handlePhotoUploadFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      // Read capture date, GPS and camera BEFORE the canvas compression strips EXIF.
      const meta = await readPhotoMetadata(file);
      const c = await compressImageForUpload(file);
      const fmt = c.format === "webp" ? "WebP" : "JPEG";
      const hasDate = !!meta.capturedAt && !meta.capturedAtIsFileDate;
      const hasGps = meta.gpsLat !== null && meta.gpsLng !== null;
      const d1 = tx("für D1 gesichert", "salvos no D1");
      const d1s = tx("für D1 gesichert", "salvo no D1");
      let metaNote = "";
      if (hasDate && hasGps) metaNote = " · " + tx("Datum & GPS ", "Data e GPS ") + d1;
      else if (hasDate) metaNote = " · " + tx("Datum ", "Data ") + d1s + tx(", kein GPS im Foto", ", sem GPS na foto");
      else if (hasGps) metaNote = " · GPS " + d1s + (meta.capturedAtIsFileDate ? tx(", Dateidatum statt Aufnahmedatum", ", data do arquivo em vez da data da captura") : "");
      else if (meta.capturedAtIsFileDate) metaNote = " · " + tx("keine EXIF-Daten, Dateidatum gespeichert", "sem dados EXIF, data do arquivo salva");
      else metaNote = " · " + tx("keine EXIF-Daten (Datum/GPS)", "sem dados EXIF (data/GPS)");
      const note = tx("Automatisch komprimiert: ", "Comprimida automaticamente: ") + formatPhotoSize(c.originalBytes, lang) + " → " + formatPhotoSize(c.compressedBytes, lang) + " (" + fmt + ", " + tx("max. 1600 px", "máx. 1600 px") + ")" + metaNote;
      const idx = photos.length + 1;
      const next: DemoPhoto = {
        id: "u" + Date.now(),
        title: tx("Turnierfoto ", "Foto do torneio ") + idx,
        subtitle: tx("Automatisch komprimiert: ", "Comprimida automaticamente: ") + formatPhotoSize(c.originalBytes, lang) + " → " + formatPhotoSize(c.compressedBytes, lang) + " (" + fmt + ") · " + c.width + "×" + c.height + " px",
        sizeKb: Math.max(1, Math.round(c.compressedBytes / 1024)),
        accent: idx % 2 === 0 ? "#D8F028" : "#F78812",
        tag: tx("Neu (", "Nova (") + fmt + ")",
        previewUrl: URL.createObjectURL(c.blob),
        capturedAt: meta.capturedAt,
        capturedAtIsFileDate: meta.capturedAtIsFileDate,
        gpsLat: meta.gpsLat,
        gpsLng: meta.gpsLng,
        camera: meta.camera,
        showGpsPublic,
      };
      setPhotos((prev) => [next, ...prev]);
      setPhotoCompressNote(note);
      showToast(note);
    } catch {
      showToast(tx("Foto konnte nicht gelesen werden.", "Não foi possível ler a foto."));
    }
  }

  const gpsCoord = (v: number): string => v.toFixed(5);
  const renderGpsToggle = (visible: boolean) =>
    visible ? (
      <label data-gps-toggle="1" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "#C9D8F5", cursor: "pointer", marginBottom: 8 }}>
        <input
          type="checkbox"
          data-gps-toggle-input="1"
          checked={showGpsPublic}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setShowGpsPublic(e.target.checked)}
          style={{ accentColor: "#F78812", width: 15, height: 15, margin: 0 }}
        />
        <span>{tx("GPS für Zuschauer sichtbar", "Mostrar GPS ao público")}</span>
        <span style={{ color: showGpsPublic ? "#D8F028" : "#FF9B1A", fontWeight: 800 }}>{showGpsPublic ? tx("(an)", "(ativado)") : tx("(aus)", "(desativado)")}</span>
      </label>
    ) : null;
  const renderPhotoMeta = (ph: DemoPhoto) => {
    const hasGps = typeof ph.gpsLat === "number" && typeof ph.gpsLng === "number";
    const showGps = hasGps && (isOrg || showGpsPublic);
    if (!ph.capturedAt && !showGps) return null;
    return (
      <div data-photo-meta="1" style={{ fontSize: 10.5, color: "#C9D8F5", marginTop: 4, lineHeight: 1.45 }}>
        {ph.capturedAt && (
          <div data-photo-date="1">
            {"📅 " + (ph.capturedAtIsFileDate ? tx("Dateidatum ", "Data do arquivo ") : tx("Aufgenommen ", "Capturada em ")) + ph.capturedAt}
          </div>
        )}
        {showGps && (
          <div data-photo-gps="1">
            {"📍 GPS " + gpsCoord(ph.gpsLat as number) + ", " + gpsCoord(ph.gpsLng as number)}
            {isOrg && !showGpsPublic ? <span style={{ opacity: 0.75 }}>{" · " + tx("für Zuschauer verborgen", "oculto para o público")}</span> : null}
          </div>
        )}
        {isOrg && ph.camera ? <div data-photo-camera="1" style={{ opacity: 0.8 }}>{"📷 " + ph.camera}</div> : null}
      </div>
    );
  };

  const renderPhotoUploadInput = () => (
    <input type="file" accept="image/*" data-photo-upload="1" onChange={handlePhotoUploadFile} style={{ display: "none" }} />
  );

  const renderPhotoCompressNote = () => (
    <div data-photo-compress-note="1" style={{ fontSize: 11.5, color: photoCompressNote ? "#D8F028" : "#C9D8F5", marginTop: 6, marginBottom: 8, lineHeight: 1.4, fontWeight: photoCompressNote ? 700 : 500 }}>
      {photoCompressNote
        ? "✓ " + photoCompressNote
        : tx("Vor dem Upload automatisch im Browser komprimiert: max. 1600 px, WebP (Qualität 0,78), Ziel ca. 150 bis 250 KB.", "Antes do envio, comprimida automaticamente no navegador: máx. 1600 px, WebP (qualidade 0,78), alvo aprox. 150 a 250 KB.")}
    </div>
  );

  function handleAddDemoPhoto() {
    const idx = photos.length + 1;
    const next: DemoPhoto = {
      id: `p${idx}`,
      title: `Siegerfoto Runde ${currentRound}`,
      subtitle: "Komprimiert als WebP · " + groupLabel,
      sizeKb: 162 + ((idx * 17) % 60),
      accent: idx % 2 === 0 ? "#D8F028" : "#F78812",
      tag: "Neu (WebP)",
    };
    setPhotos((prev) => [next, ...prev]);
    showToast(tx("Demo-Foto clientseitig auf WebP (~180 KB) verkleinert und hinzugefügt.", "Foto de demonstração reduzido no navegador para WebP (~180 KB) e adicionado."));
  }

  function handleCopyLink() {
    setCopiedLink(true);
    showToast(tx("Öffentlicher Nur-Lese-Link kopiert (Demo).", "Link público somente leitura copiado (demo)."));
    setTimeout(() => setCopiedLink(false), 2400);
  }

  const isAdminView = role !== "viewer" && (view === "setup" || view === "live" || view === "overview");
  const fmtDate = (d: string): string => {
    const parts = d.split("-");
    return parts.length === 3 ? parts[2] + "/" + parts[1] + "/" + parts[0] : d;
  };
  const scheduleLabel =
    fmtDate(startDate) + " · " + startTime + "h" + (endTime ? tx(" bis ", " até ") + endTime + "h" : "");
  const unitLabel = scoreUnit === "games" ? "Games" : tx("Punkte", "Pontos");
  const targetLabel =
    (scoreMode === "total" ? tx("Gesamt ", "Total ") : tx("Bis ", "Até ")) + targetValue + " " + unitLabel + (scoreMode === "target" ? tx(" (Gewinnzahl)", " para vencer") : "");
  const groupsActive = selectedGroups.length > 0;
  const groupNameOf = (id: GroupName, defs: GroupDef[] = groupDefs): string => defs.find((d) => d.id === id)?.name ?? id;
  const groupLabel = groupsActive ? selectedGroups.map((g) => groupNameOf(g)).join(", ") : tx("Offenes Turnier (alle in einem Topf)", "Torneio aberto (todos juntos)");
  const statusLabel = (st: string): string =>
    st === "Laufend" ? tx("Laufend", "Em andamento") : st === "Abgeschlossen" ? tx("Abgeschlossen", "Encerrado") : st === "Entwurf" ? tx("Entwurf", "Rascunho") : st;
  const titleLabel = (t: string): string => (t.indexOf("Test-Turnier") === 0 ? tx("Test-Turnier", "Torneio de teste") + t.slice("Test-Turnier".length) : t);
  const photoLabel = (v: string): string => {
    const map: Record<string, string> = {
      "Siegerfoto": "Foto dos vencedores",
      "Matchball auf Quadra 1": "Match point na Quadra 1",
      "Runde 3 · 14:10": "Rodada 3 · 14:10",
      "Torneio Solidário Gruppenfoto": "Foto do grupo Torneio Solidário",
      "24 Teilnehmer + Spielzeugspende": "24 participantes + doação de brinquedos",
      "Neu (WebP)": "Nova (WebP)",
    };
    if (lang !== "pt") return v;
    if (map[v]) return map[v];
    return v.replace(/^Siegerfoto Runde /, "Foto dos vencedores da rodada ").replace(/^Komprimiert als WebP · /, "Comprimida em WebP · ");
  };
  const streamUrl = (court: number): string => {
    const u = (courtStreams[court - 1] ?? "").trim();
    return isHttpsUrl(u) ? u : "";
  };
  const renderStreamLink = (court: number, compact = false, short = false) => {
    const url = streamUrl(court);
    if (!url) return null;
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={tx("Livestream von ", "Transmissão ao vivo da ") + courtLabel(court)}
        title={tx("Livestream von ", "Transmissão ao vivo da ") + courtLabel(court)}
        data-stream-link={short ? "short" : "full"}
        style={{
          display: "inline-flex",
          flexShrink: 0,
          alignItems: "center",
          gap: 4,
          marginLeft: 6,
          background: "rgba(253, 164, 175, 0.14)",
          border: "1px solid #FDA4AF",
          color: "#FDA4AF",
          borderRadius: 999,
          padding: compact ? "1px 7px" : "2px 8px",
          fontSize: compact ? 10 : 11,
          fontWeight: 900,
          letterSpacing: "0.04em",
          textDecoration: "none",
          whiteSpace: "nowrap",
          verticalAlign: "middle",
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: 999, background: "#FDA4AF", display: "inline-block" }} />
        {compact ? "LIVE" : short ? tx("Live", "Ao vivo") : tx("Livestream", "Ao vivo")}
      </a>
    );
  };
  const parseLimit = (v: string): number | null => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const minLimit = parseLimit(minPlayers);
  const maxLimit = parseLimit(maxPlayers);
  const super8On = format === "mexicano" && mexAlgo === "super8";
  const super8Msg = tx("Super 8 benötigt genau 8 Spieler (für andere Zahlen bitte Americano oder eine Mexicano-Variante wählen).", "Super 8 exige exatamente 8 jogadores (para outro número, escolha Americano ou uma variante Mexicano).");
  const super8GroupBad = super8On && selectedGroups.length >= 2 ? selectedGroups.filter((g) => groupSize(g) !== 8) : [];
  const super8Bad = super8On && (selectedGroups.length >= 2 ? super8GroupBad.length > 0 : players.length !== 8);
  const super8Full = super8On && (selectedGroups.length >= 2 ? false : players.length >= 8);
  const super8Warn = !super8On ? "" : selectedGroups.length >= 2
    ? (super8GroupBad.length > 0 ? tx("Super 8: Jede Gruppe braucht genau 8 Spieler. ", "Super 8: cada grupo precisa de exatamente 8 jogadores. ") + super8GroupBad.map((g) => groupNameOf(g) + ": " + groupSize(g) + tx(" von genau 8 Spielern", " de exatamente 8 jogadores")).join(", ") + "." : "")
    : (players.length !== 8 ? tx("Aktuell ", "Atualmente ") + players.length + tx(" von genau 8 Spielern. ", " de exatamente 8 jogadores. ") + super8Msg : "");
  const maxReached = (maxLimit !== null && players.length >= maxLimit) || super8Full;
  const belowMin = minLimit !== null && players.length < minLimit;
  const counterWarn = maxReached || belowMin;
  const playerCountLabel = players.length + (maxLimit !== null ? " / " + maxLimit : "");
  const maxReachedMsg = super8Full ? super8Msg : tx("Maximum von ", "Máximo de ") + (maxLimit ?? 0) + tx(" Spielern erreicht (", " jogadores atingido (") + players.length + "/" + (maxLimit ?? 0) + tx("). Erhöhe zuerst Max. Spieler, um weitere Spieler hinzuzufügen.", "). Aumente primeiro o máximo de jogadores para adicionar mais jogadores.");
  const playerLimitHints: string[] = [
    ...(super8Full ? [super8Msg] : super8On && super8Bad && selectedGroups.length < 2 ? [super8Warn] : []),
    ...(minLimit !== null && maxLimit !== null && minLimit > maxLimit ? [tx("Min. Spieler ist grösser als Max. Spieler.", "O mínimo de jogadores é maior que o máximo.")] : []),
    ...(!super8On && minLimit !== null && players.length < minLimit ? [tx("Noch ", "Ainda faltam ") + (minLimit - players.length) + tx(" Spieler bis zum Minimum von ", " jogador(es) para o mínimo de ") + minLimit + "."] : []),
    ...(!super8On && maxLimit !== null && players.length > maxLimit ? [tx("Es sind mehr Spieler eingetragen als das Maximum von ", "Há mais jogadores cadastrados do que o máximo de ") + maxLimit + "."] : []),
    ...(!super8On && maxReached && players.length === maxLimit ? [tx("Maximum von ", "Máximo de ") + maxLimit + tx(" Spielern erreicht.", " jogadores atingido.")] : []),
  ];
  const courtLabel = (court: number): string => courtNames[court - 1] ?? "Quadra " + court;
  const randomBadge = (round: number) =>
    randomRounds.includes(round) ? (
      <span
        style={{
          display: "inline-block",
          marginLeft: 8,
          background: "#D8F028",
          color: "#051338",
          borderRadius: 999,
          padding: "2px 8px",
          fontSize: 11,
          fontWeight: 900,
          letterSpacing: "0.04em",
          fontStyle: "normal",
          verticalAlign: "middle",
        }}
      >
        {"🎲 " + tx("Random", "Aleatória")}
      </span>
    ) : null;
  const canEdit = role !== "viewer";
  const visibleTournaments = tournaments.filter((t) => role === "superadmin" || !t.isTest);
  const tabs: Array<{ id: ViewId; label: string; tag: string }> = [
    ...(role !== "viewer" ? [{ id: "overview" as ViewId, label: "0. Übersicht", tag: role === "superadmin" ? "Alle Turniere" : "Club-Turniere" }] : []),
    ...(role !== "viewer" ? [{ id: "setup" as ViewId, label: "1. Erfassen", tag: "Admin" }] : []),
    ...(role !== "viewer" ? [{ id: "live" as ViewId, label: "2. Turniertag", tag: "Admin" }] : []),
    { id: "public" as ViewId, label: "3. Resultate & Fotos", tag: "Nur-Lese" },
    { id: "tv" as ViewId, label: "4. TV / Monitor", tag: "Club 16:9" },
  ];

  const rootStyle: CSSProperties = {
    minHeight: "100vh",
    background: "linear-gradient(165deg, #040E2B 0%, #071947 52%, #0B2563 100%)",
    color: "#FFFFFF",
    padding: 0,
    boxSizing: "border-box",
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  };

  const containerStyle: CSSProperties = {
    maxWidth: view === "tv" ? 1240 : 760,
    margin: "0 auto",
  };

  const cardStyle: CSSProperties = {
    background: "rgba(5, 19, 56, 0.86)",
    border: "1.5px solid #F78812",
    borderRadius: 16,
    padding: "16px 18px",
    marginBottom: 14,
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.28)",
  };

  const subtleCardStyle: CSSProperties = {
    background: "rgba(10, 31, 86, 0.72)",
    border: "1px solid rgba(247, 136, 18, 0.45)",
    borderRadius: 14,
    padding: "13px 15px",
    marginBottom: 12,
  };

  const pillBtn = (active: boolean): CSSProperties => ({
    background: active ? "linear-gradient(90deg, #F78812, #FF9B1A)" : "rgba(10, 31, 86, 0.9)",
    color: active ? "#051338" : "#FFFFFF",
    border: active ? "1.5px solid #FF9B1A" : "1.5px solid rgba(247, 136, 18, 0.55)",
    borderRadius: 999,
    padding: "8px 14px",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
  });

  const actionBtn: CSSProperties = {
    background: "linear-gradient(90deg, #F78812, #FF9B1A)",
    color: "#051338",
    border: "none",
    borderRadius: 12,
    padding: "11px 16px",
    fontWeight: 800,
    fontSize: 14,
    cursor: "pointer",
    letterSpacing: "0.02em",
  };

  const scoreBtn: CSSProperties = {
    width: 38,
    height: 38,
    borderRadius: 10,
    border: "1.5px solid #F78812",
    background: "#0A1F56",
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: 800,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  };

  const isOrg = role !== "viewer";
  const scoresEditable = isOrg && phase === "live";
  const roundOneMatches = matches.filter((m) => m.round === 1);
  const zeroStandings = shownStandings.map((r) => ({ ...r, points: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0, comp: 0 }));
  const tableRows = phase === "upcoming" ? zeroStandings : shownStandings;
  // Result columns at the end of every table: S (U) N Sp. A draw is only possible with "Gesamtanzahl" and an even target (e.g. 6 -> 3:3).
  // With "Gewinnzahl" or an odd total there is no U column (it only appears if an equal result was entered anyway, so S + U + N always equals Sp.).
  const drawsPossible = scoreMode === "total" && targetValue % 2 === 0;
  const showDraw = drawsPossible || matches.some((m) => m.scoreA > 0 && m.scoreA === m.scoreB);
  const statHeads = (st: CSSProperties, upper = false) => {
    const s2: CSSProperties = { ...st, paddingLeft: 4, paddingRight: 4, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
    const heads: Array<[string, string, string, string]> = [
      ["w", tx("S", "V"), tx("Siege", "Vitórias"), "w"],
      ["d", tx("U", "E"), tx("Unentschieden", "Empates"), "d"],
      ["l", tx("N", "D"), tx("Niederlagen", "Derrotas"), "l"],
      ["played", upper ? tx("SP.", "J") : tx("Sp.", "J"), tx("Gespielte Spiele", "Jogos disputados"), "played"],
    ];
    return (
      <>
        {heads.filter((h) => h[0] !== "d" || showDraw).map((h) => (
          <th key={h[0]} data-col-stat={h[0]} data-col-played={h[0] === "played" ? "1" : undefined} title={h[2]} aria-label={h[2]} style={s2}>{h[1]}</th>
        ))}
      </>
    );
  };
  const statCells = (row: StandingRow, st: CSSProperties) => {
    const s2: CSSProperties = { ...st, paddingLeft: 4, paddingRight: 4, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
    return (
      <>
        <td data-cell-stat="w" style={s2}>{row.wins}</td>
        {showDraw && <td data-cell-stat="d" style={s2}>{row.draws}</td>}
        <td data-cell-stat="l" style={s2}>{row.losses}</td>
        <td data-cell-stat="played" data-cell-played="1" style={s2}>{row.played}</td>
      </>
    );
  };
  // Mexicano compensation display: "24 (+10)"; legend only if at least one player has compensation points.
  const renderPts = (row: StandingRow) => (
    <span style={{ whiteSpace: "nowrap" }}>
      {row.points}
      {phase !== "upcoming" && row.comp > 0 && (
        <span data-comp={row.comp} style={{ marginLeft: 3, fontSize: "0.78em", fontWeight: 700, color: "#FF9B1A" }}>(+{row.comp})</span>
      )}
    </span>
  );
  const renderCompLegend = (rows: StandingRow[], big = false) =>
    phase !== "upcoming" && rows.some((r) => r.comp > 0) ? (
      <div data-comp-legend="1" style={{ marginTop: 8, fontSize: big ? 13 : 11.5, color: "#C9D8F5", lineHeight: 1.4 }}>
        <span style={{ color: "#FF9B1A", fontWeight: 800 }}>(+N)</span>{" "}
        {tx("Technischer Ausgleich für fehlende Spiele: ½ × " + targetValue + " abgerundet = " + byePts + " pro fehlendem Spiel.", "Compensação técnica por jogos a menos: ½ × " + targetValue + " arredondado para baixo = " + byePts + " por jogo a menos.")}
      </div>
    ) : null;
  const allRounds = (() => {
    const byRound = new Map<number, MatchItem[]>();
    for (const m of matches) {
      const list = byRound.get(m.round) ?? [];
      list.push(m);
      byRound.set(m.round, list);
    }
    return Array.from(byRound.entries()).sort((a, b) => b[0] - a[0]);
  })();
  const pastRounds = allRounds.filter(([roundNum]) => roundNum < currentRound);
  const phaseLabel = phase === "upcoming" ? tx("Vor dem Start", "Antes do início") : phase === "live" ? tx("Läuft", "Em andamento") : tx("Abgeschlossen", "Encerrado");

  const scoreFieldStyle: CSSProperties = {
    width: 40,
    height: 34,
    boxSizing: "border-box",
    textAlign: "center",
    borderRadius: 10,
    border: "1.5px solid #D8F028",
    background: "#071947",
    color: "#D8F028",
    fontSize: 20,
    fontWeight: 900,
    fontVariantNumeric: "tabular-nums",
    padding: 0,
  };
  const smallScoreBtn: CSSProperties = { ...scoreBtn, width: 30, minWidth: 30, height: 34, padding: 0, fontSize: 18, boxSizing: "border-box", flexShrink: 0 };

  const renderTeamScore = (m: MatchItem, team: "A" | "B") => {
    const value = team === "A" ? m.scoreA : m.scoreB;
    if (!scoresEditable) {
      return <span style={{ fontSize: 26, fontWeight: 900, color: "#D8F028", fontVariantNumeric: "tabular-nums", minWidth: 30, textAlign: "center", display: "inline-block" }}>{phase === "upcoming" ? "·" : value}</span>;
    }
    return (
      <span className="pp-step" style={{ display: "inline-flex", alignItems: "center", gap: 3, flexWrap: "nowrap", flexShrink: 0 }}>
        <button type="button" className="pp-sb" onClick={() => handleAdjustScore(m.id, team, -1)} aria-label={tx("Weniger für Team ", "Menos para a dupla ") + team} style={smallScoreBtn}>−</button>
        <button
          type="button"
          data-pick-trigger="1"
          onPointerDown={(e) => handlePickPointerDown(e, m, team)}
          onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const cx = rect.left + rect.width / 2;
              const cy = rect.top + rect.height / 2;
              setPicker({ matchId: m.id, team, value, cx, cy, ...placePicker(cx, cy, targetValue) });
            }
          }}
          aria-haspopup="listbox"
          aria-label={tx("Resultat Team ", "Placar da dupla ") + team + ", " + courtLabel(m.court) + tx(", Auswahl öffnen", ", abrir seleção")}
          className="pp-si"
          style={{ ...scoreFieldStyle, cursor: "pointer", touchAction: "none", userSelect: "none" }}
        >
          {value}
        </button>
        <button type="button" className="pp-sb" onClick={() => handleAdjustScore(m.id, team, 1)} aria-label={tx("Mehr für Team ", "Mais para a dupla ") + team} style={smallScoreBtn}>+</button>
      </span>
    );
  };

  const isOpenMatch = (m: MatchItem) => !m.completed && m.scoreA === 0 && m.scoreB === 0;
  const isCurrentMatch = (m: MatchItem) => (perGroupRounds ? m.round === groupRoundOf(matchGroup(m)) : m.round === currentRound);
  const openCourtList = courtNames.map((_, i) => i + 1).filter((c) => !closedCourts.includes(c));
  const courtTaken = (m: MatchItem, c: number) => matches.some((o) => o.id !== m.id && o.court === c && isOpenMatch(o) && isCurrentMatch(o) && !o.queued);
  const matchWaiting = (m: MatchItem) => !!m.queued && isOpenMatch(m) && courtTaken(m, m.court);
  const renderCourtNotice = (m: MatchItem) => {
    if (phase !== "live" || !isOpenMatch(m) || !isCurrentMatch(m)) return null;
    const blocked = closedCourts.includes(m.court);
    const waiting = matchWaiting(m);
    const pickerOpen = courtMoveFor === m.id;
    if (!blocked && !waiting && !pickerOpen) return null;
    const targets = openCourtList.filter((c) => c !== m.court);
    return (
      <div data-court-notice={m.id} style={{ marginBottom: 8, padding: "7px 9px", borderRadius: 10, border: "1.5px solid #FF9B1A", background: "rgba(247, 136, 18, 0.14)", minWidth: 0 }}>
        {blocked && <div data-court-blocked={m.id} role="alert" style={{ color: "#FF9B1A", fontWeight: 900, fontSize: 12.5 }}>{"⚠ " + tx("Platz gesperrt, bitte verlegen", "Quadra bloqueada, mova a partida")}</div>}
        {waiting && <div data-court-waiting={m.id} style={{ color: "#FF9B1A", fontWeight: 900, fontSize: 12.5 }}>{"⏳ " + tx("Wartet auf ", "Aguarda ") + courtLabel(m.court)}</div>}
        {scoresEditable && (blocked || pickerOpen) && (
          <div data-court-move-row={m.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: blocked || waiting ? 6 : 0 }}>
            <span style={{ fontSize: 12, color: "#C9D8F5", fontWeight: 700 }}>{tx("Verlegen auf", "Mover para")}</span>
            {targets.map((c) => (
              <button key={c} type="button" data-court-move-to={c} onClick={() => moveMatchCourt(m.id, c)} style={{ ...pillBtn(false), padding: "5px 10px", fontSize: 12, minHeight: 32 }}>
                {courtLabel(c) + (courtTaken(m, c) ? " · " + tx("danach", "depois") : "")}
              </button>
            ))}
            {targets.length === 0 && <span style={{ fontSize: 12, color: "#C9D8F5" }}>{tx("Kein anderer Platz offen.", "Nenhuma outra quadra aberta.")}</span>}
          </div>
        )}
      </div>
    );
  };

  const renderCourtBar = () => {
    if (courtNames.length < 2) return null;
    if (!isOrg) {
      if (closedCourts.length === 0) return null;
      return (
        <div data-court-bar="viewer" style={{ marginBottom: 10, padding: "7px 10px", borderRadius: 10, border: "1.5px solid #FF9B1A", background: "rgba(247, 136, 18, 0.14)", color: "#FF9B1A", fontWeight: 800, fontSize: 12.5 }}>
          {"🚫 " + closedCourts.map((c) => courtLabel(c)).join(", ") + tx(" vorübergehend gesperrt (Wetter)", " temporariamente bloqueada (clima)")}
        </div>
      );
    }
    return (
      <div data-court-bar="org" style={{ marginBottom: 10, padding: "8px 10px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(7, 25, 71, 0.6)", minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A", marginBottom: 6 }}>{tx("Plätze sperren (Wetter/Regen)", "Bloquear quadras (clima/chuva)")}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {courtNames.map((n, i) => {
            const c = i + 1;
            const closed = closedCourts.includes(c);
            return (
              <button key={c} type="button" data-court-toggle={c} data-court-closed={closed ? "1" : undefined} aria-pressed={closed} aria-label={(closed ? tx("Platz freigeben: ", "Liberar quadra: ") : tx("Platz sperren: ", "Bloquear quadra: ")) + n} onClick={() => toggleCourtClosed(c)} style={{ ...pillBtn(false), padding: "5px 11px", fontSize: 12, minHeight: 34, ...(closed ? { background: "rgba(247, 136, 18, 0.28)", border: "1.5px solid #FF9B1A", color: "#FF9B1A" } : { border: "1.5px solid rgba(216, 240, 40, 0.55)", color: "#D8F028" }) }}>
                {(closed ? "🚫 " : "✓ ") + n + (closed ? " · " + tx("gesperrt", "bloqueada") : "")}
              </button>
            );
          })}
        </div>
        {courtMsg && <div data-court-msg="1" role="alert" style={{ marginTop: 6, color: "#FF9B1A", fontWeight: 800, fontSize: 12 }}>{courtMsg}</div>}
        <div style={{ marginTop: 6, fontSize: 11, color: "#C9D8F5", lineHeight: 1.4 }}>
          {tx("Gesperrte Plätze werden in neuen Runden übersprungen, Pausierende kommen als Erste wieder dran. Offene Spiele auf einem gesperrten Platz lassen sich verlegen.", "As quadras bloqueadas são puladas nas novas rodadas e quem ficou parado joga primeiro. Partidas abertas em quadra bloqueada podem ser movidas.") + (format === "americano" ? " " + tx("Americano: Paarungen bleiben fest, bitte laufende Spiele verlegen.", "Americano: as duplas ficam fixas, mova as partidas em andamento.") : "")}
        </div>
      </div>
    );
  };


  const ALGO_IDS: MexAlgo[] = ["classic", "rotation", "swiss", "elo", "super8", "rei"];
  const algoName = (a: MexAlgo): string =>
    a === "classic" ? tx("Klassisch", "Clássico") : a === "rotation" ? tx("Partner-Rotation", "Rotação de duplas") : a === "swiss" ? tx("Schweizer Mix", "Misto suíço") : a === "elo" ? tx("Rating-Elo", "Rating Elo") : a === "super8" ? "Super 8" : "Rei da Quadra";
  const openAlgoInfo = () => {
    setAlgoInfoTab(mexAlgo);
    setAlgoInfoOpen(true);
  };
  const renderAlgoInfoButton = (where: string) => (
    <button type="button" data-algo-info-btn={where} onClick={openAlgoInfo} aria-label={tx("Erklärung der Mexicano-Logik", "Explicação da lógica Mexicano")} title={tx("Erklärung der Mexicano-Logik", "Explicação da lógica Mexicano")} style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 999, border: "1.5px solid rgba(255, 155, 26, 0.7)", background: "rgba(10, 31, 86, 0.8)", color: "#FF9B1A", fontWeight: 900, fontStyle: "italic", fontSize: 16, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
      i
    </button>
  );
  const renderAlgoChips = (where: string) => (
    <div data-algo-chips={where} style={{ display: "flex", gap: where === "setup" ? 8 : 6, rowGap: where === "setup" ? 8 : 6, flexWrap: "wrap", alignItems: "center", minWidth: 0 }}>
      {ALGO_IDS.map((a) => (
        <button key={a} type="button" data-algo-option={a} aria-pressed={mexAlgo === a} onClick={() => { setMexAlgo(a); if (a === "super8") { setMinPlayers("8"); setMaxPlayers("8"); } noteChange(); }} style={{ ...pillBtn(mexAlgo === a), padding: "6px 11px", fontSize: 12.5, minHeight: 34 }}>
          {algoName(a)}
        </button>
      ))}
      {renderAlgoInfoButton(where)}
    </div>
  );

  const renderAlgoInfo = () => {
    if (!algoInfoOpen) return null;
    const H = ({ children }: { children: string }) => <div style={{ fontWeight: 900, color: "#FF9B1A", fontSize: 13, marginTop: 8 }}>{children}</div>;
    const P = ({ children }: { children: string }) => <div style={{ fontSize: 12.5, color: "#E5F0FF", lineHeight: 1.45 }}>{children}</div>;
    const details: Record<MexAlgo, { how: string[]; example: string[]; strength: string[]; weakness: string[]; gap: string }> = {
      classic: {
        how: [
          tx("1. Zuerst kommen die Spieler mit den wenigsten gespielten Spielen dran (Fairness, Unterschied höchstens 1 Spiel), danach entscheidet der aktuelle Rang.", "1. Primeiro entram os jogadores com menos jogos disputados (justiça, diferença de no máximo 1 jogo), depois vale a classificação atual."),
          tx("2. Die aktiven Spieler werden nach Rang sortiert und je Platz zu viert eingeteilt: Platz 1 bekommt Rang 1 bis 4, Platz 2 Rang 5 bis 8 usw.", "2. Os jogadores ativos são ordenados pela classificação e divididos em grupos de quatro por quadra: a quadra 1 recebe o 1º ao 4º, a quadra 2 o 5º ao 8º etc."),
          tx("3. Auf jedem Platz spielen Rang 1 + 4 gegen Rang 2 + 3 dieses Blocks.", "3. Em cada quadra jogam o 1º + 4º contra o 2º + 3º desse bloco."),
        ],
        example: [
          tx("R1: Anna + Hugo gegen Bruno + Carla endet 8:13, Daniel + Eva gegen Fabio + Gina 14:7. Danach stehen Daniel, Eva, Bruno und Carla oben.", "R1: Anna + Hugo contra Bruno + Carla termina 8:13, Daniel + Eva contra Fabio + Gina 14:7. Depois disso, Daniel, Eva, Bruno e Carla estão no topo."),
          tx("R2: Auf Platz 1 spielen die Ränge 1 + 4 gegen 2 + 3, also zum Beispiel Daniel + Carla gegen Eva + Bruno. Wer mit wem spielt, hängt nur vom Rang ab, nicht davon, wer schon zusammen gespielt hat.", "R2: na quadra 1 jogam o 1º + 4º contra o 2º + 3º, por exemplo Daniel + Carla contra Eva + Bruno. Quem joga com quem depende só da classificação, não de quem já jogou junto."),
        ],
        strength: [
          tx("Am einfachsten zu erklären und nachzuvollziehen: Jeder sieht sofort, warum er wo spielt.", "A mais fácil de explicar e entender: todos veem logo por que jogam onde jogam."),
          tx("Ähnlich starke Spieler treffen sich, die Spiele sind meist ausgeglichen.", "Jogadores de nível parecido se enfrentam e os jogos costumam ser equilibrados."),
        ],
        weakness: [
          tx("Partner können sich wiederholen, weil frühere Partnerschaften nicht beachtet werden.", "As duplas podem se repetir, porque parcerias anteriores não são consideradas."),
          tx("Anfällig für Startpech: Wer in R1 einen schwachen Partner hatte, bleibt länger unten, bis mehrere Runden das ausgleichen.", "Sensível à má sorte inicial: quem teve um parceiro fraco na R1 fica mais tempo embaixo, até que várias rodadas compensem isso."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei kleinem Gefälle eine solide, einfache Wahl. Bei sehr grossem Gefälle (Anfänger bis starke Spieler gemischt) anfälliger für Startpech.", "Diferença de nível: com diferença pequena é uma escolha sólida e simples. Com diferença muito grande (iniciantes e jogadores fortes misturados) é mais sensível à má sorte inicial."),
      },
      rotation: {
        how: [
          tx("1. Zuerst kommen die Spieler mit den wenigsten gespielten Spielen dran (Fairness, Unterschied höchstens 1 Spiel, auch für Nachzügler), danach entscheidet der Rang.", "1. Primeiro entram os jogadores com menos jogos disputados (justiça, diferença de no máximo 1 jogo, também para quem chega depois), depois vale a classificação."),
          tx("2. Die aktiven Spieler werden so auf Plätze und Teams verteilt, dass die Summe der Strafpunkte möglichst klein ist.", "2. Os jogadores ativos são distribuídos pelas quadras e duplas de modo que a soma das penalidades seja a menor possível."),
          tx("Strafpunkte: +1000 je früherem gemeinsamen Spiel als Partner (höchste Priorität), +120 je früherem Duell als Gegner, +8 × Unterschied der Teampunkte (Rangwert inklusive Ausgleich), +40 × Summe der Abstände zur Mitte des normalen Rangblocks (Fenster etwa ±2 Plätze).", "Penalidades: +1000 por jogo anterior juntos como dupla (prioridade máxima), +120 por confronto anterior como adversários, +8 × diferença de pontos das duplas (valor da classificação incluindo compensação), +40 × soma das distâncias ao centro do bloco normal da classificação (janela de cerca de ±2 posições)."),
          tx("Bis 8 aktive Spieler wird die beste Lösung exakt gesucht, bei mehr Spielern mit einer schnellen Suche über benachbarte Blöcke und Tauschzüge.", "Até 8 jogadores ativos a melhor solução é buscada de forma exata, com mais jogadores por uma busca rápida em blocos vizinhos e trocas."),
        ],
        example: [
          tx("R1 wie oben: Anna + Hugo 8:13 gegen Bruno + Carla. In R2 sucht die Logik neue Partner, zum Beispiel Anna + Bruno gegen Hugo + Carla, damit niemand wieder mit demselben Partner spielt.", "R1 como acima: Anna + Hugo 8:13 contra Bruno + Carla. Na R2 a lógica procura novas duplas, por exemplo Anna + Bruno contra Hugo + Carla, para que ninguém jogue de novo com o mesmo parceiro."),
          tx("Bis R4 hat so jeder möglichst oft mit anderen Partnern gespielt, doppelte Partner gibt es höchstens einmal, solange es sich vermeiden lässt.", "Até a R4 cada um jogou com parceiros diferentes o máximo possível, e duplas repetidas ocorrem no máximo uma vez, desde que seja evitável."),
        ],
        strength: [
          tx("Beste Partner-Abwechslung aller vier Varianten: Wiederholungen werden am stärksten bestraft.", "A melhor alternância de duplas das quatro variantes: repetições são as mais penalizadas."),
          tx("Weil die Partner wechseln, zeigt sich über mehrere Runden, wer wirklich stark ist.", "Como as duplas mudam, ao longo de várias rodadas fica claro quem é realmente forte."),
        ],
        weakness: [
          tx("Weniger streng nach Rang sortiert als Klassisch, die Plätze können etwas gemischter sein.", "Menos rígida pela classificação que o Clássico, as quadras podem ficar um pouco mais misturadas."),
          tx("Die Berechnung ist für Spieler schwerer nachzuvollziehen als 1 + 4 gegen 2 + 3.", "O cálculo é mais difícil de entender para os jogadores do que 1º + 4º contra 2º + 3º."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei kleinem, ausgeglichenem Feld am besten, weil die Spiele sowieso knapp sind und die Partner-Abwechslung zählt. Bei sehr grossem Gefälle anfälliger für Startpech, und das Fenster von ±2 Plätzen kann einseitigere Matches bringen.", "Diferença de nível: com um grupo equilibrado é a melhor, porque os jogos já são apertados e a alternância de duplas conta. Com diferença muito grande é mais sensível à má sorte inicial, e a janela de ±2 posições pode gerar jogos mais desequilibrados."),
      },
      swiss: {
        how: [
          tx("1. Runde 1: normale Startpaarung wie bei Klassisch.", "1. Rodada 1: pareamento inicial normal como no Clássico."),
          tx("2. Runde 2 (Eichrunde): Die aktiven Spieler werden nach Rang in eine obere Hälfte (W, Sieger bzw. Stärkere aus R1) und eine untere Hälfte (L) geteilt. Jedes Team besteht aus einem W und einem L (W + L gegen W + L). Gewählt wird die Kreuzung mit den wenigsten Partner-Wiederholungen (+1000) und Gegner-Wiederholungen (+120).", "2. Rodada 2 (rodada de calibração): os jogadores ativos são divididos pela classificação em uma metade superior (W, vencedores ou mais fortes da R1) e uma metade inferior (L). Cada dupla tem um W e um L (W + L contra W + L). Escolhe-se o cruzamento com menos duplas repetidas (+1000) e menos confrontos repetidos (+120)."),
          tx("3. Ab Runde 3: genau wie Partner-Rotation.", "3. A partir da rodada 3: exatamente como a Rotação de duplas."),
        ],
        example: [
          tx("R1: Anna + Hugo verlieren 8:13 gegen Bruno + Carla. In R2 wird gekreuzt: Anna (L) spielt mit Bruno oder Carla (W), Hugo (L) mit einem anderen W. So wird Startpech schon in R2 geprüft.", "R1: Anna + Hugo perdem 8:13 contra Bruno + Carla. Na R2 há cruzamento: Anna (L) joga com Bruno ou Carla (W), Hugo (L) com outro W. Assim a má sorte inicial já é verificada na R2."),
          tx("Ab R3 geht es mit frischen Partnern wie bei der Partner-Rotation weiter.", "A partir da R3 segue com novas duplas como na Rotação de duplas."),
        ],
        strength: [
          tx("Löst Startpech am schnellsten: Schon R2 trennt starke und schwache Spieler aus der ersten Runde.", "Resolve a má sorte inicial mais rápido: já a R2 separa jogadores fortes e fracos da primeira rodada."),
          tx("Ab R3 gleiche Partner-Abwechslung wie die Partner-Rotation.", "A partir da R3 tem a mesma alternância de duplas da Rotação de duplas."),
        ],
        weakness: [
          tx("Die Eichrunde in R2 kann kurz einseitig sein, weil Starke und Schwache bewusst gemischt werden.", "A rodada de calibração na R2 pode ser brevemente desequilibrada, porque fortes e fracos são misturados de propósito."),
          tx("Etwas mehr Regeln als Klassisch, daher etwas schwerer zu erklären.", "Tem um pouco mais de regras que o Clássico, por isso é um pouco mais difícil de explicar."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei grossem Gefälle gut geeignet, eine einzelne Eichrunde kann bei extremem Gefälle kurz einseitig sein, ab R3 sind die Plätze aber stimmig. Bei kleinem Gefälle funktioniert es gut, die Eichrunde ist aber kaum nötig.", "Diferença de nível: com diferença grande é bem adequado; uma única rodada de calibração pode ser brevemente desequilibrada se a diferença for extrema, mas a partir da R3 as quadras ficam coerentes. Com diferença pequena funciona bem, mas a rodada de calibração quase não é necessária."),
      },
      elo: {
        how: [
          tx("1. Im Hintergrund erhält jeder Spieler ein Rating, Startwert 1000. Es wird immer neu aus allen eingetragenen Spielen berechnet (0:0 zählt nicht), daher stimmt es auch nach Korrekturen.", "1. Em segundo plano cada jogador recebe um rating, valor inicial 1000. Ele é sempre recalculado a partir de todos os jogos lançados (0:0 não conta), por isso continua correto após correções."),
          tx("2. Pro Spiel: rA und rB sind die mittleren Ratings der beiden Teams. Erwartete Punktquote von Team A: expA = 1 / (1 + 10 hoch ((rB − rA) / 400)). Tatsächliche Punktquote: actualA = Punkte A / (Punkte A + Punkte B). Änderung: delta = 120 × (actualA − expA). Team A erhält +delta, Team B −delta.", "2. Por jogo: rA e rB são os ratings médios das duas duplas. Proporção esperada da dupla A: expA = 1 / (1 + 10 elevado a ((rB − rA) / 400)). Proporção real: actualA = pontos A / (pontos A + pontos B). Variação: delta = 120 × (actualA − expA). A dupla A recebe +delta, a dupla B −delta."),
          tx("3. Nach der Spielzahl-Fairness werden die aktiven Spieler nach Rating sortiert und mit der Suche nach den kleinsten Gesamtkosten eingeteilt: +1000 Partner-Wiederholung, +120 Gegner-Wiederholung, +1,5 × Unterschied der Team-Ratings, +2,0 × Streuung der Ratings pro Platz, damit ähnlich Starke zusammen spielen.", "3. Depois da justiça por número de jogos, os jogadores ativos são ordenados pelo rating e distribuídos pela busca do menor custo total: +1000 dupla repetida, +120 confronto repetido, +1,5 × diferença dos ratings das duplas, +2,0 × dispersão dos ratings por quadra, para que jogadores parecidos joguem juntos."),
          tx("Die Live-Tabelle bleibt unverändert, das Rating erscheint nur hier.", "A tabela ao vivo continua igual, o rating aparece só aqui."),
        ],
        example: [
          tx("R1: Anna + Hugo verlieren 8:13. Beide starten bei 1000, also sinken beide zuerst gleich. Erst wenn Anna mit anderen Partnern spielt, trennt sich ihr Rating von dem von Hugo.", "R1: Anna + Hugo perdem 8:13. Ambos começam com 1000, então ambos caem igual no início. Só quando Anna joga com outros parceiros o rating dela se separa do de Hugo."),
          tx("Nach R2 bis R4 steigt Annas Rating über 1000, Hugos sinkt darunter, wenn die Ergebnisse das bestätigen.", "Depois da R2 até a R4 o rating de Anna sobe acima de 1000 e o de Hugo cai abaixo, se os resultados confirmarem isso."),
        ],
        strength: [
          tx("Bildet die wahre Spielstärke am genauesten ab, weil jedes Ergebnis anteilig gewertet wird.", "Representa o nível real com mais precisão, porque cada resultado é avaliado proporcionalmente."),
          tx("Sehr gut bei grossem Gefälle: ähnlich Starke bleiben durch die Streuungsstrafe zusammen.", "Muito bom com diferença grande: jogadores parecidos ficam juntos pela penalidade de dispersão."),
        ],
        weakness: [
          tx("Am wenigsten nachvollziehbar, weil das Rating unsichtbar im Hintergrund läuft.", "A menos transparente, porque o rating roda invisível em segundo plano."),
          tx("Bei kleinem Gefälle wenig Zusatznutzen: knappe Zufallsresultate bewegen das Rating kaum.", "Com diferença pequena há pouco ganho: resultados apertados e casuais quase não movem o rating."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei grossem Gefälle (Anfänger bis starke Spieler gemischt) sehr gut geeignet. Bei kleinem Gefälle wenig Zusatznutzen und wirkt intransparenter.", "Diferença de nível: com diferença grande (iniciantes e jogadores fortes misturados) é muito adequado. Com diferença pequena há pouco ganho e parece menos transparente."),
      },
      super8: {
        how: [
          tx("1. Super 8 erfordert genau 8 Spieler. Es gibt genau 7 Runden, in denen jeder genau einmal mit jedem anderen als Partner spielt (0 Partner-Wiederholungen) und alle gleich oft gegeneinander antreten.", "1. Super 8 exige exatamente 8 jogadores. São exatamente 7 rodadas, em que cada um joga exatamente uma vez com cada um dos outros como dupla (0 duplas repetidas) e todos se enfrentam com a mesma frequência."),
          tx("2. Der Plan ist fest und steht vor dem Start fest (Kreismethode). Die Ergebnisse ändern die Paarungen nicht.", "2. O plano é fixo e definido antes do início (método do círculo). Os resultados não mudam as duplas."),
          tx("3. Bei weniger oder mehr als 8 Spielern (z. B. 9 oder 12) ist Super 8 nicht möglich: Bitte Americano oder eine Mexicano-Variante wählen. Nachzügler sind gesperrt.", "3. Com menos ou mais de 8 jogadores (por exemplo 9 ou 12) o Super 8 não é possível: escolha Americano ou uma variante Mexicano. Inscrições tardias ficam bloqueadas."),
          tx("Typische brasilianische Zählweise: bis 7 Games, bei 3:3 Tie-Break.", "Contagem típica no Brasil: até 7 games, com tie-break em 3:3."),
        ],
        example: [
          tx("8 Spieler, 2 Plätze: R1 spielt 1+2 gegen 3+4 und 5+6 gegen 7+8. Danach wechseln die Partner nach dem festen Plan, bis nach 7 Runden alle 28 möglichen Partnerpaare genau einmal vorgekommen sind.", "8 jogadores, 2 quadras: na R1 jogam 1+2 contra 3+4 e 5+6 contra 7+8. Depois as duplas mudam conforme o plano fixo, até que depois de 7 rodadas todas as 28 duplas possíveis tenham ocorrido exatamente uma vez."),
        ],
        strength: [
          tx("Maximale Partner-Vielfalt bei 8 Spielern: jeder genau einmal mit jedem.", "Máxima variedade de duplas com 8 jogadores: cada um exatamente uma vez com cada um."),
          tx("Keine Startpech-Spirale, weil der Plan unabhängig von R1 feststeht. Sehr fair und in Brasilien bekannt.", "Sem espiral de má sorte inicial, porque o plano é fixo e independente da R1. Muito justo e conhecido no Brasil."),
        ],
        weakness: [
          tx("Nur genau 8 Spieler möglich.", "Só é possível com exatamente 8 jogadores."),
          tx("Reagiert nicht auf die Spielstärke und nutzt keinen Mexicano-Ausgleich.", "Não reage ao nível dos jogadores e não usa a compensação do Mexicano."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei kleinem Gefälle sehr gut (maximale Abwechslung, durchgehend spannende Spiele). Bei grossem Gefälle mittel: Manche Spiele sind deutlich, weil Starke und Schwache fest durchgemischt werden, dafür gibt es keinen unfairen Abstieg.", "Diferença de nível: com diferença pequena muito bom (máxima variedade, jogos sempre disputados). Com diferença grande médio: alguns jogos ficam desequilibrados, porque fortes e fracos são misturados de forma fixa, mas não há queda injusta."),
      },
      rei: {
        how: [
          tx("1. Platz-Leiter: Platz 1 ist der Rei-Platz (Königsplatz), darunter folgen die weiteren offenen Plätze.", "1. Escada de quadras: a quadra 1 é a quadra do Rei, abaixo vêm as demais quadras abertas."),
          tx("2. Nach jeder Runde steigen die Gewinner eines Platzes einen Platz auf (Gewinner auf Platz 1 bleiben oben). Die Verlierer steigen einen Platz ab (Verlierer auf dem untersten Platz bleiben unten). Bei Unentschieden bleiben beide Teams auf ihrem Platz.", "2. Depois de cada rodada os vencedores de uma quadra sobem uma quadra (os vencedores da quadra 1 ficam no topo). Os perdedores descem uma quadra (os perdedores da última quadra ficam embaixo). Em caso de empate as duas duplas ficam na sua quadra."),
          tx("3. Auf jedem Platz werden die 4 Spieler neu gemischt, die Partner werden getrennt (Wiederholungsstrafe +1000), damit niemand dauerhaft denselben Partner behält.", "3. Em cada quadra os 4 jogadores são remixados e as duplas são separadas (penalidade de repetição +1000), para que ninguém fique sempre com o mesmo parceiro."),
          tx("4. Bei nur einem offenen Platz gilt: Wer gewinnt, bleibt drauf, die Verlierer rotieren nach hinten. Die Spielzahl-Fairness (Unterschied höchstens 1 Spiel) bleibt erhalten. Gesperrte Plätze verkleinern die Leiter auf die offenen Plätze.", "4. Com apenas uma quadra aberta vale: quem vence fica, os perdedores vão para o fim da fila. A justiça por número de jogos (diferença de no máximo 1 jogo) é mantida. Quadras bloqueadas reduzem a escada às quadras abertas."),
        ],
        example: [
          tx("8 Spieler, 2 Plätze: Auf Platz 2 gewinnen Eva + Fabio. In R2 steigen sie auf Platz 1 auf und spielen dort mit den Gewinnern von Platz 1. Die Verlierer von Platz 1 steigen auf Platz 2 ab. Die bisherigen Partner werden getrennt.", "8 jogadores, 2 quadras: na quadra 2 vencem Eva + Fabio. Na R2 eles sobem para a quadra 1 e jogam lá com os vencedores da quadra 1. Os perdedores da quadra 1 descem para a quadra 2. As duplas anteriores são separadas."),
        ],
        strength: [
          tx("Sofort für alle ohne Formel verständlich: Sieg heisst rauf, Niederlage heisst runter. Sehr motivierend und gesellig, ein Club-Klassiker in Brasilien.", "Todos entendem logo, sem fórmula: vitória sobe, derrota desce. Muito motivador e social, um clássico dos clubes no Brasil."),
          tx("Startpech korrigiert sich über 1 bis 2 Runden automatisch.", "A má sorte inicial se corrige sozinha em 1 a 2 rodadas."),
        ],
        weakness: [
          tx("Starke Spieler bleiben oft auf Platz 1 unter sich, oben und unten mischen sich wenig.", "Os jogadores fortes costumam ficar entre si na quadra 1, e o topo e a base se misturam pouco."),
          tx("Braucht idealerweise mindestens 2 Plätze. Bei ungerader Spielzahl oder Platzsperre ist die Leiter weniger rein.", "Idealmente precisa de pelo menos 2 quadras. Com número ímpar de jogadores ou quadra bloqueada a escada fica menos pura."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei grossem Gefälle gut bis sehr gut, nach 2 Runden stehen die Starken auf Platz 1 und die Einsteiger spielen auf Augenhöhe unten. Bei kleinem Gefälle sehr gut, das ständige Auf und Ab sorgt für Spannung.", "Diferença de nível: com diferença grande bom a muito bom, depois de 2 rodadas os fortes estão na quadra 1 e os iniciantes jogam em pé de igualdade embaixo. Com diferença pequena muito bom, as subidas e descidas constantes trazem emoção."),
      },
    };
    const tab = algoInfoTab;
    const box: CSSProperties = { marginTop: 12, marginBottom: 10, padding: "10px 12px", borderRadius: 12, border: "1.5px solid rgba(255, 155, 26, 0.7)", background: "rgba(7, 25, 71, 0.95)", minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" };
    const cmpRows: string[][] = [
      [tx("Partner-Abwechslung", "Alternância de duplas"), tx("gering", "baixa"), tx("sehr hoch", "muito alta"), tx("hoch", "alta"), tx("hoch", "alta"), tx("maximal", "máxima"), tx("mittel", "média")],
      [tx("Schutz vor Startpech", "Proteção contra má sorte inicial"), tx("gering", "baixa"), tx("mittel", "média"), tx("hoch", "alta"), tx("hoch", "alta"), tx("hoch", "alta"), tx("hoch", "alta")],
      [tx("Nachvollziehbarkeit", "Transparência"), tx("sehr hoch", "muito alta"), tx("mittel", "média"), tx("mittel", "média"), tx("gering", "baixa"), tx("sehr hoch", "muito alta"), tx("sehr hoch", "muito alta")],
      [tx("Wahre Spielstärke", "Nível real"), tx("mittel", "médio"), tx("gut", "bom"), tx("gut", "bom"), tx("sehr gut", "muito bom"), tx("gering", "baixa"), tx("gut", "bom")],
      [tx("Grosses Gefälle", "Diferença grande"), tx("anfällig", "sensível"), tx("anfällig", "sensível"), tx("gut", "bom"), tx("sehr gut", "muito bom"), tx("mittel", "médio"), tx("gut", "bom")],
      [tx("Kleines Gefälle", "Diferença pequena"), tx("solide", "sólido"), tx("am besten", "melhor"), tx("gut", "bom"), tx("wenig Nutzen", "pouco ganho"), tx("sehr gut", "muito bom"), tx("sehr gut", "muito bom")],
      [tx("Wann nutzen", "Quando usar"), tx("einfach", "simples"), tx("ausgeglichen", "equilibrado"), tx("gemischt", "misto"), tx("grosse Unterschiede", "grandes diferenças"), tx("nur genau 8 Spieler", "só exatamente 8 jogadores"), tx("gesellig, Aufstieg", "social, subida")],
    ];
    const badge = (v: string): CSSProperties => {
      const good = /sehr hoch|sehr gut|am besten|muito alta|muito bom|melhor|hoch|alta|gut|bom|solide|sólido/.test(v) && !/wenig|pouco/.test(v);
      const bad = /gering|baixa|anfällig|sensível|wenig|pouco/.test(v);
      return { display: "inline-block", padding: "1px 6px", borderRadius: 999, fontSize: 11, fontWeight: 800, whiteSpace: "nowrap", color: good ? "#D8F028" : bad ? "#FF9B1A" : "#C9D8F5", background: good ? "rgba(216, 240, 40, 0.12)" : bad ? "rgba(247, 136, 18, 0.14)" : "rgba(255,255,255,0.06)" };
    };
    const eloRows = (() => {
      const pools: Array<{ label: string; list: string[] }> = selectedGroups.length >= 2 ? selectedGroups.map((g) => ({ label: groupNameOf(g), list: players.filter((p) => groupOf(p) === g) })) : [{ label: "", list: players }];
      return pools.map((pl) => {
        const e = computeEloRatings(pl.list, matches);
        return { label: pl.label, rows: [...pl.list].sort((a, b) => (e.get(b) ?? 1000) - (e.get(a) ?? 1000) || a.localeCompare(b)).map((p) => ({ p, v: Math.round(e.get(p) ?? 1000) })) };
      });
    })();
    const anyPlayedNow = matches.some((m) => !(m.scoreA === 0 && m.scoreB === 0));
    return (
      <div data-algo-info="1" role="dialog" aria-label={tx("Mexicano-Logik erklärt", "Lógica Mexicano explicada")} style={box}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ fontWeight: 900, fontSize: 14, color: "#FF9B1A" }}>{tx("Mexicano-Logik erklärt", "Lógica Mexicano explicada")}</div>
          <button type="button" data-algo-info-close="1" onClick={() => setAlgoInfoOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "transparent", color: "#E5F0FF", fontSize: 18, cursor: "pointer" }}>×</button>
        </div>
        <div data-algo-info-tabs="1" style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
          {[...ALGO_IDS, "compare" as const].map((a) => (
            <button key={a} type="button" data-algo-info-tab={a} aria-pressed={tab === a} onClick={() => setAlgoInfoTab(a)} style={{ ...pillBtn(tab === a), padding: "5px 10px", fontSize: 12, minHeight: 32 }}>
              {a === "compare" ? tx("Vergleich", "Comparação") : algoName(a)}
            </button>
          ))}
        </div>
        {tab !== "compare" ? (
          <div data-algo-info-body={tab} style={{ marginTop: 4 }}>
            <div style={{ fontWeight: 900, fontSize: 14, marginTop: 6 }}>{algoName(tab)}{mexAlgo === tab ? " · " + tx("aktuell gewählt", "selecionada agora") : ""}</div>
            <H>{tx("Wie wird gepaart?", "Como são formadas as duplas?")}</H>
            {details[tab].how.map((t, i) => <P key={i}>{t}</P>)}
            <H>{tx("Kurzbeispiel", "Exemplo curto")}</H>
            {details[tab].example.map((t, i) => <P key={i}>{t}</P>)}
            <div data-algo-strength="1" style={{ marginTop: 8, padding: "7px 9px", borderRadius: 10, border: "1.5px solid rgba(216, 240, 40, 0.6)", background: "rgba(216, 240, 40, 0.08)" }}>
              <div style={{ fontWeight: 900, color: "#D8F028", fontSize: 12.5 }}>{tx("Stärken", "Pontos fortes")}</div>
              {details[tab].strength.map((t, i) => <div key={i} style={{ fontSize: 12.5, color: "#E5F0FF", lineHeight: 1.45 }}>{"• " + t}</div>)}
            </div>
            <div data-algo-weakness="1" style={{ marginTop: 6, padding: "7px 9px", borderRadius: 10, border: "1.5px solid rgba(255, 155, 26, 0.7)", background: "rgba(247, 136, 18, 0.1)" }}>
              <div style={{ fontWeight: 900, color: "#FF9B1A", fontSize: 12.5 }}>{tx("Schwächen", "Pontos fracos")}</div>
              {details[tab].weakness.map((t, i) => <div key={i} style={{ fontSize: 12.5, color: "#E5F0FF", lineHeight: 1.45 }}>{"• " + t}</div>)}
            </div>
            <div data-algo-gap="1" style={{ marginTop: 6, fontSize: 12.5, color: "#C9D8F5", lineHeight: 1.45 }}>{details[tab].gap}</div>
            <div style={{ marginTop: 6, fontSize: 12, color: "#C9D8F5", lineHeight: 1.45 }}>{tx("Ehrlich gesagt: Kein System erkennt aus einem einzigen 8:13, welcher der beiden Partner schwächer war. Das zeigt sich erst, wenn die Partner wechseln.", "Sinceramente: nenhum sistema descobre a partir de um único 8:13 qual dos dois parceiros era o mais fraco. Isso só aparece quando as duplas mudam.")}</div>
            {tab === "elo" && anyPlayedNow && (
              <div style={{ marginTop: 8 }}>
                <button type="button" data-elo-toggle="1" aria-expanded={eloListOpen} onClick={() => setEloListOpen((o) => !o)} style={{ ...pillBtn(eloListOpen), padding: "5px 10px", fontSize: 12, minHeight: 32 }}>
                  {tx("Aktuelle Ratings anzeigen", "Mostrar ratings atuais") + (eloListOpen ? " ▲" : " ▼")}
                </button>
                {eloListOpen && (
                  <div data-elo-list="1" style={{ marginTop: 6, display: "grid", gap: 6 }}>
                    {eloRows.map((gr) => (
                      <div key={gr.label || "all"} style={{ fontSize: 12.5 }}>
                        {gr.label && <div style={{ fontWeight: 800, color: "#FF9B1A" }}>{gr.label}</div>}
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "3px 10px" }}>
                          {gr.rows.map((r) => <span key={r.p} data-elo-player={r.p} style={{ whiteSpace: "nowrap" }}>{r.p + " " + r.v}</span>)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div data-algo-compare="1" style={{ marginTop: 8, display: "grid", gap: 8 }}>
            {ALGO_IDS.map((a) => (
              <div key={a} data-algo-compare-card={a} style={{ border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: "7px 9px", minWidth: 0 }}>
                <div style={{ fontWeight: 900, fontSize: 13, color: mexAlgo === a ? "#D8F028" : "#FF9B1A", marginBottom: 4 }}>{algoName(a)}</div>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "3px 8px", alignItems: "center" }}>
                  {cmpRows.map((r) => (
                    <Fragment key={r[0]}>
                      <span style={{ fontSize: 12, color: "#C9D8F5", minWidth: 0 }}>{r[0]}</span>
                      <span style={badge(r[ALGO_IDS.indexOf(a) + 1])}>{r[ALGO_IDS.indexOf(a) + 1]}</span>
                    </Fragment>
                  ))}
                </div>
              </div>
            ))}
            <div style={{ fontSize: 12, color: "#C9D8F5", lineHeight: 1.45 }}>{tx("Kein System erkennt aus einem einzigen 8:13, welcher Partner schwächer war. Das zeigt sich erst über den Partnerwechsel.", "Nenhum sistema descobre a partir de um único 8:13 qual parceiro era o mais fraco. Isso só aparece com a troca de duplas.")}</div>
          </div>
        )}
        <button type="button" data-algo-info-close-bottom="1" onClick={() => setAlgoInfoOpen(false)} style={{ ...pillBtn(false), marginTop: 10, padding: "6px 14px", fontSize: 12.5, minHeight: 34 }}>{tx("Schliessen", "Fechar")}</button>
      </div>
    );
  };

  const renderAlgoSetup = () =>
    format === "mexicano" ? (
      <div data-algo-setup="1" style={{ marginTop: 12, marginBottom: 0, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Mexicano & Spezialformate", "Formatos e lógica")}</div>
        {renderAlgoChips("setup")}
        {renderAlgoInfo()}
      </div>
    ) : null;

  const renderAlgoLive = () =>
    format === "mexicano" && phase === "live" && isOrg ? (
      <div data-algo-live="1" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(7, 25, 71, 0.6)", minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A", marginBottom: 6 }}>{tx("Mexicano-Logik", "Lógica Mexicano") + ": " + algoName(mexAlgo) + " · " + tx("gilt ab der nächsten Runde", "vale a partir da próxima rodada")}</div>
        {renderAlgoChips("live")}
        {mexAlgo === "elo" && <div style={{ marginTop: 6, fontSize: 11.5, color: "#C9D8F5" }}>{tx("Das Rating läuft im Hintergrund und ist in der Info-Box sichtbar.", "O rating roda em segundo plano e pode ser visto na caixa de informação.")}</div>}
        {renderAlgoInfo()}
      </div>
    ) : null;


  const AM_IDS: AmAlgo[] = ["team", "single", "mixed"];
  const amName = (a: AmAlgo): string =>
    a === "team" ? tx("Team-Americano", "Team-Americano") : a === "single" ? tx("Einzel-Americano", "Americano individual") : tx("Mixed / 2-Topf", "Misto / 2 Potes");
  const poolOfPlayer = (p: string, idx: number): "A" | "B" => amPools[p] ?? (idx % 2 === 0 ? "A" : "B");
  const togglePlayerPool = (p: string, idx: number) => {
    const cur = poolOfPlayer(p, idx);
    setAmPools((prev) => ({ ...prev, [p]: cur === "A" ? "B" : "A" }));
    noteChange();
  };
  const openAmInfo = () => {
    setAmInfoTab(amAlgo);
    setAmInfoOpen(true);
  };
  const renderAmInfoButton = (where: string) => (
    <button type="button" data-am-info-btn={where} onClick={openAmInfo} aria-label={tx("Erklärung der Americano-Varianten", "Explicação das variantes Americano")} title={tx("Erklärung der Americano-Varianten", "Explicação das variantes Americano")} style={{ width: 28, height: 28, borderRadius: 999, border: "1.5px solid #FF9B1A", background: amInfoOpen ? "#F78812" : "rgba(247, 136, 18, 0.14)", color: amInfoOpen ? "#051338" : "#FF9B1A", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      i
    </button>
  );
  const renderAmChips = (where: string) => (
    <div data-am-chips={where} style={{ display: "flex", gap: where === "setup" ? 8 : 6, rowGap: where === "setup" ? 8 : 6, flexWrap: "wrap", alignItems: "center", minWidth: 0 }}>
      {AM_IDS.map((a) => (
        <button key={a} type="button" data-am-option={a} aria-pressed={amAlgo === a} onClick={() => { setAmAlgo(a); noteChange(); }} style={{ ...pillBtn(amAlgo === a), padding: "6px 11px", fontSize: 12.5, minHeight: 34 }}>
          {amName(a)}
        </button>
      ))}
      {renderAmInfoButton(where)}
    </div>
  );

  const parsedAmMaxRounds = (() => {
    const n = parseInt(amMaxRounds, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const teamMeta = teamAmericanoMeta(players.length, Math.max(1, openCourtList.length), parsedAmMaxRounds);
  const mixedCounts = (() => {
    let a = 0;
    let b = 0;
    players.forEach((p, i) => {
      if (poolOfPlayer(p, i) === "A") a++;
      else b++;
    });
    return { a, b };
  })();

  const renderAmInfo = () => {
    if (!amInfoOpen) return null;
    const H = ({ children }: { children: string }) => <div style={{ fontWeight: 900, color: "#FF9B1A", fontSize: 13, marginTop: 8 }}>{children}</div>;
    const P = ({ children }: { children: string }) => <div style={{ fontSize: 12.5, color: "#E5F0FF", lineHeight: 1.45 }}>{children}</div>;
    const details: Record<AmAlgo, { how: string[]; example: string[]; strength: string[]; weakness: string[]; gap: string }> = {
      team: {
        how: [
          tx("1. Feste Paare spielen das ganze Turnier zusammen (Reihenfolge der Spielerliste: 1+2, 3+4 usw., per Reihenfolge anpassbar). Punkte und Tabelle werden pro Team gezählt.", "1. Duplas fixas jogam o torneio inteiro juntas (ordem da lista: 1+2, 3+4 etc.). Pontos e tabela são contados por dupla."),
          tx("2. Der gesamte Spielplan steht vor dem Start fest (Kreismethode / Berger-Tabelle: jedes Team gegen jedes andere). Anders als im Mexicano ändern die Resultate die nächsten Paarungen nicht.", "2. Toda a tabela fica definida antes do início (método do círculo / Berger: cada dupla contra todas as outras). Diferente do Mexicano, os resultados não mudam as próximas rodadas."),
          tx("3. Vollrunde oder ausgeglichener Teilspielplan: Reichen die Runden (oder das optionale Rundenlimit «Max. Runden») nicht für alle Begegnungen, baut die App automatisch einen fairen Teilspielplan: alle Teams spielen gleich oft (Unterschied höchstens 1), keine Rückspiele, Pausen gleichmässig verteilt.", "3. Todos contra todos ou tabela parcial equilibrada: se o limite opcional «Máx. rodadas» for menor que a volta completa, o app monta automaticamente uma tabela parcial justa: todas as duplas jogam o mesmo número de jogos (diferença máxima 1), sem revanches e com pausas equilibradas."),
        ],
        example: [
          tx("8 Spieler (4 Teams) auf 2 Plätzen: Vollrunde in 3 Runden, jedes Team spielt genau einmal gegen jedes andere. Bei 12 Spielern (6 Teams) mit Max. Runden = 3: Teilspielplan (3 von 5 Runden), jedes Team hat exakt 3 Spiele ohne Rückspiel.", "8 jogadores (4 duplas) em 2 quadras: todos contra todos em 3 rodadas, cada dupla enfrenta cada outra uma vez. Com 12 jogadores (6 duplas) e Máx. rodadas = 3: tabela parcial (3 de 5 rodadas), cada dupla faz exatamente 3 jogos sem revanche."),
        ],
        strength: [
          tx("Standard im Club-Alltag: eingespielte Doppel-Paare bleiben zusammen, klare Team-Tabelle.", "Padrão no dia a dia do clube: duplas entrosadas jogam juntas, classificação clara por dupla."),
          tx("Fester, transparenter Plan schon vor Runde 1. Funktioniert auch bei grossen Feldern dank fairem Teilspielplan.", "Tabela fixa e transparente antes da rodada 1. Funciona bem mesmo em torneios grandes graças à tabela parcial justa."),
        ],
        weakness: [
          tx("Keine Partner-Abwechslung: Wer mit einem Partner startet, bleibt bei ihm.", "Sem troca de parceiros: quem começa em uma dupla fica nela até o fim."),
          tx("Braucht idealerweise eine gerade Spielerzahl (bei ungerader Zahl pausiert 1 Einzelspieler).", "Idealmente precisa de número par de jogadores (com número ímpar, 1 jogador fica sem dupla)."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei ausgeglichenen Paaren sehr gut (z. B. wenn Stark + Schwach schon im Paar gemischt sind). Bei sehr ungleichen Paaren entstehen im festen Plan auch deutliche Spiele, weil nicht nach Rang nachsortiert wird.", "Diferença de nível: muito bom com duplas equilibradas (por exemplo, forte + iniciante já na mesma dupla). Com duplas muito desiguais, o plano fixo também gera jogos com placar elástico, pois não reordena pela tabela."),
      },
      single: {
        how: [
          tx("1. Einzelwertung mit festem Partner-Tausch vor dem Start: Jede Runde wechseln die Partner nach einem festen Plan, die erspielten Punkte zählen für jeden Spieler einzeln.", "1. Pontuação individual com troca fixa de parceiros antes do início: a cada rodada os parceiros mudam conforme o plano fixo, e os pontos valem para cada jogador."),
          tx("2. Bei genau 8 Spielern (2 Plätze) entspricht der 7-Runden-Plan mathematisch dem Prinzip von Super 8 (jeder genau 1× mit jedem anderen als Partner), jedoch ohne die strikte 8-Spieler-Sperre.", "2. Com exatamente 8 jogadores (2 quadras), o plano de 7 rodadas segue o mesmo princípio matemático do Super 8 (cada um exatamente 1× com cada outro como dupla), mas sem a trava rígida de 8 jogadores."),
          tx("3. Bei anderen Spielerzahlen (4, 6, 9, 10, 12 usw.) rotieren Pausen und Partner gleichmässig durch. Im Americano gibt es nie einen technischen Mexicano-Ausgleich in Klammern.", "3. Com outros números (4, 6, 9, 10, 12 etc.), pausas e parceiros giram de forma equilibrada. No Americano nunca existe compensação técnica entre parênteses como no Mexicano."),
        ],
        example: [
          tx("8 Spieler auf 2 Plätzen: 7 Runden, 28 verschiedene Partnerpaare, keine Wiederholung. Bei 6 Spielern auf 1 Platz pausieren pro Runde 2 Spieler im Wechsel und die 4 Aktiven tauschen die Partner.", "8 jogadores em 2 quadras: 7 rodadas, 28 duplas diferentes, sem repetição. Com 6 jogadores em 1 quadra, 2 descansam por rodada em rodízio e os 4 ativos trocam de parceiro."),
        ],
        strength: [
          tx("Maximale Geselligkeit: Jeder lernt möglichst viele Mitspieler als Partner kennen.", "Máxima integração: cada jogador atua com o maior número possível de parceiros."),
          tx("Kein Startpech wie im klassischen Mexicano, weil der Plan unabhängig von R1 feststeht.", "Sem má sorte inicial como no Mexicano clássico, pois o plano é fixo e independente da R1."),
        ],
        weakness: [
          tx("Reagiert nicht auf Spielstärke: Starke und Schwache treffen zufällig aufeinander.", "Não reage ao nível de jogo: fortes e iniciantes se cruzam conforme o plano fixo."),
          tx("Bei grossen Teilnehmerzahlen dauert eine vollständige Rotation sehr viele Runden.", "Com muitos jogadores, uma rotação completa exige muitas rodadas."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei kleinem Gefälle sehr gut (fast jedes Spiel ist knapp). Bei grossem Gefälle mittel, weil deutliche Ergebnisse vorkommen; dafür bleibt es fair für alle.", "Diferença de nível: com diferença pequena muito bom (quase todo jogo é equilibrado). Com diferença grande médio, pois ocorrem placares elásticos, mas continua justo para todos."),
      },
      mixed: {
        how: [
          tx("1. Die Spieler werden im Setup in zwei Töpfe eingeteilt: Topf A und Topf B (z. B. Frauen / Männer oder Stark / Einsteiger). Standard ist abwechselnd A/B, per Klick auf jedes Namenskärtchen änderbar.", "1. Os jogadores são divididos no setup em dois potes: Pote A e Pote B (por exemplo mulheres / homens ou fortes / iniciantes). O padrão alterna A/B e pode ser alterado clicando em cada jogador."),
          tx("2. In jeder Runde besteht jedes Team aus genau 1 Spieler aus Topf A + 1 Spieler aus Topf B. Die Partner wechseln nach festem Plan von Runde zu Runde.", "2. Em cada rodada, cada dupla tem exatamente 1 jogador do Pote A + 1 jogador do Pote B. Os parceiros giram conforme o plano fixo a cada rodada."),
          tx("3. Sind Topf A und Topf B ungleich gross, zeigt die App eine Warnung: Im grösseren Topf entstehen längere Pausen, weil immer gleich viele Spieler aus A und B gleichzeitig spielen.", "3. Se Pote A e Pote B tiverem tamanhos diferentes, o app avisa: no pote maior há pausas mais longas, pois sempre entram em quadra quantidades iguais de A e B."),
        ],
        example: [
          tx("8 Spieler (4 in Topf A, 4 in Topf B) auf 2 Plätzen: In R1 spielt A1+B1 vs. A2+B2 und A3+B3 vs. A4+B4. In R2 rückt Topf B weiter: A1+B2, A2+B3, A3+B4, A4+B1.", "8 jogadores (4 no Pote A, 4 no Pote B) em 2 quadras: na R1 jogam A1+B1 vs. A2+B2 e A3+B3 vs. A4+B4. Na R2 o Pote B gira: A1+B2, A2+B3, A3+B4, A4+B1."),
        ],
        strength: [
          tx("Perfekt für Mixed-Turniere (Frauen + Männer) oder zum Ausbalancieren von Stark + Einsteiger.", "Perfeito para torneios mistos (mulheres + homens) ou para equilibrar fortes + iniciantes."),
          tx("Partner-Abwechslung bleibt erhalten, und die Spiele sind deutlich ausgeglichener als beim freien Zufall.", "Mantém a troca de parceiros e deixa os jogos bem mais equilibrados do que no sorteio livre."),
        ],
        weakness: [
          tx("Erfordert eine A/B-Einteilung vor dem Start.", "Exige definir os potes A e B antes de iniciar."),
          tx("Bei ungleicher Topfgrösse pausieren Spieler im grösseren Topf häufiger.", "Com potes de tamanhos diferentes, jogadores do pote maior descansam mais vezes."),
        ],
        gap: tx("Spielstärke-Gefälle: Bei grossem Gefälle sehr gut, wenn Stark (Topf A) und Einsteiger (Topf B) gezielt getrennt werden. Bei kleinem Gefälle ideal für klassische Mixed-Runden.", "Diferença de nível: com diferença grande é muito bom quando fortes (Pote A) e iniciantes (Pote B) são separados. Com diferença pequena, ideal para torneios mistos clássicos."),
      },
    };
    const tab = amInfoTab;
    const box: CSSProperties = { marginTop: 12, marginBottom: 10, padding: "10px 12px", borderRadius: 12, border: "1.5px solid rgba(255, 155, 26, 0.7)", background: "rgba(7, 25, 71, 0.95)", minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" };
    const cmpRows: string[][] = [
      [tx("Partner-Format", "Formato das duplas"), tx("festes Paar", "dupla fixa"), tx("rotiert frei", "gira livre"), tx("1× A + 1× B", "1× A + 1× B")],
      [tx("Fester Plan vorab", "Plano fixo antes"), tx("ja (Berger)", "sim (Berger)"), tx("ja", "sim"), tx("ja", "sim")],
      [tx("Schutz vor Startpech", "Proteção má sorte"), tx("hoch", "alta"), tx("hoch", "alta"), tx("hoch", "alta")],
      [tx("Nachvollziehbarkeit", "Transparência"), tx("sehr hoch", "muito alta"), tx("sehr hoch", "muito alta"), tx("hoch", "alta")],
      [tx("Grosses Gefälle", "Diferença grande"), tx("mittel", "médio"), tx("mittel", "médio"), tx("sehr gut", "muito bom")],
      [tx("Kleines Gefälle", "Diferença pequena"), tx("sehr gut", "muito bom"), tx("sehr gut", "muito bom"), tx("gut", "bom")],
      [tx("Wann nutzen", "Quando usar"), tx("feste Teams", "duplas fixas"), tx("jeder mit jedem", "todos com todos"), tx("Mixed / 2 Niveaus", "misto / 2 níveis")],
    ];
    const badge = (v: string): CSSProperties => {
      const good = /sehr hoch|sehr gut|muito alta|muito bom|hoch|alta|gut|bom|ja|sim/.test(v);
      const bad = /gering|baixa|anfällig|sensível/.test(v);
      return { display: "inline-block", padding: "1px 6px", borderRadius: 999, fontSize: 11, fontWeight: 800, whiteSpace: "nowrap", color: good ? "#D8F028" : bad ? "#FF9B1A" : "#C9D8F5", background: good ? "rgba(216, 240, 40, 0.12)" : bad ? "rgba(247, 136, 18, 0.16)" : "rgba(201, 216, 245, 0.12)" };
    };
    return (
      <div data-am-info="1" role="dialog" aria-label={tx("Americano-Varianten erklärt", "Variantes Americano explicadas")} style={box}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ fontWeight: 900, fontSize: 14, color: "#FF9B1A" }}>{tx("Americano-Varianten erklärt", "Variantes Americano explicadas")}</div>
          <button type="button" data-am-info-close="1" onClick={() => setAmInfoOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 10, border: "1px solid rgba(255,255,255,0.22)", background: "transparent", color: "#FFFFFF", fontSize: 16, fontWeight: 900, cursor: "pointer" }}>×</button>
        </div>
        <div data-am-info-tabs="1" style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
          {[...AM_IDS, "compare" as const].map((a) => (
            <button key={a} type="button" data-am-info-tab={a} aria-pressed={tab === a} onClick={() => setAmInfoTab(a)} style={{ ...pillBtn(tab === a), padding: "5px 9px", fontSize: 11.5, minHeight: 30 }}>
              {a === "compare" ? tx("Vergleich", "Comparação") : amName(a)}
            </button>
          ))}
        </div>
        {tab !== "compare" ? (
          <div data-am-info-body={tab} style={{ marginTop: 4 }}>
            <div style={{ fontWeight: 900, fontSize: 14, marginTop: 6 }}>{amName(tab)}{amAlgo === tab ? " · " + tx("aktuell gewählt", "selecionada agora") : ""}</div>
            <H>{tx("Wie wird gepaart & gezählt?", "Como são formadas as duplas e pontos?")}</H>
            {details[tab].how.map((t, i) => <P key={i}>{t}</P>)}
            <H>{tx("Kurzbeispiel", "Exemplo rápido")}</H>
            {details[tab].example.map((t, i) => <P key={i}>{t}</P>)}
            <div data-am-strength="1" style={{ marginTop: 8, padding: "7px 9px", borderRadius: 10, border: "1.5px solid rgba(216, 240, 40, 0.6)", background: "rgba(216, 240, 40, 0.08)" }}>
              <div style={{ fontWeight: 900, color: "#D8F028", fontSize: 12.5, marginBottom: 3 }}>{tx("Stärken", "Pontos fortes")}</div>
              {details[tab].strength.map((t, i) => <div key={i} style={{ fontSize: 12, color: "#E5F0FF", lineHeight: 1.4 }}>{"• " + t}</div>)}
            </div>
            <div data-am-weakness="1" style={{ marginTop: 6, padding: "7px 9px", borderRadius: 10, border: "1.5px solid rgba(255, 155, 26, 0.7)", background: "rgba(247, 136, 18, 0.1)" }}>
              <div style={{ fontWeight: 900, color: "#FF9B1A", fontSize: 12.5, marginBottom: 3 }}>{tx("Schwächen", "Pontos fracos")}</div>
              {details[tab].weakness.map((t, i) => <div key={i} style={{ fontSize: 12, color: "#E5F0FF", lineHeight: 1.4 }}>{"• " + t}</div>)}
            </div>
            <div data-am-gap="1" style={{ marginTop: 6, fontSize: 12.5, color: "#C9D8F5", lineHeight: 1.45 }}>{details[tab].gap}</div>
          </div>
        ) : (
          <div data-am-compare="1" style={{ marginTop: 8, display: "grid", gap: 8 }}>
            {AM_IDS.map((a) => (
              <div key={a} data-am-compare-card={a} style={{ border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: "7px 9px", minWidth: 0 }}>
                <div style={{ fontWeight: 900, fontSize: 13, color: amAlgo === a ? "#D8F028" : "#FF9B1A", marginBottom: 4 }}>{amName(a)}</div>
                <div style={{ display: "grid", gap: 3 }}>
                  {cmpRows.map((r, ri) => (
                    <div key={ri} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12, minWidth: 0 }}>
                      <span style={{ color: "#C9D8F5", minWidth: 0 }}>{r[0]}</span>
                      <span style={badge(r[AM_IDS.indexOf(a) + 1])}>{r[AM_IDS.indexOf(a) + 1]}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <button type="button" data-am-info-close-bottom="1" onClick={() => setAmInfoOpen(false)} style={{ ...pillBtn(false), marginTop: 10, padding: "6px 14px", fontSize: 12.5 }}>
          {tx("Schliessen", "Fechar")}
        </button>
      </div>
    );
  };

  const renderAmSetup = () => {
    if (format !== "americano") return null;
    const teamsList = fixedTeamsOf(players);
    return (
      <div data-am-setup="1" style={{ marginTop: 12, marginBottom: 0, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Americano-Variante", "Variante Americano")}</div>
        {renderAmChips("setup")}
        {amAlgo === "team" && (
          <div data-am-team-panel="1" style={{ marginTop: 8, padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(247, 136, 18, 0.4)", background: "rgba(10, 31, 86, 0.65)", display: "grid", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "#C9D8F5", fontWeight: 700 }}>{tx("Max. Runden (optional)", "Máx. rodadas (opcional)")}</span>
              <input
                type="number"
                min={1}
                max={30}
                value={amMaxRounds}
                onChange={(e: ChangeEvent<HTMLInputElement>) => { setAmMaxRounds(e.target.value); noteChange(); }}
                placeholder={teamMeta.fullRounds > 0 ? String(teamMeta.fullRounds) : ""}
                aria-label={tx("Max. Runden", "Máx. rodadas")}
                data-am-max-rounds="1"
                style={{ width: 68, padding: "5px 8px", borderRadius: 8, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#071947", color: "#FFFFFF", fontSize: 13, fontWeight: 800, textAlign: "center" }}
              />
              {amMaxRounds && (
                <button type="button" onClick={() => { setAmMaxRounds(""); noteChange(); }} style={{ ...pillBtn(false), padding: "4px 8px", fontSize: 11.5, minHeight: 28 }}>
                  {tx("Alle", "Todas")}
                </button>
              )}
            </div>
            {teamMeta.teams >= 2 && (
              <div data-am-schedule-status="1" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12, fontWeight: 800, color: teamMeta.isPartial ? "#FF9B1A" : "#D8F028" }}>
                <span style={{ padding: "2px 8px", borderRadius: 999, border: teamMeta.isPartial ? "1px solid #FF9B1A" : "1px solid #D8F028", background: teamMeta.isPartial ? "rgba(247, 136, 18, 0.14)" : "rgba(216, 240, 40, 0.12)" }}>
                  {teamMeta.isPartial
                    ? tx("Teilspielplan: ", "Tabela parcial equilibrada: ") + teamMeta.plannedRounds + tx(" von ", " de ") + teamMeta.fullRounds + tx(" Runden", " rodadas")
                    : tx("Vollrunde: ", "Todos contra todos: ") + teamMeta.fullRounds + tx(" Runden", " rodadas")}
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "#C9D8F5" }}>
                  {teamMeta.isPartial
                    ? tx("Jedes Team gleich viele Spiele (max. Diff. 1), keine Rückspiele.", "Cada dupla com mesmo nº de jogos (dif. máx. 1), sem revanches.")
                    : tx("Alle ", "Todas as ") + teamMeta.teams + tx(" Teams spielen je 1× gegeneinander.", " duplas jogam 1× entre si.")}
                </span>
              </div>
            )}
            {teamMeta.oddExtra && (
              <div data-am-odd-warn="1" role="alert" style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A" }}>
                {"⚠ " + tx("Ungerade Spielerzahl: Feste Paare brauchen eine gerade Anzahl. ", "Número ímpar de jogadores: duplas fixas precisam de número par. ") + players[players.length - 1] + tx(" hat aktuell keinen Partner.", " está sem parceiro no momento.")}
              </div>
            )}
            {!groupsActive && teamsList.length > 0 && (
              <div data-am-teams-preview="1" style={{ fontSize: 11.5, color: "#C9D8F5", lineHeight: 1.45 }}>
                <strong style={{ color: "#FFFFFF" }}>{tx("Feste Paare (1+2, 3+4, …): ", "Duplas fixas (1+2, 3+4, …): ")}</strong>
                {teamsList.map((t, i) => "T" + (i + 1) + ": " + t[0] + " / " + t[1]).join(" · ")}
              </div>
            )}
          </div>
        )}
        {amAlgo === "mixed" && (
          <div data-am-mixed-panel="1" style={{ marginTop: 8, padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(247, 136, 18, 0.4)", background: "rgba(10, 31, 86, 0.65)", display: "grid", gap: 5 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#D8F028" }}>
              {tx("Topf A: ", "Pote A: ") + mixedCounts.a + " · " + tx("Topf B: ", "Pote B: ") + mixedCounts.b + " · " + tx("Klick auf A/B beim Spieler ändert den Topf", "Clique em A/B no jogador para trocar o pote")}
            </div>
            {(mixedCounts.a < 2 || mixedCounts.b < 2) && (
              <div data-am-mixed-min-warn="1" role="alert" style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A" }}>
                {"⚠ " + tx("Mindestens 2 Spieler pro Topf nötig.", "Pelo menos 2 jogadores por pote são necessários.")}
              </div>
            )}
            {mixedCounts.a >= 2 && mixedCounts.b >= 2 && mixedCounts.a !== mixedCounts.b && (
              <div data-am-mixed-uneven="1" role="alert" style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A" }}>
                {"⚠ " + tx("Ungleiche Töpfe: Im grösseren Topf gibt es längere Pausen.", "Potes desiguais: no pote maior há pausas mais longas.")}
              </div>
            )}
          </div>
        )}
        {renderAmInfo()}
      </div>
    );
  };

  const renderAmLive = () => {
    if (format !== "americano") return null;
    return (
      <div data-am-live="1" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(7, 25, 71, 0.6)", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A" }}>
            {tx("Americano-Variante", "Variante Americano") + ": " + amName(amAlgo)}
            {amAlgo === "team" && teamMeta.teams >= 2 && (
              <span style={{ color: teamMeta.isPartial ? "#FF9B1A" : "#D8F028", marginLeft: 8 }}>
                {"· " + (teamMeta.isPartial ? tx("Teilspielplan ", "Parcial ") + teamMeta.plannedRounds + "/" + teamMeta.fullRounds : tx("Vollrunde ", "Completa ") + teamMeta.fullRounds + tx(" Runden", " rodadas"))}
              </span>
            )}
          </div>
          {renderAmInfoButton("live")}
        </div>
        {renderAmInfo()}
      </div>
    );
  };

  function renderSystemStatus() {
    const warn = sysDemo === "warn";
    type SysRow = { key: string; label: string; stand: string; limit: string; pct: number };
    type SysCard = { key: string; title: string; rows: SysRow[]; reset: string; note: string; hint: string };
    const cards: SysCard[] = [
      {
        key: "d1-storage",
        title: tx("Cloudflare D1 Speicher (Datenbank)", "Cloudflare D1 Armazenamento (banco de dados)"),
        rows: [{ key: "size", label: tx("Datenbankgrösse", "Tamanho do banco"), stand: warn ? "410 MB" : "18 MB", limit: tx("500 MB pro DB", "500 MB por banco"), pct: warn ? 82 : 3.6 }],
        reset: tx("Kein Reset (dauerhaft, erst durch Löschen/Archivieren frei)", "Sem reset (permanente até excluir ou arquivar)"),
        note: tx("Account-Limit: 5 GB über alle Datenbanken.", "Limite da conta: 5 GB somando todos os bancos."),
        hint: tx("Alte Test-Turniere löschen oder Daten archivieren.", "Excluir torneios de teste antigos ou arquivar dados."),
      },
      {
        key: "d1-queries",
        title: tx("Cloudflare D1 Abfragen pro Tag", "Cloudflare D1 Consultas por dia"),
        rows: [
          { key: "reads", label: "rowsRead", stand: warn ? tx("4,3 Mio. Reads", "4,3 mi leituras") : tx("142.000 Reads", "142.000 leituras"), limit: tx("5 Mio. Reads / Tag", "5 mi leituras / dia"), pct: warn ? 86 : 2.8 },
          { key: "writes", label: "rowsWritten", stand: warn ? tx("72.000 Writes", "72.000 gravações") : tx("4.800 Writes", "4.800 gravações"), limit: tx("100.000 Writes / Tag", "100.000 gravações / dia"), pct: warn ? 72 : 4.8 },
        ],
        reset: getLocalDailyResetLabel(lang),
        note: tx("Seit Feb. 2025 hartes Limit: danach schlagen Abfragen bis zum Reset fehl.", "Desde fev. 2025 é um limite rígido: depois disso as consultas falham até o reset."),
        hint: tx("Häufige Auto-Refresh-Abfragen von Links und TV drosseln, alte Test-Turniere löschen.", "Reduzir as atualizações automáticas de links e TV, excluir torneios de teste antigos."),
      },
      {
        key: "workers",
        title: tx("Cloudflare Workers Requests / Tag", "Cloudflare Workers Requisições / dia"),
        rows: [{ key: "req", label: "Requests", stand: warn ? "68.000" : "6.400", limit: tx("100.000 Requests / Tag", "100.000 requisições / dia"), pct: warn ? 68 : 6.4 }],
        reset: getLocalDailyResetLabel(lang),
        note: tx("Statische Seiten auf Cloudflare Pages sind unbegrenzt.", "Páginas estáticas no Cloudflare Pages são ilimitadas."),
        hint: tx("Cache-Zeit erhöhen und Auto-Refresh-Intervalle verlängern.", "Aumentar o tempo de cache e os intervalos de atualização automática."),
      },
      {
        key: "cloudinary",
        title: tx("Cloudinary Free (Fotos, 25 Credits / 30 Tage)", "Cloudinary Free (fotos, 25 créditos / 30 dias)"),
        rows: [{ key: "credits", label: "Credits", stand: warn ? tx("19,5 Credits", "19,5 créditos") : tx("4,2 Credits", "4,2 créditos"), limit: tx("25 Credits / 30 Tage", "25 créditos / 30 dias"), pct: warn ? 78 : 16.8 }],
        reset: tx("Rollendes 30-Tage-Fenster (ältester Tag fällt täglich raus, kein fixer Monats-Reset)", "Janela móvel de 30 dias (o dia mais antigo sai todo dia, sem reset fixo mensal)"),
        note: warn
          ? tx("Aufgeteilt: Speicher 7,4 GB, Bandbreite 9,6 GB, Transformationen 2.500. Soft-Limit: Fotos fallen nicht sofort aus. Die automatische WebP-Komprimierung im Browser vor dem Upload hält den Credit-Verbrauch tief (~150 bis 250 KB pro Foto).", "Dividido: armazenamento 7,4 GB, banda 9,6 GB, transformações 2.500. Janela móvel de 30 dias, limite flexível: as fotos não param de funcionar de imediato. A compressão automática em WebP no navegador antes do envio mantém o consumo de créditos baixo (~150 a 250 KB por foto).")
          : tx("Aufgeteilt: Speicher 1,8 GB, Bandbreite 1,9 GB, Transformationen 500. Soft-Limit: Fotos fallen nicht sofort aus. Die automatische WebP-Komprimierung im Browser vor dem Upload hält den Credit-Verbrauch tief (~150 bis 250 KB pro Foto).", "Dividido: armazenamento 1,8 GB, banda 1,9 GB, transformações 500. Janela móvel de 30 dias, limite flexível: as fotos não param de funcionar de imediato. A compressão automática em WebP no navegador antes do envio mantém o consumo de créditos baixo (~150 a 250 KB por foto)."),
        hint: tx("Alte Fotos abgeschlossener Turniere löschen oder stärker komprimieren.", "Excluir fotos antigas de torneios encerrados ou comprimir mais."),
      },
    ];
    const level = (pct: number) => (pct < 60 ? "green" : pct <= 85 ? "orange" : "red");
    const col = { green: "#D8F028", orange: "#FF9B1A", red: "#FF5A5A" } as const;
    const bgc = { green: "rgba(216,240,40,0.14)", orange: "rgba(255,155,26,0.16)", red: "rgba(255,90,90,0.18)" } as const;
    const lvlName = (l: "green" | "orange" | "red") => (l === "green" ? tx("Grün", "Verde") : l === "orange" ? tx("Orange", "Laranja") : tx("Rot", "Vermelho"));
    const fmtPct = (pct: number) => (Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(".", ",")) + "%";
    return (
      <div
        data-sys-modal="1"
        data-sys-demo={sysDemo}
        role="dialog"
        aria-label={tx("Systemstatus / Limits", "Estado do sistema / Limites")}
        style={{ background: "#051338", border: "1.5px solid #FF9B1A", borderRadius: 14, padding: "12px 14px", marginBottom: 14, minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: "#FF9B1A" }}>{tx("Systemstatus / Limits", "Estado do sistema / Limites")}</div>
              <span data-sys-demo-badge="1" style={{ fontSize: 11, fontWeight: 800, padding: "1px 7px", borderRadius: 999, color: "#D8F028", background: "rgba(216, 240, 40, 0.14)" }}>
                {tx("Beispieldaten (Demo)", "Dados de exemplo (Demo)")}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 2 }}>
              {tx("Gratis-Limits von Cloudflare D1, Workers und Cloudinary, nur für Organisator und Super-Admin.", "Limites gratuitos do Cloudflare D1, Workers e Cloudinary, somente para organizador e Super-Admin.")}
            </div>
          </div>
          <button type="button" data-sys-close="1" onClick={() => setSysOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "6px 10px", fontSize: 13 }}>
            ✕
          </button>
        </div>
        <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
          {(["normal", "warn"] as const).map((d) => (
            <button key={d} type="button" data-sys-toggle={d} aria-pressed={sysDemo === d} onClick={() => setSysDemo(d)} style={{ ...pillBtn(sysDemo === d), padding: "5px 12px", fontSize: 12 }}>
              {d === "normal" ? "Normal" : tx("Warnung (Demo)", "Alerta (Demo)")}
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {cards.map((c) => {
            const worst = c.rows.reduce((a, r) => Math.max(a, r.pct), 0);
            const wl = level(worst);
            return (
              <div key={c.key} data-sys-card={c.key} data-sys-level={wl} style={{ background: "#0A1F56", border: "1px solid " + (wl === "green" ? "rgba(216, 240, 40, 0.35)" : col[wl]), borderRadius: 10, padding: "9px 11px", minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                  <div style={{ fontWeight: 800, fontSize: 12.5, color: "#FFFFFF" }}>{c.title}</div>
                  <span data-sys-pill={wl} style={{ fontSize: 11, fontWeight: 800, padding: "1px 8px", borderRadius: 999, color: col[wl], background: bgc[wl], whiteSpace: "nowrap" }}>
                    {"● " + lvlName(wl) + " · " + fmtPct(worst)}
                  </span>
                </div>
                <div style={{ display: "grid", gap: 6 }}>
                  {c.rows.map((r) => {
                    const l = level(r.pct);
                    return (
                      <div key={r.key} data-sys-row={r.key} data-sys-row-level={l} style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 12, color: "#E5F0FF", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700 }}>{r.label}</span>
                          <span style={{ fontWeight: 700, color: col[l] }}>{fmtPct(r.pct)}</span>
                        </div>
                        <div data-sys-fields="1" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "2px 10px", fontSize: 11.5, color: "#E5F0FF", marginTop: 2 }}>
                          <span data-sys-stand="1"><span style={{ color: "#C9D8F5", fontWeight: 700 }}>{tx("Stand: ", "Atual: ")}</span>{r.stand}</span>
                          <span data-sys-limit="1"><span style={{ color: "#C9D8F5", fontWeight: 700 }}>{tx("Limit: ", "Limite: ")}</span>{r.limit}</span>
                        </div>
                        <div data-sys-reset="1" style={{ fontSize: 11.5, color: "#E5F0FF", marginTop: 2, lineHeight: 1.35 }}>
                          <span style={{ color: "#C9D8F5", fontWeight: 700 }}>{tx("Reset: ", "Reset: ")}</span>{c.reset}
                        </div>
                        <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,0.12)", marginTop: 3, overflow: "hidden" }}>
                          <div style={{ width: Math.min(100, Math.max(2, r.pct)) + "%", height: "100%", background: col[l], borderRadius: 999 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 6, lineHeight: 1.4 }}>{c.note}</div>
                {wl !== "green" && (
                  <div data-sys-hint="1" style={{ fontSize: 11.5, fontWeight: 700, color: col[wl], marginTop: 4, lineHeight: 1.4 }}>
                    {tx("Empfehlung: ", "Recomendação: ") + c.hint}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div data-sys-footer="1" style={{ fontSize: 10.5, color: "#C9D8F5", marginTop: 9, lineHeight: 1.4 }}>
          {tx("Ampel: Grün unter 60 %, Orange 60 bis 85 %, Rot über 85 %", "Semáforo: verde abaixo de 60 %, laranja de 60 a 85 %, vermelho acima de 85 %")}
          <br />
          {tx("Stand: Cache 15 bis 60 Min. (spart Requests) · API-Tokens nur serverseitig im Worker", "Atualizado: cache de 15 a 60 min (economiza requisições) · tokens de API somente no servidor (Worker)")}
        </div>
      </div>
    );
  }

  function renderChangelogModal() {
    return (
      <div
        data-changelog-modal="1"
        role="dialog"
        aria-label={tx("Versionshistorie", "Histórico de versões")}
        style={{ background: "#051338", border: "1.5px solid #FF9B1A", borderRadius: 14, padding: "12px 14px", marginBottom: 14, minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 900, color: "#FF9B1A" }}>{tx("Versionshistorie", "Histórico de versões")}</div>
            <div style={{ fontSize: 11.5, color: "#C9D8F5" }}>
              {tx("Aktuell: Version ", "Atual: Versão ") + APP_VERSION + " (" + tx("Prototyp-Stand", "versão protótipo") + ")"}
            </div>
          </div>
          <button type="button" data-changelog-close="1" onClick={() => setChangelogOpen(false)} aria-label={tx("Schliessen", "Fechar")} style={{ ...pillBtn(false), padding: "6px 10px", fontSize: 13 }}>
            ✕
          </button>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {CHANGELOG_ENTRIES.map((e) => {
            const isFeat = e.kind === "feature";
            return (
              <div key={e.version} data-changelog-entry={e.version} data-changelog-kind={e.kind} style={{ background: "#0A1F56", border: isFeat ? "1px solid rgba(216, 240, 40, 0.4)" : "1px solid rgba(201, 216, 245, 0.22)", borderRadius: 10, padding: "9px 11px", minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 900, fontSize: 13, color: "#FFFFFF" }}>{"v" + e.version}</span>
                    <span style={{ fontSize: 11, fontWeight: 800, padding: "1px 7px", borderRadius: 999, color: isFeat ? "#D8F028" : "#C9D8F5", background: isFeat ? "rgba(216, 240, 40, 0.14)" : "rgba(201, 216, 245, 0.14)" }}>
                      {isFeat ? tx("Neue Funktion / Änderung", "Novidade / alteração") : tx("Technisches Update", "Atualização técnica")}
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: "#C9D8F5" }}>{e.date}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: 12.5, color: isFeat ? "#FF9B1A" : "#C9D8F5", marginBottom: 3 }}>
                  {tx(e.titleDe, e.titlePt)}
                </div>
                {isFeat ? (
                  <div style={{ display: "grid", gap: 2 }}>
                    {(lang === "de" ? e.itemsDe : e.itemsPt).map((it, idx) => (
                      <div key={idx} style={{ fontSize: 12, color: "#E5F0FF", lineHeight: 1.4 }}>{"• " + it}</div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: "#C9D8F5", lineHeight: 1.4 }}>
                    {tx(e.itemsDe[0], e.itemsPt[0])}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }


  const renderMatchCard = (m: MatchItem) => (
    <div key={m.id} className="pp-match" style={subtleCardStyle}>
      <div className="pp-court" data-court-header={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "nowrap", gap: 6, marginBottom: 8, minWidth: 0 }}>
        <span data-court-pill="1" title={courtLabel(m.court)} style={{ background: "#F78812", color: "#051338", fontWeight: 900, fontSize: 12, padding: "3px 10px", borderRadius: 999, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, flex: "0 1 auto" }}>
          {courtLabel(m.court).toUpperCase()}
        </span>
        {format === "mexicano" && mexAlgo === "rei" && m.court === (openCourtList[0] ?? 1) && (
          <span data-rei-badge="1" style={{ background: "rgba(216, 240, 40, 0.16)", border: "1px solid #D8F028", color: "#D8F028", fontWeight: 900, fontSize: 11, padding: "2px 8px", borderRadius: 999 }}>Rei</span>
        )}
        <span data-court-actions="1" style={{ display: "inline-flex", alignItems: "center", justifyContent: "flex-end", gap: 6, minWidth: 0, flex: "0 1 auto", flexWrap: "nowrap", whiteSpace: "nowrap", marginLeft: "auto" }}>
          {matchGroupOf(m) && (
            <span data-match-group={matchGroupOf(m) as string} style={{ background: "rgba(216, 240, 40, 0.16)", border: "1px solid #D8F028", color: "#D8F028", fontWeight: 900, fontSize: 11, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 130, minWidth: 0, flexShrink: 1 }} title={groupNameOf(matchGroupOf(m) as string)}>
              {shortGroupName(groupNameOf(matchGroupOf(m) as string))}
            </span>
          )}
          {scoresEditable && courtNames.length > 1 && phase === "live" && isOpenMatch(m) && isCurrentMatch(m) && !closedCourts.includes(m.court) && (
            <button type="button" data-court-move-btn={m.id} aria-label={tx("Platz wechseln", "Trocar quadra")} aria-expanded={courtMoveFor === m.id} onClick={() => setCourtMoveFor((cur) => (cur === m.id ? null : m.id))} title={tx("Platz wechseln", "Trocar quadra")} style={{ ...pillBtn(courtMoveFor === m.id), padding: "3px 9px", fontSize: 11, minHeight: 28, whiteSpace: "nowrap", flexShrink: 0 }}>
              {"⇄ " + tx("Platz", "Quadra")}
            </button>
          )}
          {renderStreamLink(m.court, false, true)}
        </span>
      </div>
      {renderCourtNotice(m)}
      <div className="pp-teams" style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8 }}>
        <div style={{ textAlign: "left" }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>{renderPlayerName(m.teamA[0])}</div>
          <div style={{ fontWeight: 800, fontSize: 14, color: "#C9D8F5" }}>{renderPlayerName(m.teamA[1])}</div>
        </div>
        {scoresEditable ? (
          <span style={{ color: "#FF9B1A", fontWeight: 900, fontSize: 13 }}>vs</span>
        ) : (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {renderTeamScore(m, "A")}
            <span style={{ color: "#C9D8F5", fontWeight: 900 }}>:</span>
            {renderTeamScore(m, "B")}
          </span>
        )}
        <div style={{ textAlign: "right" }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>{renderPlayerName(m.teamB[0])}</div>
          <div style={{ fontWeight: 800, fontSize: 14, color: "#C9D8F5" }}>{renderPlayerName(m.teamB[1])}</div>
        </div>
      </div>
      {scoresEditable && (
        <div className="pp-scorerow" style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 6, marginTop: 8 }}>
          <span style={{ display: "flex", justifyContent: "flex-start" }}>{renderTeamScore(m, "A")}</span>
          <button
            type="button"
            className="pp-swap"
            onClick={() => handleSwapScore(m.id)}
            aria-label={tx("Resultat tauschen", "Inverter placar")}
            title={tx("Resultat tauschen", "Inverter placar")}
            style={{ ...smallScoreBtn, borderRadius: 10, border: "1.5px solid #D8F028", color: "#D8F028", padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <svg data-swap-icon="1" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ display: "block" }}>
              <path d="M4 7h15" />
              <path d="M15.5 3.5 19 7l-3.5 3.5" />
              <path d="M20 17H5" />
              <path d="M8.5 13.5 5 17l3.5 3.5" />
            </svg>
          </button>
          <span style={{ display: "flex", justifyContent: "flex-end" }}>{renderTeamScore(m, "B")}</span>
        </div>
      )}
    </div>
  );

  const renderPreviewRow = (m: MatchItem) => (
    <div key={m.id} style={{ background: "rgba(10, 31, 86, 0.6)", borderRadius: 8, padding: "7px 10px", marginBottom: 5, fontSize: 13 }}>
      <span style={{ color: "#D8F028", fontWeight: 800, marginRight: 6 }}>{courtLabel(m.court)}</span>
      {renderStreamLink(m.court, true)} {renderPlayerName(m.teamA[0])} &amp; {renderPlayerName(m.teamA[1])} <span style={{ color: "#FF9B1A", fontWeight: 800 }}>vs</span> {renderPlayerName(m.teamB[0])} &amp; {renderPlayerName(m.teamB[1])}
    </div>
  );

  const renderGroupFilter = () =>
    groupsActive ? (
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {["Alle", ...selectedGroups].map((g) => (
          <button key={g} type="button" onClick={() => setGroupFilter(g)} style={{ ...pillBtn(groupFilter === g), padding: "5px 11px", fontSize: 12 }}>
            {g === "Alle" ? tx("Alle Gruppen", "Todos os grupos") : groupNameOf(g)}
          </button>
        ))}
      </div>
    ) : null;

  const matchGroupOf = (m: MatchItem): GroupName | null => {
    if (!groupsActive) return null;
    const g = playerGroups[m.teamA[0]];
    return g && selectedGroups.includes(g) ? g : selectedGroups[0];
  };

  const renderGroupTables = () => {
    const title = phase === "finished" ? tx("SCHLUSSTABELLEN", "CLASSIFICAÇÕES FINAIS") : phase === "upcoming" ? tx("TABELLEN (START)", "CLASSIFICAÇÕES (INÍCIO)") : tx("LIVE-TABELLEN", "CLASSIFICAÇÕES AO VIVO");
    const filter = selectedGroups.includes(groupTableFilter) ? groupTableFilter : "Alle";
    const shown = filter === "Alle" ? selectedGroups : [filter];
    return (
      <div className="pp-card pp-stand pp-grouptables" data-group-tables="1" style={cardStyle}>
        <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 6 }}>{title + " · " + tx("PRO GRUPPE", "POR GRUPO")}</div>
        <div data-group-pills="1" style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 8 }}>
          {["Alle", ...selectedGroups].map((g) => (
            <button key={g} type="button" data-group-pill={g} onClick={() => setGroupTableFilter(g)} aria-pressed={filter === g} style={{ ...pillBtn(filter === g), padding: "4px 10px", fontSize: 12 }}>
              {g === "Alle" ? tx("Alle", "Todos") : groupNameOf(g)}
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {shown.map((g) => {
            const members = players.filter((p) => groupOf(p) === g);
            const rows = (teamMode ? computeTeamStandings(members, matches) : computeStandings(members, matches, byePts)).map((r, i) => ({ ...r, rank: i + 1 }));
            const shownRows = phase === "upcoming" ? rows.map((r) => ({ ...r, points: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0, comp: 0 })) : rows;
            return (
              <div key={g} data-group-table={g} style={{ border: "1.5px solid rgba(247, 136, 18, 0.4)", borderRadius: 10, overflow: "hidden", minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, padding: "5px 8px", background: "rgba(247, 136, 18, 0.12)" }}>
                  <span data-group-table-title={g} style={{ fontWeight: 900, fontSize: 13, color: "#FF9B1A", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{shortGroupName(groupNameOf(g)) + (perGroupRounds && phase !== "upcoming" ? " · R" + groupRoundOf(g) : "")}</span>
                  <span style={{ flexShrink: 0, background: "#F78812", color: "#051338", fontWeight: 900, fontSize: 11, padding: "1px 8px", borderRadius: 999 }}>{members.length} {tx("Spieler", "jogadores")}</span>
                </div>
                <div className={"pp-gscroll" + (filter === "Alle" ? "" : " pp-gscroll-single")} data-group-scroll="1" style={{ overflowY: "auto", maxHeight: filter === "Alle" ? 150 : 420 }}>
                  <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: 13 }}>
                    <thead>
                      <tr style={{ color: "#C9D8F5", textAlign: "left" }}>
                        <th style={{ position: "sticky", top: 0, background: "#0A1F56", padding: "4px 6px", zIndex: 1 }}>#</th>
                        <th style={{ position: "sticky", top: 0, background: "#0A1F56", padding: "4px 6px", zIndex: 1 }}>{teamMode ? tx("Team", "Dupla") : tx("Spieler", "Jogador")}</th>
                        
                        <th style={{ position: "sticky", top: 0, background: "#0A1F56", padding: "4px 6px", textAlign: "right", zIndex: 1 }}>{unitLabel}</th>
                        <th style={{ position: "sticky", top: 0, background: "#0A1F56", padding: "4px 6px", textAlign: "right", zIndex: 1 }}>+/-</th>
                        {statHeads({ position: "sticky", top: 0, background: "#0A1F56", padding: "4px 6px", textAlign: "right", zIndex: 1 })}
                      </tr>
                    </thead>
                    <tbody>
                      {shownRows.map((row) => (
                        <tr key={row.player} style={{ background: phase !== "upcoming" && row.rank <= 3 ? "rgba(247, 136, 18, 0.1)" : "transparent" }}>
                          <td style={{ padding: "4px 6px", fontWeight: 800, color: row.rank === 1 && phase !== "upcoming" ? "#D8F028" : "#FF9B1A", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{row.rank}.</td>
                          <td style={{ padding: "4px 6px", fontWeight: 700, borderBottom: "1px solid rgba(255,255,255,0.08)", maxWidth: 104, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.player}</td>
                          
                          <td style={{ padding: "4px 6px", textAlign: "right", fontWeight: 900, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{renderPts(row)}</td>
                          <td style={{ padding: "4px 6px", textAlign: "right", color: "#C9D8F5", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{row.diff > 0 ? "+" + row.diff : row.diff}</td>
                          {statCells(row, { padding: "4px 6px", textAlign: "right", color: "#C9D8F5", borderBottom: "1px solid rgba(255,255,255,0.08)" })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
        {shown.some((g) => computeStandings(players.filter((p) => groupOf(p) === g), matches, byePts).some((r) => r.comp > 0)) &&
          renderCompLegend([{ rank: 0, player: "", points: 0, diff: 0, wins: 0, draws: 0, losses: 0, played: 0, comp: 1 }])}
      </div>
    );
  };

  const renderStandingsTable = () => groupsActive ? renderGroupTables() : (
    <div className="pp-card pp-stand" style={cardStyle}>
      <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 8 }}>
        {phase === "finished" ? tx("SCHLUSSTABELLE", "CLASSIFICAÇÃO FINAL") : phase === "upcoming" ? tx("TABELLE (START)", "CLASSIFICAÇÃO (INÍCIO)") : tx("LIVE-TABELLE", "CLASSIFICAÇÃO AO VIVO")}
      </div>
      {renderGroupFilter()}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ color: "#C9D8F5", borderBottom: "1px solid rgba(247, 136, 18, 0.4)", textAlign: "left" }}>
            <th style={{ padding: "6px" }}>#</th>
            <th style={{ padding: "6px" }}>{teamMode ? tx("Team", "Dupla") : tx("Spieler", "Jogador")}</th>
            
            <th style={{ padding: "6px", textAlign: "right" }}>{unitLabel}</th>
            <th style={{ padding: "6px", textAlign: "right" }}>+/-</th>
            {statHeads({ padding: "6px", textAlign: "right" })}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((row) => (
            <tr key={row.player} style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.08)", background: phase !== "upcoming" && row.rank <= 3 ? "rgba(247, 136, 18, 0.1)" : "transparent" }}>
              <td style={{ padding: "7px 6px", fontWeight: 800, color: row.rank === 1 && phase !== "upcoming" ? "#D8F028" : "#FF9B1A" }}>{row.rank}.</td>
              <td style={{ padding: "7px 6px", fontWeight: 700, maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.player}</td>
              
              <td style={{ padding: "7px 6px", textAlign: "right", fontWeight: 900 }}>{renderPts(row)}</td>
              <td style={{ padding: "7px 6px", textAlign: "right", color: "#C9D8F5" }}>{row.diff > 0 ? "+" + row.diff : row.diff}</td>
              {statCells(row, { padding: "7px 6px", textAlign: "right", color: "#C9D8F5" })}
            </tr>
          ))}
        </tbody>
      </table>
      {renderCompLegend(tableRows)}
    </div>
  );

  const renderRoundList = (rounds: Array<[number, MatchItem[]]>) => (
    <>
      {rounds.map(([roundNum, list]) => (
        <div key={roundNum} style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: "#D8F028", marginBottom: 4 }}>{tx("RUNDE", "RODADA")} {roundNum}{randomBadge(roundNum)}</div>
          {list.map((m) => (
            <div key={m.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, background: "#0A1F56", borderRadius: 8, padding: "7px 10px", marginBottom: 5, fontSize: 13 }}>
              <span>{courtLabel(m.court)}: {renderPlayerName(m.teamA[0])} &amp; {renderPlayerName(m.teamA[1])} vs. {renderPlayerName(m.teamB[0])} &amp; {renderPlayerName(m.teamB[1])}</span>
              <strong style={{ color: "#FF9B1A", whiteSpace: "nowrap" }}>{m.scoreA} : {m.scoreB}</strong>
            </div>
          ))}
        </div>
      ))}
    </>
  );


  const prioRelevant = selectedGroups.length >= 2 && courtNames.length > 1;
  const courtNameAt = (c: number): string => courtNames[c - 1] || "Quadra " + c;
  const prioListOf = (g: GroupName): number[] => (courtPrios[g] ?? []).filter((c) => c >= 1 && c <= courtNames.length);
  const autoCourtOf = (g: GroupName): number | null => {
    const chosen = prioListOf(g);
    for (let c = 1; c <= courtNames.length; c++) if (!chosen.includes(c)) return c;
    return null;
  };
  const setPrioSlot = (g: GroupName, slot: number, value: number) => {
    setCourtPrios((prev) => {
      const slots = Math.max(0, courtNames.length - 1);
      const list: number[] = [];
      for (let i = 0; i < slots; i++) list.push((prev[g] ?? [])[i] ?? 0);
      const old = list[slot] ?? 0;
      if (value > 0) {
        const other = list.findIndex((c, i) => c === value && i !== slot);
        if (other !== -1) list[other] = old; // swap to avoid duplicates within the group
      }
      list[slot] = value;
      return { ...prev, [g]: list };
    });
    noteChange();
  };

  const applyTemplate = (id: string) => {
    setSelectedTemplate(id);
    setTplDeleteAsk(false);
    setTplSaveOpen(false);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setFormat(t.format);
    setScoreUnit(t.scoreUnit);
    setScoreMode(t.scoreMode);
    setTargetValue(t.targetValue);
    setTargetInput(String(t.targetValue));
    const defs = t.groupDefs.map((d) => ({ ...d }));
    setGroupDefs(defs);
    const active = defs.filter((d) => d.active).map((d) => d.id);
    if (active.length > 0) {
      setPlayerGroups((prev) => {
        const out: Record<string, GroupName> = { ...prev };
        const counts: Record<string, number> = {};
        active.forEach((g) => (counts[g] = 0));
        players.forEach((p) => {
          if (out[p] && active.includes(out[p])) counts[out[p]] += 1;
        });
        players.forEach((p) => {
          if (!out[p] || !active.includes(out[p])) {
            let best = active[0];
            active.forEach((g) => {
              if (counts[g] < counts[best]) best = g;
            });
            out[p] = best;
            counts[best] += 1;
          }
        });
        return out;
      });
    }
    setCourtNames([...t.courtNames]);
    setCourtStreams([...t.courtStreams]);
    setCourtPrios(cleanPrios(t.courtPrios ?? {}, t.courtNames.length));
    setMinPlayers(t.minPlayers ?? "");
    setMaxPlayers(t.maxPlayers ?? "");
    if (t.id === "tpl-demo-2plus1") {
      setPlayers(DEMO_2PLUS1_PLAYERS.map(([n]) => n));
      const pg: Record<string, GroupName> = {};
      DEMO_2PLUS1_PLAYERS.forEach(([n, g]) => (pg[n] = g));
      setPlayerGroups(pg);
      setNewOnes([]);
    }
    setMoveFor(null);
    showToast(tx("Vorlage geladen: ", "Modelo carregado: ") + t.name + tx(" (Spieler unverändert)", " (jogadores inalterados)"));
  };

  const snapshotTemplate = (name: string, id: string): TournamentTemplate => ({
    id,
    name,
    format,
    scoreUnit,
    scoreMode,
    targetValue,
    groupDefs: groupDefs.map((d) => ({ ...d })),
    courtNames: [...courtNames],
    courtStreams: [...courtStreams],
    courtPrios: cleanPrios(courtPrios, courtNames.length),
    minPlayers,
    maxPlayers,
  });

  const saveTemplate = () => {
    const name = tplName.trim();
    if (!name) {
      showToast(tx("Bitte einen Namen für die Vorlage eingeben.", "Digite um nome para o modelo."));
      return;
    }
    const existing = templates.find((t) => t.name.toLowerCase() === name.toLowerCase());
    let next: TournamentTemplate[];
    let id: string;
    if (existing) {
      id = existing.id;
      next = templates.map((t) => (t.id === id ? snapshotTemplate(name, id) : t));
    } else {
      id = "tpl-" + Date.now().toString(36);
      next = [...templates, snapshotTemplate(name, id)];
    }
    persistTemplates(next);
    setSelectedTemplate(id);
    setTplSaveOpen(false);
    showToast((existing ? tx("Vorlage überschrieben: ", "Modelo substituído: ") : tx("Vorlage gespeichert: ", "Modelo salvo: ")) + name);
  };

  const deleteSelectedTemplate = () => {
    const t = templates.find((x) => x.id === selectedTemplate);
    if (!t) return;
    persistTemplates(templates.filter((x) => x.id !== t.id));
    setSelectedTemplate("");
    setTplDeleteAsk(false);
    showToast(tx("Vorlage gelöscht: ", "Modelo excluído: ") + t.name);
  };

  const renderTemplateBar = () => {
    const sel = templates.find((t) => t.id === selectedTemplate);
    const nameExists = tplName.trim() !== "" && templates.some((t) => t.name.toLowerCase() === tplName.trim().toLowerCase());
    const smallBtn = (active: boolean): CSSProperties => ({ ...pillBtn(active), padding: "7px 11px", fontSize: 12, whiteSpace: "nowrap", flexShrink: 0 });
    return (
      <div data-template-bar="1" style={{ marginBottom: 14, padding: "9px 10px", borderRadius: 12, border: "1.5px solid rgba(216, 240, 40, 0.45)", background: "rgba(7, 25, 71, 0.7)", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flexWrap: "wrap" }}>
          <select
            data-template-select="1"
            value={selectedTemplate}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => applyTemplate(e.target.value)}
            aria-label={tx("Vorlage wählen", "Escolher modelo")}
            style={{ flex: "1 1 100%", minWidth: 0, boxSizing: "border-box", padding: "8px 9px", borderRadius: 10, border: "1.5px solid #D8F028", background: "#071947", color: "#FFFFFF", fontSize: 13, fontWeight: 800 }}
          >
            <option value="">{tx("Vorlage wählen …", "Escolher modelo …")}</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <button
            type="button"
            data-template-save="1"
            onClick={() => {
              setTplSaveOpen((o) => !o);
              setTplDeleteAsk(false);
              setTplName(sel ? sel.name : "");
            }}
            aria-expanded={tplSaveOpen}
            style={smallBtn(tplSaveOpen)}
          >
            {"💾 " + tx("Speichern", "Salvar")}
          </button>
          {sel && (
            <button type="button" data-template-delete="1" onClick={() => { setTplDeleteAsk((o) => !o); setTplSaveOpen(false); }} style={{ ...smallBtn(false), border: "1.5px solid #FF9B1A", color: "#FF9B1A" }}>
              {"🗑 " + tx("Löschen", "Excluir")}
            </button>
          )}
        </div>
        {tplSaveOpen && (
          <div data-template-save-box="1" style={{ marginTop: 8, display: "grid", gap: 6 }}>
            <div style={{ display: "flex", gap: 6, minWidth: 0 }}>
              <input
                type="text"
                value={tplName}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setTplName(e.target.value)}
                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveTemplate();
                  }
                }}
                placeholder={tx("Name der Vorlage", "Nome do modelo")}
                aria-label={tx("Name der Vorlage", "Nome do modelo")}
                style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "8px 10px", borderRadius: 10, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#071947", color: "#FFFFFF", fontSize: 13 }}
              />
              <button type="button" data-template-save-confirm="1" onClick={saveTemplate} style={{ ...actionBtn, padding: "8px 12px", fontSize: 13, whiteSpace: "nowrap", flexShrink: 0 }}>
                {nameExists ? tx("Überschreiben", "Substituir") : tx("Speichern", "Salvar")}
              </button>
            </div>
            <div style={{ fontSize: 11, color: "#C9D8F5" }}>
              {nameExists
                ? tx("Dieser Name existiert schon: Speichern überschreibt die Vorlage.", "Esse nome já existe: salvar substitui o modelo.")
                : tx("Speichert alle Einstellungen ohne Spieler.", "Salva todas as configurações sem os jogadores.")}
            </div>
          </div>
        )}
        {tplDeleteAsk && sel && (
          <div data-template-delete-box="1" style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12 }}>
            <span>{tx("Vorlage «", "Excluir modelo «") + sel.name + tx("» löschen?", "»?")}</span>
            <button type="button" data-template-delete-confirm="1" onClick={deleteSelectedTemplate} style={{ ...smallBtn(false), background: "#F78812", color: "#051338" }}>{tx("Ja, löschen", "Sim, excluir")}</button>
            <button type="button" onClick={() => setTplDeleteAsk(false)} style={smallBtn(false)}>{tx("Abbrechen", "Cancelar")}</button>
          </div>
        )}
      </div>
    );
  };

  const renderCourtPriorities = () => {
    if (!prioRelevant) return null;
    const slots = courtNames.length - 1;
    return (
      <div data-court-priorities="1" style={{ marginBottom: 14, border: "1.5px solid rgba(247, 136, 18, 0.4)", borderRadius: 12, padding: "8px 10px", minWidth: 0 }}>
        <button type="button" data-prio-toggle="1" onClick={() => setPrioOpen((o) => !o)} aria-expanded={prioOpen} style={sectionToggleStyle}>
          <span style={{ color: "#FF9B1A", fontSize: 13 }}>{tx("Platz-Prioritäten pro Gruppe (optional)", "Prioridades de quadra por grupo (opcional)")}</span>
          <span style={{ color: "#D8F028" }}>{prioOpen ? "▲" : "▼"}</span>
        </button>
        {prioOpen && (
          <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
            <div style={{ fontSize: 11, color: "#C9D8F5", lineHeight: 1.4 }}>
              {tx("Hat eine Gruppe mehr Spiele, darf sie auf einen freien Prio-2-Platz einer Gruppe mit weniger Spielen ausweichen.", "Se um grupo tiver mais jogos, pode usar uma quadra de prioridade 2 livre de um grupo com menos jogos.")}
            </div>
            {selectedGroups.map((g) => {
              const list = prioListOf(g);
              const auto = autoCourtOf(g);
              return (
                <div key={g} data-prio-group={g} style={{ background: "#071947", borderRadius: 10, padding: "7px 8px", minWidth: 0 }}>
                  <div style={{ fontWeight: 900, fontSize: 13, color: "#FF9B1A", marginBottom: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{groupNameOf(g)}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", minWidth: 0 }}>
                    {Array.from({ length: slots }, (_, slot) => (
                      <label key={slot} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 800, minWidth: 0 }}>
                        {"Prio " + (slot + 1)}
                        <select
                          data-prio-select={g + "-" + (slot + 1)}
                          value={list[slot] ?? 0}
                          onChange={(e: ChangeEvent<HTMLSelectElement>) => setPrioSlot(g, slot, Number(e.target.value))}
                          aria-label={groupNameOf(g) + " Prio " + (slot + 1)}
                          style={{ maxWidth: 130, minWidth: 0, padding: "6px 6px", borderRadius: 8, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#0A1F56", color: "#FFFFFF", fontSize: 12, fontWeight: 700 }}
                        >
                          <option value={0}>{tx("keine", "nenhuma")}</option>
                          {courtNames.map((_, ci) => (
                            <option key={ci} value={ci + 1}>{courtNameAt(ci + 1)}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <span data-prio-auto={g} style={{ fontSize: 11, color: "#C9D8F5", fontWeight: 700 }}>
                      {"Prio " + courtNames.length + ": " + tx("automatisch", "automática") + (list.length >= slots && auto !== null ? " (" + courtNameAt(auto) + ")" : "")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const sectionToggleStyle: CSSProperties = {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    background: "transparent",
    border: "none",
    color: "#FFFFFF",
    cursor: "pointer",
    padding: 0,
    textAlign: "left",
    fontSize: 15,
    fontWeight: 900,
    fontStyle: "italic",
  };

  const renderCourtsSection = () => (
    <div style={cardStyle}>
      <button type="button" onClick={() => setCourtsOpen((o) => !o)} aria-expanded={courtsOpen} style={sectionToggleStyle}>
        <span style={{ color: "#FF9B1A" }}>{tx("PLÄTZE & LIVESTREAM", "QUADRAS E TRANSMISSÃO")} ({courtNames.length})</span>
        <span style={{ color: "#D8F028" }}>{courtsOpen ? "▲" : "▼"}</span>
      </button>
      {courtsOpen && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          {courtNames.map((name, i) => {
            const link = (courtStreams[i] ?? "").trim();
            const invalid = link.length > 0 && !isHttpsUrl(link);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: "#0A1F56", borderRadius: 10, padding: "8px 10px" }}>
                <span style={{ fontWeight: 800, fontSize: 13, minWidth: 90 }}>{name || "Quadra " + (i + 1)}</span>
                {isOrg ? (
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <input
                      type="url"
                      inputMode="url"
                      value={courtStreams[i] ?? ""}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => handleCourtStream(i, e.target.value)}
                      placeholder={tx("Livestream-Link (optional, https://)", "Link da transmissão (opcional, https://)")}
                      aria-label={tx("Livestream-Link für ", "Link da transmissão da ") + (name || "Quadra " + (i + 1))}
                      style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 10, border: invalid ? "1.5px solid #FDA4AF" : "1.5px solid rgba(216, 240, 40, 0.45)", background: "#071947", color: "#FFFFFF", fontSize: 13 }}
                    />
                    {invalid && <div style={{ fontSize: 11, color: "#FDA4AF", marginTop: 3 }}>{tx("Nur https://-Links werden angezeigt.", "Somente links https:// são exibidos.")}</div>}
                  </div>
                ) : (
                  <span style={{ marginLeft: "auto" }}>{renderStreamLink(i + 1) ?? <span style={{ fontSize: 12, color: "#C9D8F5" }}>{tx("kein Livestream", "sem transmissão")}</span>}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderLateAdd = (target: "setup" | "late") => (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          type="text"
          value={latePlayer}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setLatePlayer(e.target.value)}
          onKeyDown={handleLateKeyDown}
          placeholder={tx("Name des neuen Spielers", "Nome do novo jogador")}
          aria-label={tx("Name des neuen Spielers", "Nome do novo jogador")}
          style={{ flex: 1, minWidth: 150, padding: "10px 12px", borderRadius: 10, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#071947", color: "#FFFFFF", fontSize: 14 }}
        />
        {groupsActive && (
          <select
            value={selectedGroups.includes(lateGroup) ? lateGroup : selectedGroups[0]}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => setLateGroup(e.target.value as GroupName)}
            aria-label={tx("Gruppe des neuen Spielers", "Grupo do novo jogador")}
            style={{ padding: "10px 12px", borderRadius: 10, border: "1.5px solid rgba(216, 240, 40, 0.6)", background: "#071947", color: "#D8F028", fontSize: 13, fontWeight: 700 }}
          >
            {selectedGroups.map((g) => (
              <option key={g} value={g}>{groupNameOf(g)}</option>
            ))}
          </select>
        )}
        <button type="button" onClick={handleAddLatePlayer} disabled={maxReached || (super8On && target === "late")} style={{ ...actionBtn, whiteSpace: "nowrap", flexShrink: 0, opacity: maxReached || (super8On && target === "late") ? 0.45 : 1, cursor: maxReached || (super8On && target === "late") ? "not-allowed" : "pointer" }}>{tx("+ Hinzufügen", "+ Adicionar")}</button>
        <button type="button" onClick={() => openScan(target)} style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028" }}>
          {"📷 " + tx("Screenshot / Foto", "Print / foto")}
        </button>
      </div>
      {maxLimit !== null && (
        <div style={{ fontSize: 12, fontWeight: 700, color: maxReached ? "#FF9B1A" : "#C9D8F5", marginTop: 6 }}>
          {tx("Spieler: ", "Jogadores: ") + playerCountLabel + (maxReached ? " · " + maxReachedMsg : "")}
        </div>
      )}
      {super8On && target === "late" && <div data-super8-late="1" role="alert" style={{ fontSize: 12, fontWeight: 800, color: "#FF9B1A", marginTop: 6 }}>{tx("Nachzügler sind bei Super 8 gesperrt: ", "Inscrições tardias bloqueadas no Super 8: ") + super8Msg}</div>}
      {scanTarget === target && renderScanPanel()}
    </div>
  );

  const renderCoSection = () => (
    <div>
      <button
        type="button"
        onClick={() => setCoOpen((o) => !o)}
        aria-expanded={coOpen}
        style={{ ...sectionToggleStyle, background: "rgba(5, 19, 56, 0.86)", border: "1.5px solid rgba(247, 136, 18, 0.35)", borderRadius: 14, padding: "12px 14px", marginBottom: coOpen ? 8 : 14 }}
      >
        <span style={{ color: "#FF9B1A" }}>{tx("WEITERE ORGANISATOREN", "OUTROS ORGANIZADORES")} ({coOrganizers.filter((c) => c.role === "co").length})</span>
        <span style={{ color: "#D8F028" }}>{coOpen ? "▲" : "▼"}</span>
      </button>
      {coOpen && renderCoOrganizers()}
    </div>
  );


  // ---- v0.9.9 app pages & menu current tournament ----
  const menuTournaments: MenuTournament[] = (() => {
    const mainStatus: MenuTournamentStatus = phase === "finished" ? "done" : phase === "live" ? "running" : "open";
    const list: MenuTournament[] = [
      { id: "t1", title: titleLabel(title), date: startDate, status: mainStatus, completedAt: phase === "finished" ? startDate : undefined, format: format === "americano" ? "Americano" : "Mexicano" },
    ];
    for (const h of MENU_DEMO_PAST) if (!list.some((x) => x.id === h.id)) list.push(h);
    return list;
  })();
  const menuCurrent = getMenuCurrentTournament(menuTournaments, new Date());
  const menuCurrentBadge = (k: MenuCurrentKind): string =>
    k === "running" ? tx("Aktuell · Läuft", "Atual · Em andamento") : k === "open" ? tx("Aktuell · Anmeldung offen", "Atual · Inscrições abertas") : tx("Kürzlich abgeschlossen", "Encerrado recentemente");
  const fmtMenuDate = (iso: string): string => { const p = iso.split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : iso; };

  const openAppPage = (p: AppPage, back: AppPage) => {
    setAppPageBack(back);
    setAppPage(p);
    setMenuOpen(false);
  };
  const leaveAppPage = () => {
    setAppPage(null);
    setMenuOpen(false);
  };

  const renderMenuCurrent = () =>
    menuCurrent ? (
      <button
        type="button"
        data-menu-current="1"
        data-menu-current-kind={menuCurrent.kind}
        aria-current={!appPage && view !== "tv" && (view === "live" || view === "public") ? "page" : undefined}
        onClick={() => { setAppPage(null); setView("live"); setMenuOpen(false); }}
        style={{ textAlign: "left", background: "linear-gradient(135deg, rgba(247,136,18,0.28), rgba(10,31,86,0.9))", border: "1.5px solid #FF9B1A", borderRadius: 10, padding: "10px 12px", color: "#FFFFFF", cursor: "pointer", minWidth: 0 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 3 }}>
          <span style={{ fontSize: 10.5, fontWeight: 900, padding: "1px 8px", borderRadius: 999, background: menuCurrent.kind === "recent" ? "rgba(201,216,245,0.18)" : "#D8F028", color: menuCurrent.kind === "recent" ? "#E5F0FF" : "#051338" }}>
            {menuCurrentBadge(menuCurrent.kind)}
          </span>
        </div>
        <div style={{ fontWeight: 800, fontSize: 14 }}>{menuCurrent.tournament.title}</div>
        <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{fmtMenuDate(menuCurrent.tournament.date) + " · " + menuCurrent.tournament.format + " · " + tx("Turnier öffnen", "Abrir torneio") + " ›"}</div>
      </button>
    ) : null;

  // ---- v0.9.11 TV mode tied to the current tournament ----
  const viewingCurrentTournament = !!menuCurrent && !activeIsTest && menuCurrent.tournament.title === titleLabel(title);
  const openTvMode = () => {
    setAppPage(null);
    setView("tv");
    setMenuOpen(false);
  };
  const renderMenuTv = () =>
    menuCurrent ? (
      <button
        type="button"
        data-menu-tv="1"
        aria-current={!appPage && view === "tv" ? "page" : undefined}
        onClick={openTvMode}
        style={{
          textAlign: "left",
          background: !appPage && view === "tv" ? "rgba(247, 136, 18, 0.22)" : "rgba(10, 31, 86, 0.8)",
          border: !appPage && view === "tv" ? "1.5px solid #FF9B1A" : "1px solid rgba(247, 136, 18, 0.35)",
          borderRadius: 10,
          padding: "10px 12px",
          color: "#FFFFFF",
          cursor: "pointer",
        }}
      >
        <div style={{ fontWeight: 800, fontSize: 14, display: "flex", alignItems: "center", gap: 7 }}>
          <svg data-tv-icon="1" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#D8F028" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ display: "block", flexShrink: 0 }}>
            <rect x="2.5" y="5" width="19" height="13" rx="2" />
            <path d="M8.5 21h7" />
          </svg>
          <span>{tx("TV-Modus", "Modo TV")}</span>
        </div>
        <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{tx("Vollbild für Club-Monitor oder Beamer", "Tela cheia para monitor ou projetor do clube")}</div>
      </button>
    ) : null;
  const renderTournamentTvButton = () =>
    viewingCurrentTournament ? (
      <button
        type="button"
        data-tournament-tv="1"
        onClick={openTvMode}
        aria-label={tx("TV-Modus öffnen", "Abrir modo TV")}
        title={tx("TV-Modus öffnen", "Abrir modo TV")}
        style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "rgba(10, 31, 86, 0.8)", border: "1.5px solid #FF9B1A", color: "#FFFFFF", fontWeight: 800, fontSize: 12, borderRadius: 999, padding: "4px 10px", minHeight: 28, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}
      >
        <svg data-tv-icon="1" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#D8F028" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ display: "block" }}>
          <rect x="2.5" y="5" width="19" height="13" rx="2" />
          <path d="M8.5 21h7" />
        </svg>
        <span>{tx("TV-Modus", "Modo TV")}</span>
      </button>
    ) : null;

  // ---- v0.9.11 spectator player filter ----
  const foldName = (v: string): string => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const viewerFilterOn = role === "viewer" && view !== "tv" && foldName(viewerFilter).length > 0;
  const viewerFilterMatches = (name: string): boolean => viewerFilterOn && foldName(name).includes(foldName(viewerFilter));
  const matchHasFilteredPlayer = (m: MatchItem): boolean =>
    !viewerFilterOn || [m.teamA[0], m.teamA[1], m.teamB[0], m.teamB[1]].some((n) => viewerFilterMatches(n));
  const renderPlayerName = (name: string) => {
    if (role !== "viewer" || view === "tv") return <>{name}</>;
    const hit = viewerFilterMatches(name);
    return (
      <span
        data-player-name={name}
        data-player-hit={hit ? "1" : undefined}
        role="button"
        tabIndex={0}
        title={tx("Nur Spiele von ", "Mostrar apenas jogos de ") + name}
        onClick={() => setViewerFilter(name)}
        onKeyDown={(e: KeyboardEvent<HTMLSpanElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setViewerFilter(name); } }}
        style={{ cursor: "pointer", color: hit ? "#D8F028" : undefined, textDecoration: hit ? "underline" : undefined, textDecorationColor: hit ? "#FF9B1A" : undefined, textUnderlineOffset: 2 }}
      >
        {name}
      </span>
    );
  };
  const renderViewerFilterEmpty = (section: string) => (
    <div data-viewer-filter-empty={section} style={{ fontSize: 12.5, color: "#C9D8F5", fontStyle: "italic", padding: "8px 4px" }}>
      {tx("Keine Spiele für «", "Sem jogos para «") + viewerFilter.trim() + "»"}
    </div>
  );

  const renderMenuVersionLink = () => (
    <div data-menu-version="1" style={{ borderTop: "1px solid rgba(255, 255, 255, 0.12)", marginTop: 2, padding: "4px 4px 0", fontSize: 11.5, fontWeight: 700, color: "#C9D8F5", letterSpacing: 0.3, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <button
        type="button"
        data-menu-version-link="1"
        onClick={() => openAppPage("versions", null)}
        aria-label={tx("Version ", "Versão ") + APP_VERSION + tx(", Versionshistorie öffnen", ", abrir histórico de versões")}
        title={tx("Versionshistorie öffnen", "Abrir histórico de versões")}
        style={{ background: "transparent", border: "none", padding: "4px 4px", color: "#E5F0FF", fontSize: 12, fontWeight: 800, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}
      >
        {tx("Version ", "Versão ") + APP_VERSION + " ›"}
      </button>
      <span style={{ opacity: 0.8 }}>{tx("Prototyp", "Protótipo")}</span>
    </div>
  );

  const renderAppBackBar = (label: string, onBack: () => void) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
      <button type="button" data-app-back="1" onClick={onBack} style={{ ...pillBtn(false), padding: "6px 12px", fontSize: 12.5 }}>
        {"← " + label}
      </button>
    </div>
  );

  const freedPhotos = managedInitial.flatMap((t) => t.photos).filter((p) => !managedTournaments.some((t) => t.photos.some((q) => q.id === p.id)));
  const freedKb = freedPhotos.reduce((a, p) => a + p.kb, 0);
  const freedMb = freedKb / 1024;

  function renderSystemPage() {
    const warn = sysDemo === "warn";
    const cs = cacheSettings;
    const refreshFactor = cs.refresh === 0 ? 0.25 : 15 / cs.refresh;
    const cacheFactor = cs.cache <= 10 ? 1.25 : cs.cache <= 30 ? 1 : cs.cache <= 120 ? 0.7 : 0.5;
    const compressFactor = cs.compress ? 1 : 1.1;
    const debFactor = cs.debounce === 0 ? 1.3 : cs.debounce === 1 ? 1 : 0.8;
    const archiveFactor = archivedIds.length ? Math.max(0.4, 1 - archivedIds.length * 0.12) : 1;
    const baseReads = warn ? 86 : 2.8;
    const baseWrites = warn ? 72 : 4.8;
    const baseReq = warn ? 68 : 6.4;
    const baseSize = warn ? 82 : 3.6;
    const baseCloud = warn ? 78 : 16.8;
    const readsPct = Math.min(100, baseReads * refreshFactor * cacheFactor * compressFactor);
    const writesPct = Math.min(100, baseWrites * debFactor);
    const reqPct = Math.min(100, baseReq * refreshFactor * cacheFactor);
    const sizePct = Math.min(100, baseSize * archiveFactor);
    const cloudPct = Math.max(0, baseCloud - freedMb * (warn ? 2.2 : 0.6));
    const num = (n: number, digits = 1) => n.toFixed(digits).replace(".", ",");
    type SysRow = { key: string; label: string; stand: string; limit: string; pct: number };
    type SysAction = { label: string; page: AppPage; focus: string };
    type SysCard = { key: string; title: string; rows: SysRow[]; reset: string; note: string; hint: string; actions: SysAction[] };
    const readsStand = (warn ? num((4.3 * readsPct) / baseReads, 1) + tx(" Mio. Reads", " mi leituras") : Math.round((142000 * readsPct) / baseReads).toLocaleString("de-DE") + " Reads") + "";
    const cards: SysCard[] = [
      {
        key: "d1-storage",
        title: tx("Cloudflare D1 Speicher (Datenbank)", "Cloudflare D1 Armazenamento (banco de dados)"),
        rows: [{ key: "size", label: tx("Datenbankgrösse", "Tamanho do banco"), stand: num(((warn ? 410 : 18) * sizePct) / baseSize, 0) + " MB", limit: tx("500 MB pro DB", "500 MB por banco"), pct: sizePct }],
        reset: tx("Kein Reset (dauerhaft, erst durch Löschen/Archivieren frei)", "Sem reset (permanente até excluir ou arquivar)"),
        note: tx("Account-Limit: 5 GB über alle Datenbanken.", "Limite da conta: 5 GB somando todos os bancos.") + (archivedIds.length ? " " + tx("Archiviert: ", "Arquivados: ") + archivedIds.length + tx(" Turnier(e).", " torneio(s).") : ""),
        hint: tx("Ältere Turnierdaten archivieren oder Detaildaten bereinigen.", "Arquivar dados de torneios antigos ou limpar dados detalhados."),
        actions: [{ label: tx("Turnierdaten prüfen →", "Verificar dados dos torneios →"), page: "cache", focus: "archive" }],
      },
      {
        key: "d1-queries",
        title: tx("Cloudflare D1 Abfragen pro Tag", "Cloudflare D1 Consultas por dia"),
        rows: [
          { key: "reads", label: "rowsRead", stand: readsStand, limit: tx("5 Mio. Reads / Tag", "5 mi leituras / dia"), pct: readsPct },
          { key: "writes", label: "rowsWritten", stand: Math.round(((warn ? 72000 : 4800) * writesPct) / baseWrites).toLocaleString("de-DE") + tx(" Writes", " gravações"), limit: tx("100.000 Writes / Tag", "100.000 gravações / dia"), pct: writesPct },
        ],
        reset: getLocalDailyResetLabel(lang),
        note: tx("Seit Feb. 2025 hartes Limit: danach schlagen Abfragen bis zum Reset fehl.", "Desde fev. 2025 é um limite rígido: depois disso as consultas falham até o reset."),
        hint: tx("Aktualisierungsintervall der Zuschauer verlängern und Autosave-Takt anpassen.", "Aumentar o intervalo de atualização dos espectadores e ajustar o salvamento automático."),
        actions: [
          { label: tx("Cache & Aktualisierung (Reads) →", "Cache e atualização (leituras) →"), page: "cache", focus: "reads" },
          { label: tx("Cache & Aktualisierung (Writes) →", "Cache e atualização (gravações) →"), page: "cache", focus: "writes" },
        ],
      },
      {
        key: "workers",
        title: tx("Cloudflare Workers Requests / Tag", "Cloudflare Workers Requisições / dia"),
        rows: [{ key: "req", label: "Requests", stand: Math.round(((warn ? 68000 : 6400) * reqPct) / baseReq).toLocaleString("de-DE"), limit: tx("100.000 Requests / Tag", "100.000 requisições / dia"), pct: reqPct }],
        reset: getLocalDailyResetLabel(lang),
        note: tx("Statische Seiten auf Cloudflare Pages sind unbegrenzt.", "Páginas estáticas no Cloudflare Pages são ilimitadas."),
        hint: tx("Cache-Dauer erhöhen und Auto-Refresh-Intervalle verlängern.", "Aumentar a duração do cache e os intervalos de atualização automática."),
        actions: [{ label: tx("Cache & Aktualisierung →", "Cache e atualização →"), page: "cache", focus: "polling" }],
      },
      {
        key: "cloudinary",
        title: tx("Cloudinary Free (Fotos, 25 Credits / 30 Tage)", "Cloudinary Free (fotos, 25 créditos / 30 dias)"),
        rows: [{ key: "credits", label: "Credits", stand: num((cloudPct / 100) * 25) + " Credits", limit: tx("25 Credits / 30 Tage", "25 créditos / 30 dias"), pct: cloudPct }],
        reset: tx("Rollendes 30-Tage-Fenster (ältester Tag fällt täglich raus, kein fixer Monats-Reset)", "Janela móvel de 30 dias (o dia mais antigo sai todo dia, sem reset fixo mensal)"),
        note: tx("Soft-Limit: Fotos fallen nicht sofort aus. Die automatische WebP-Komprimierung im Browser vor dem Upload hält den Credit-Verbrauch tief (~150 bis 250 KB pro Foto).", "Limite flexível: as fotos não param de funcionar de imediato. A compressão automática em WebP no navegador antes do envio mantém o consumo de créditos baixo (~150 a 250 KB por foto)."),
        hint: tx("Alte Fotos abgeschlossener Turniere löschen oder stärker komprimieren.", "Excluir fotos antigas de torneios encerrados ou comprimir mais."),
        actions: [{ label: tx("Fotos verwalten →", "Gerenciar fotos →"), page: "photos", focus: "" }],
      },
    ];
    const level = (pct: number) => (pct < 60 ? "green" : pct <= 85 ? "orange" : "red");
    const col = { green: "#D8F028", orange: "#FF9B1A", red: "#FF5A5A" } as const;
    const bgc = { green: "rgba(216,240,40,0.14)", orange: "rgba(255,155,26,0.16)", red: "rgba(255,90,90,0.18)" } as const;
    const lvlName = (l: "green" | "orange" | "red") => (l === "green" ? tx("Grün", "Verde") : l === "orange" ? tx("Orange", "Laranja") : tx("Rot", "Vermelho"));
    const fmtPct = (pct: number) => (pct >= 10 ? String(Math.round(pct)) : pct.toFixed(1).replace(".", ",")) + "%";
    return (
      <div data-app-page="system" style={{ minWidth: 0 }}>
        {renderAppBackBar(tx("Zurück zum Turnier", "Voltar ao torneio"), leaveAppPage)}
        <div data-sys-page="1" data-sys-demo={sysDemo} style={{ ...cardStyle, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>{tx("SYSTEMSTATUS / LIMITS", "ESTADO DO SISTEMA / LIMITES")}</div>
            <span data-sys-demo-badge="1" style={{ fontSize: 11, fontWeight: 800, padding: "1px 7px", borderRadius: 999, color: "#D8F028", background: "rgba(216, 240, 40, 0.14)" }}>{tx("Beispieldaten (Demo)", "Dados de exemplo (Demo)")}</span>
          </div>
          <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 3, marginBottom: 10 }}>
            {tx("Gilt für die ganze App über alle Turniere, nicht nur für ein einzelnes Turnier. Nur für Organisator und Super-Admin.", "Vale para o app inteiro, todos os torneios, não apenas um torneio. Somente para organizador e Super-Admin.")}
          </div>
          {freedPhotos.length > 0 && (
            <div data-freed-banner="1" style={{ fontSize: 12, fontWeight: 800, color: "#D8F028", background: "rgba(216,240,40,0.12)", border: "1px solid #D8F028", borderRadius: 10, padding: "7px 10px", marginBottom: 10 }}>
              {freedPhotos.length + tx(" Fotos (", " fotos (") + num(freedMb, 2) + tx(" MB) freigegeben · geschätzter Verbrauch angepasst", " MB) liberados · consumo estimado ajustado")}
            </div>
          )}
          <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
            {(["normal", "warn"] as const).map((d) => (
              <button key={d} type="button" data-sys-toggle={d} aria-pressed={sysDemo === d} onClick={() => setSysDemo(d)} style={{ ...pillBtn(sysDemo === d), padding: "5px 12px", fontSize: 12 }}>
                {d === "normal" ? "Normal" : tx("Warnung (Demo)", "Alerta (Demo)")}
              </button>
            ))}
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {cards.map((c) => {
              const worst = c.rows.reduce((a, r) => Math.max(a, r.pct), 0);
              const wl = level(worst);
              return (
                <div key={c.key} data-sys-card={c.key} data-sys-level={wl} style={{ background: "#0A1F56", border: "1px solid " + (wl === "green" ? "rgba(216, 240, 40, 0.35)" : col[wl]), borderRadius: 10, padding: "9px 11px", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                    <div style={{ fontWeight: 800, fontSize: 12.5, color: "#FFFFFF" }}>{c.title}</div>
                    <span data-sys-pill={wl} style={{ fontSize: 11, fontWeight: 800, padding: "1px 8px", borderRadius: 999, color: col[wl], background: bgc[wl], whiteSpace: "nowrap" }}>{"● " + lvlName(wl) + " · " + fmtPct(worst)}</span>
                  </div>
                  <div style={{ display: "grid", gap: 6 }}>
                    {c.rows.map((r) => {
                      const l = level(r.pct);
                      return (
                        <div key={r.key} data-sys-row={r.key} data-sys-row-level={l} style={{ minWidth: 0 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 12, color: "#E5F0FF", flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 700 }}>{r.label}</span>
                            <span style={{ fontWeight: 700, color: col[l] }}>{fmtPct(r.pct)}</span>
                          </div>
                          <div data-sys-fields="1" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "2px 10px", fontSize: 11.5, color: "#E5F0FF", marginTop: 2 }}>
                            <span data-sys-stand="1"><span style={{ color: "#C9D8F5", fontWeight: 700 }}>{tx("Stand: ", "Atual: ")}</span>{r.stand}</span>
                            <span data-sys-limit="1"><span style={{ color: "#C9D8F5", fontWeight: 700 }}>{tx("Limit: ", "Limite: ")}</span>{r.limit}</span>
                          </div>
                          <div data-sys-reset="1" style={{ fontSize: 11.5, color: "#E5F0FF", marginTop: 2, lineHeight: 1.35 }}>
                            <span style={{ color: "#C9D8F5", fontWeight: 700 }}>{"Reset: "}</span>{c.reset}
                          </div>
                          <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,0.12)", marginTop: 3, overflow: "hidden" }}>
                            <div style={{ width: Math.min(100, Math.max(2, r.pct)) + "%", height: "100%", background: col[l], borderRadius: 999 }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 6, lineHeight: 1.4 }}>{c.note}</div>
                  {wl !== "green" && (
                    <div data-sys-hint="1" style={{ fontSize: 11.5, fontWeight: 700, color: col[wl], marginTop: 4, lineHeight: 1.4 }}>{tx("Empfehlung: ", "Recomendação: ") + c.hint}</div>
                  )}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7 }}>
                    {c.actions.map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        data-sys-action={c.key + (a.focus ? ":" + a.focus : "")}
                        onClick={() => { setCacheFocus(a.focus); openAppPage(a.page, "system"); }}
                        style={{ ...pillBtn(wl !== "green"), padding: "5px 11px", fontSize: 12, minHeight: 32 }}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div data-sys-estimate="1" style={{ fontSize: 11, color: "#C9D8F5", marginTop: 9, lineHeight: 1.4 }}>
            {tx("Demo-Schätzung: berücksichtigt Cache & Aktualisierung (Intervall ", "Estimativa demo: considera cache e atualização (intervalo ") + (cs.refresh === 0 ? tx("manuell", "manual") : cs.refresh + " s") + ", Cache " + (cs.cache >= 120 ? cs.cache / 60 + " Min." : cs.cache + " s") + ")."}
          </div>
          <div data-sys-footer="1" style={{ fontSize: 10.5, color: "#C9D8F5", marginTop: 6, lineHeight: 1.4 }}>
            {tx("Ampel: Grün unter 60 %, Orange 60 bis 85 %, Rot über 85 %", "Semáforo: verde abaixo de 60 %, laranja de 60 a 85 %, vermelho acima de 85 %")}
            <br />
            {tx("Stand: Cache 15 bis 60 Min. (spart Requests) · API-Tokens nur serverseitig im Worker", "Atualizado: cache de 15 a 60 min (economiza requisições) · tokens de API somente no servidor (Worker)")}
          </div>
        </div>
      </div>
    );
  }


  function renderPhotosManagePage() {
    const allPhotos = managedTournaments.flatMap((t) => t.photos);
    const selected = allPhotos.filter((p) => selectedPhotoIds.includes(p.id));
    const selKb = selected.reduce((a, p) => a + p.kb, 0);
    const mb = (kb: number) => (kb / 1024).toFixed(2).replace(".", ",") + " MB";
    const toggle = (id: string) => setSelectedPhotoIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    const toggleTournament = (t: ManagedTournament) => {
      const ids = t.photos.map((p) => p.id);
      const all = ids.every((id) => selectedPhotoIds.includes(id));
      setSelectedPhotoIds((prev) => (all ? prev.filter((x) => !ids.includes(x)) : [...prev, ...ids.filter((id) => !prev.includes(id))]));
    };
    const olderIds = allPhotos.map((p) => p.id);
    const allOlder = olderIds.length > 0 && olderIds.every((id) => selectedPhotoIds.includes(id));
    return (
      <div data-app-page="photos" style={{ minWidth: 0 }}>
        {renderAppBackBar(tx("Zurück zu Systemstatus", "Voltar ao estado do sistema"), () => setAppPage("system"))}
        <div style={{ ...cardStyle, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>{tx("FOTOS VERWALTEN", "GERENCIAR FOTOS")}</div>
          <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 3, marginBottom: 10 }}>
            {tx("Fotos abgeschlossener Turniere über alle Turniere hinweg. Löschen gibt Cloudinary-Speicher frei (Demo).", "Fotos de torneios encerrados de todos os torneios. Excluir libera armazenamento no Cloudinary (demo).")}
          </div>
          {freedPhotos.length > 0 && (
            <div data-freed-banner="1" style={{ fontSize: 12, fontWeight: 800, color: "#D8F028", marginBottom: 10 }}>
              {freedPhotos.length + tx(" Fotos (", " fotos (") + mb(freedKb) + tx(") freigegeben · geschätzter Verbrauch angepasst", ") liberados · consumo estimado ajustado")}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
              <input type="checkbox" data-photos-select-all="1" checked={allOlder} onChange={() => setSelectedPhotoIds(allOlder ? [] : olderIds)} style={{ width: 18, height: 18, accentColor: "#F78812" }} />
              {tx("Alle älteren Turnierfotos auswählen", "Selecionar todas as fotos de torneios antigos")}
            </label>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {managedTournaments.map((t) => {
              const ids = t.photos.map((p) => p.id);
              const all = ids.length > 0 && ids.every((id) => selectedPhotoIds.includes(id));
              const tkb = t.photos.reduce((a, p) => a + p.kb, 0);
              return (
                <div key={t.id} data-manage-tournament={t.id} style={{ background: "#0A1F56", border: "1px solid rgba(247,136,18,0.45)", borderRadius: 12, padding: "9px 10px", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", minWidth: 0 }}>
                      <input type="checkbox" data-manage-tournament-check={t.id} checked={all} disabled={ids.length === 0} onChange={() => toggleTournament(t)} style={{ width: 18, height: 18, accentColor: "#F78812" }} />
                      <span style={{ fontWeight: 800, fontSize: 13.5 }}>{t.title}</span>
                    </label>
                    <span data-manage-tournament-stats={t.id} style={{ fontSize: 11.5, color: "#C9D8F5" }}>{t.date + " · " + t.photos.length + " " + tx("Fotos", "fotos") + " · " + mb(tkb)}</span>
                  </div>
                  {t.photos.length === 0 ? (
                    <div style={{ fontSize: 12, color: "#C9D8F5" }}>{tx("Keine Fotos mehr vorhanden.", "Não há mais fotos.")}</div>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8 }}>
                      {t.photos.map((p) => {
                        const on = selectedPhotoIds.includes(p.id);
                        return (
                          <label key={p.id} data-manage-photo={p.id} style={{ display: "block", cursor: "pointer", borderRadius: 10, border: on ? "1.5px solid #D8F028" : "1px solid rgba(255,255,255,0.14)", padding: 6, background: on ? "rgba(216,240,40,0.10)" : "rgba(5,19,56,0.6)", minWidth: 0 }}>
                            <div style={{ height: 52, borderRadius: 7, background: "radial-gradient(circle at 70% 30%, " + p.accent + "55, #040E2B 75%)", marginBottom: 5, position: "relative" }}>
                              <input type="checkbox" data-manage-photo-check={p.id} checked={on} onChange={() => toggle(p.id)} aria-label={tx("Foto auswählen: ", "Selecionar foto: ") + t.title + " " + p.label} style={{ position: "absolute", top: 4, left: 4, width: 17, height: 17, accentColor: "#F78812" }} />
                              <span style={{ position: "absolute", right: 4, bottom: 3, fontSize: 10, color: "#C9D8F5" }}>{"WebP · " + p.kb + " KB"}</span>
                            </div>
                            <div style={{ fontSize: 11, fontWeight: 800 }}>{tx("Foto ", "Foto ") + p.label.replace("Foto ", "")}</div>
                            <div style={{ fontSize: 10, color: "#C9D8F5", lineHeight: 1.35 }}>{"📅 " + p.capturedAt}</div>
                            {p.camera && <div style={{ fontSize: 10, color: "#C9D8F5", lineHeight: 1.35 }}>{"📷 " + p.camera}</div>}
                            {p.gps && <div style={{ fontSize: 10, color: "#C9D8F5", lineHeight: 1.35 }}>{"📍 GPS"}</div>}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              data-photos-delete="1"
              disabled={selected.length === 0}
              onClick={() => setPhotoDeleteConfirm(true)}
              style={{ ...pillBtn(selected.length > 0), padding: "7px 13px", fontSize: 12.5, opacity: selected.length ? 1 : 0.5, cursor: selected.length ? "pointer" : "not-allowed" }}
            >
              {tx("Ausgewählte löschen", "Excluir selecionadas") + " (" + selected.length + ")"}
            </button>
            <span data-photos-selection="1" style={{ fontSize: 12, color: "#C9D8F5" }}>{selected.length + " " + tx("ausgewählt", "selecionadas") + " · " + mb(selKb)}</span>
          </div>
          {photoDeleteConfirm && selected.length > 0 && (
            <div data-photos-confirm="1" role="alertdialog" style={{ marginTop: 10, padding: "10px 12px", borderRadius: 10, border: "1.5px solid #FF9B1A", background: "rgba(247,136,18,0.14)" }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>
                {tx("Wirklich ", "Deseja realmente excluir ") + selected.length + tx(" Fotos (", " fotos (") + mb(selKb) + tx(") endgültig löschen?", ") definitivamente?")}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  data-photos-confirm-yes="1"
                  onClick={() => {
                    const ids = selectedPhotoIds;
                    setManagedTournaments((prev) => prev.map((t) => ({ ...t, photos: t.photos.filter((p) => !ids.includes(p.id)) })));
                    setSelectedPhotoIds([]);
                    setPhotoDeleteConfirm(false);
                    showToast(tx("Fotos gelöscht (Demo).", "Fotos excluídas (demo)."));
                  }}
                  style={{ ...pillBtn(true), padding: "6px 12px", fontSize: 12.5 }}
                >
                  {tx("Ja, endgültig löschen", "Sim, excluir definitivamente")}
                </button>
                <button type="button" data-photos-confirm-no="1" onClick={() => setPhotoDeleteConfirm(false)} style={{ ...pillBtn(false), padding: "6px 12px", fontSize: 12.5 }}>
                  {tx("Abbrechen", "Cancelar")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderCachePage() {
    const cs = cacheSettings;
    const sectionStyle = (key: string): CSSProperties => ({
      background: "#0A1F56",
      border: cacheFocus === key ? "1.5px solid #D8F028" : "1px solid rgba(247,136,18,0.4)",
      borderRadius: 12,
      padding: "10px 11px",
      minWidth: 0,
      boxShadow: cacheFocus === key ? "0 0 0 2px rgba(216,240,40,0.25)" : "none",
    });
    const optBtn = (active: boolean): CSSProperties => ({ ...pillBtn(active), padding: "5px 11px", fontSize: 12, minHeight: 32 });
    const refreshFactor = cs.refresh === 0 ? 0.25 : 15 / cs.refresh;
    const cacheFactor = cs.cache <= 10 ? 1.25 : cs.cache <= 30 ? 1 : cs.cache <= 120 ? 0.7 : 0.5;
    const compressFactor = cs.compress ? 1 : 1.1;
    const debFactor = cs.debounce === 0 ? 1.3 : cs.debounce === 1 ? 1 : 0.8;
    const archiveCandidates = MENU_DEMO_PAST.filter((t) => !archivedIds.includes(t.id));
    return (
      <div data-app-page="cache" style={{ minWidth: 0 }}>
        {renderAppBackBar(tx("Zurück zu Systemstatus", "Voltar ao estado do sistema"), () => setAppPage("system"))}
        <div style={{ ...cardStyle, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>{tx("CACHE & AKTUALISIERUNG", "CACHE E ATUALIZAÇÃO")}</div>
          <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 3, marginBottom: 10 }}>
            {tx("Einstellungen für die ganze App. Änderungen werden automatisch gespeichert (Demo).", "Configurações para o app inteiro. As alterações são salvas automaticamente (demo).")}
          </div>
          {cacheSavedNote && <div data-cache-saved="1" style={{ fontSize: 12, fontWeight: 800, color: "#D8F028", marginBottom: 10 }}>{"✓ " + cacheSavedNote}</div>}
          <div style={{ display: "grid", gap: 10 }}>
            <div data-cache-section="reads" style={sectionStyle(cacheFocus === "polling" ? "polling" : "reads")}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>{tx("Zuschauer-Aktualisierungsintervall (Live-Tabelle & Matches)", "Intervalo de atualização dos espectadores (classificação e jogos)")}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {([15, 30, 60, 0] as const).map((v) => (
                  <button key={v} type="button" data-cache-refresh={v} aria-pressed={cs.refresh === v} onClick={() => { setCacheSettings((p) => ({ ...p, refresh: v })); setCacheSavedNote(tx("Automatisch gespeichert", "Salvo automaticamente")); }} style={optBtn(cs.refresh === v)}>
                    {v === 0 ? tx("Manuell", "Manual") : v + " s"}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 6, lineHeight: 1.4 }}>{tx("Längere Intervalle senken D1 Reads und Workers Requests. Aktueller Faktor gegenüber 15 s: ", "Intervalos maiores reduzem leituras do D1 e requisições dos Workers. Fator atual em relação a 15 s: ") + (refreshFactor * 100).toFixed(0) + " %"}</div>
            </div>
            <div data-cache-section="polling" style={sectionStyle("polling")}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>{tx("Cache-Dauer (Edge/Browser-Cache)", "Duração do cache (edge/navegador)")}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {([10, 30, 120, 300] as const).map((v) => (
                  <button key={v} type="button" data-cache-duration={v} aria-pressed={cs.cache === v} onClick={() => { setCacheSettings((p) => ({ ...p, cache: v })); setCacheSavedNote(tx("Automatisch gespeichert", "Salvo automaticamente")); }} style={optBtn(cs.cache === v)}>
                    {v >= 120 ? v / 60 + " Min." : v + " s"}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 6, lineHeight: 1.4 }}>{tx("Längerer Cache bedeutet weniger Abfragen bei D1 und weniger Worker-Requests.", "Cache mais longo significa menos consultas ao D1 e menos requisições dos Workers.")}</div>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 8, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
                <input type="checkbox" data-cache-compress="1" checked={cs.compress} onChange={(e: ChangeEvent<HTMLInputElement>) => { const v = e.target.checked; setCacheSettings((p) => ({ ...p, compress: v })); setCacheSavedNote(tx("Automatisch gespeichert", "Salvo automaticamente")); }} style={{ width: 18, height: 18, accentColor: "#F78812" }} />
                {tx("Live-Tabellen-/Match-Daten komprimiert cachen", "Guardar dados de classificação/jogos comprimidos no cache")}
              </label>
            </div>
            <div data-cache-section="writes" style={sectionStyle("writes")}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>{tx("Autosave-Takt bei Eingaben (Debounce)", "Intervalo de salvamento automático (debounce)")}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {([0, 1, 2] as const).map((v) => (
                  <button key={v} type="button" data-cache-debounce={v} aria-pressed={cs.debounce === v} onClick={() => { setCacheSettings((p) => ({ ...p, debounce: v })); setCacheSavedNote(tx("Automatisch gespeichert", "Salvo automaticamente")); }} style={optBtn(cs.debounce === v)}>
                    {v === 0 ? tx("Sofort", "Imediato") : v + " s"}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 6, lineHeight: 1.4 }}>{tx("Ein längerer Takt fasst Eingaben zusammen und senkt D1 rowsWritten. Aktueller Faktor: ", "Um intervalo maior agrupa lançamentos e reduz rowsWritten do D1. Fator atual: ") + (debFactor * 100).toFixed(0) + " %"}</div>
            </div>
            <div data-cache-section="archive" style={sectionStyle("archive")}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>{tx("Ältere Turnierdaten / Archiv (D1 Speicher)", "Dados de torneios antigos / arquivo (armazenamento D1)")}</div>
              <div style={{ display: "grid", gap: 6 }}>
                {MENU_DEMO_PAST.map((t) => {
                  const archived = archivedIds.includes(t.id);
                  const kb = 180 + (t.id.charCodeAt(1) * 23) % 140;
                  return (
                    <div key={t.id} data-archive-row={t.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12 }}>
                      <span>{t.title + " · " + fmtMenuDate(t.date)}</span>
                      <span style={{ color: archived ? "#D8F028" : "#C9D8F5", fontWeight: 700 }}>{archived ? tx("archiviert", "arquivado") : "ca. " + kb + " KB"}</span>
                      {!archived && (
                        <button type="button" data-archive-btn={t.id} onClick={() => setArchiveConfirm(t.id)} style={{ ...pillBtn(false), padding: "4px 9px", fontSize: 11.5 }}>
                          {tx("Archivieren / Detaildaten bereinigen", "Arquivar / limpar dados detalhados")}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {archiveConfirm && (
                <div data-archive-confirm="1" role="alertdialog" style={{ marginTop: 8, padding: "9px 10px", borderRadius: 10, border: "1.5px solid #FF9B1A", background: "rgba(247,136,18,0.14)" }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>{tx("Detaildaten dieses Turniers wirklich archivieren? Resultate und Tabelle bleiben erhalten.", "Arquivar os dados detalhados deste torneio? Resultados e classificação são mantidos.")}</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" data-archive-yes="1" onClick={() => { setArchivedIds((p) => [...p, archiveConfirm]); setArchiveConfirm(null); setCacheSavedNote(tx("Archiviert (Demo), Speicher-Schätzung angepasst", "Arquivado (demo), estimativa de armazenamento ajustada")); }} style={{ ...pillBtn(true), padding: "6px 12px", fontSize: 12.5 }}>{tx("Ja, archivieren", "Sim, arquivar")}</button>
                    <button type="button" data-archive-no="1" onClick={() => setArchiveConfirm(null)} style={{ ...pillBtn(false), padding: "6px 12px", fontSize: 12.5 }}>{tx("Abbrechen", "Cancelar")}</button>
                  </div>
                </div>
              )}
              <div style={{ fontSize: 11.5, color: "#C9D8F5", marginTop: 6 }}>{tx("Noch nicht archiviert: ", "Ainda não arquivados: ") + archiveCandidates.length}</div>
            </div>
          </div>
          <div data-cache-estimate="1" style={{ marginTop: 10, fontSize: 12, color: "#E5F0FF", lineHeight: 1.45 }}>
            {tx("Demo-Schätzung: Reads/Requests ca. ", "Estimativa demo: leituras/requisições aprox. ") + Math.round(refreshFactor * cacheFactor * compressFactor * 100) + " %" + tx(" des Ausgangswerts, Writes ca. ", " do valor inicial, gravações aprox. ") + Math.round(debFactor * 100) + " %."}
          </div>
          <button type="button" data-cache-reset="1" onClick={() => { setCacheSettings(DEFAULT_CACHE_SETTINGS); setCacheSavedNote(tx("Standardwerte wiederhergestellt", "Valores padrão restaurados")); }} style={{ ...pillBtn(false), marginTop: 10, padding: "6px 12px", fontSize: 12.5 }}>
            {tx("Auf Standard zurücksetzen", "Restaurar padrões")}
          </button>
        </div>
      </div>
    );
  }

  function renderVersionsPage() {
    return (
      <div data-app-page="versions" style={{ minWidth: 0 }}>
        {renderAppBackBar(tx("Zurück", "Voltar"), leaveAppPage)}
        <div data-changelog-page="1" style={{ ...cardStyle, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>{tx("VERSIONSHISTORIE", "HISTÓRICO DE VERSÕES")}</div>
          <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 3, marginBottom: 10 }}>{tx("Aktuell: Version ", "Atual: Versão ") + APP_VERSION + " (" + tx("Prototyp-Stand", "versão protótipo") + ")"}</div>
          <div style={{ display: "grid", gap: 8 }}>
            {CHANGELOG_ENTRIES.map((e) => {
              const isFeat = e.kind === "feature";
              return (
                <div key={e.version} data-changelog-entry={e.version} data-changelog-kind={e.kind} style={{ background: "#0A1F56", border: isFeat ? "1px solid rgba(216, 240, 40, 0.4)" : "1px solid rgba(201, 216, 245, 0.22)", borderRadius: 10, padding: "9px 11px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 900, fontSize: 13, color: "#FFFFFF" }}>{"v" + e.version}</span>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: "1px 7px", borderRadius: 999, color: isFeat ? "#D8F028" : "#C9D8F5", background: isFeat ? "rgba(216, 240, 40, 0.14)" : "rgba(201, 216, 245, 0.14)" }}>
                        {isFeat ? tx("Neue Funktion / Änderung", "Novidade / alteração") : tx("Technisches Update", "Atualização técnica")}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: "#C9D8F5" }}>{e.date}</span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 12.5, color: isFeat ? "#FF9B1A" : "#C9D8F5", marginBottom: 3 }}>{tx(e.titleDe, e.titlePt)}</div>
                  {isFeat ? (
                    <div style={{ display: "grid", gap: 2 }}>
                      {(lang === "de" ? e.itemsDe : e.itemsPt).map((it, idx) => (
                        <div key={idx} style={{ fontSize: 12, color: "#E5F0FF", lineHeight: 1.4 }}>{"• " + it}</div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: "#C9D8F5", lineHeight: 1.4 }}>{tx(e.itemsDe[0], e.itemsPt[0])}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const renderPhotos = () => (
    <div style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>
          {tx("FOTOS", "FOTOS")} ({photos.length})
        </div>
        {isOrg && (
          <label data-photo-upload-label="1" style={{ ...pillBtn(true), display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
            {"📷 " + tx("Foto hinzufügen", "Adicionar foto")}
            {renderPhotoUploadInput()}
          </label>
        )}
      </div>
      {isOrg && renderPhotoCompressNote()}
      <div>{renderGpsToggle(isOrg)}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {photos.map((ph) => (
          <div key={ph.id} style={{ background: "linear-gradient(145deg, #0A1F56 0%, #051338 100%)", border: "1.5px solid " + ph.accent, borderRadius: 12, padding: 10 }}>
            <div style={{ position: "relative", overflow: "hidden", height: 80, borderRadius: 8, background: "radial-gradient(circle at 75% 25%, " + ph.accent + "44, #040E2B 75%)", border: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 8, marginBottom: 8 }}>
              {ph.previewUrl && <img data-photo-preview="1" src={ph.previewUrl} alt={ph.title} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
              <span style={{ alignSelf: "flex-start", fontSize: 10, fontWeight: 800, background: ph.accent, color: "#051338", padding: "2px 7px", borderRadius: 999, position: "relative", zIndex: 1 }}>{photoLabel(ph.tag)}</span>
              <span style={{ fontSize: 11, color: "#C9D8F5", alignSelf: "flex-end", position: "relative", zIndex: 1 }}>WebP · {ph.sizeKb} KB</span>
            </div>
            <div style={{ fontWeight: 800, fontSize: 13 }}>{photoLabel(ph.title)}</div>
            {ph.previewUrl && <div style={{ fontSize: 11, color: "#D8F028", marginTop: 2 }}>{ph.subtitle}</div>}
            {renderPhotoMeta(ph)}
          </div>
        ))}
      </div>
    </div>
  );

  const renderUnifiedTournament = () => {
    const topMatchesAll = phase === "upcoming" ? roundOneMatches : currentRoundMatches;
    const topMatches = topMatchesAll.filter(matchHasFilteredPlayer);
    const lastMatches = currentRoundMatches.filter(matchHasFilteredPlayer);
    const previewMatches = nextRoundPreview.filter(matchHasFilteredPlayer);
    const pastRoundsShown = pastRounds.map(([rn, list]) => [rn, list.filter(matchHasFilteredPlayer)] as [number, MatchItem[]]).filter(([, list]) => list.length > 0);
    const allRoundsShown = allRounds.map(([rn, list]) => [rn, list.filter(matchHasFilteredPlayer)] as [number, MatchItem[]]).filter(([, list]) => list.length > 0);
    const currentShown = phase === "finished" ? lastMatches : topMatches;
    const upcomingShown = phase === "live" && !perGroupRounds ? previewMatches : [];
    const pastShown = perGroupRounds
      ? (phase === "live" ? matches.filter((m) => m.round < groupRoundOf(matchGroup(m))).filter(matchHasFilteredPlayer) : [])
      : phase === "live" ? pastRoundsShown.flatMap(([, l]) => l) : phase === "finished" ? allRoundsShown.flatMap(([, l]) => l) : [];
    const viewerFoundIds = new Set([...currentShown, ...upcomingShown, ...pastShown].map((m) => m.id));
    const viewerSuggestions = players.filter((n) => !foldName(viewerFilter) || foldName(n).includes(foldName(viewerFilter)));
    return (
      <div>
        <div className="pp-status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 800, color: "#C9D8F5" }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: phase === "live" ? "#D8F028" : "#FF9B1A", display: "inline-block" }} />
            {phaseLabel}
            {!isOrg && <span style={{ color: "#C9D8F5", fontWeight: 600 }}>{" · " + tx("nur lesen", "somente leitura")}</span>}
            {phase === "finished" && isOrg && <span style={{ fontWeight: 600 }}>{" · 🔒 " + tx("Resultate gesperrt", "resultados bloqueados")}</span>}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            {renderTournamentTvButton()}
            <button type="button" onClick={handleCopyLink} style={{ background: "transparent", border: "none", color: "#D8F028", fontWeight: 800, fontSize: 12, cursor: "pointer", padding: 0 }}>
              {"🔗 " + (copiedLink ? tx("Link kopiert!", "Link copiado!") : tx("Link teilen", "Compartilhar link"))}
            </button>
          </span>
        </div>

        {role === "viewer" && (
          <div data-viewer-filter="1" style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, background: "rgba(10, 31, 86, 0.8)", border: viewerFilterOn ? "1.5px solid #FF9B1A" : "1px solid rgba(247, 136, 18, 0.45)", borderRadius: 10, padding: "0 6px 0 10px", minHeight: 38 }}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#FF9B1A" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true" focusable="false" style={{ display: "block", flexShrink: 0 }}>
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="M15.5 15.5 21 21" />
              </svg>
              <input
                type="text"
                inputMode="search"
                data-viewer-filter-input="1"
                value={viewerFilter}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setViewerFilter(e.target.value)}
                onFocus={() => setViewerFilterFocus(true)}
                onBlur={() => setTimeout(() => setViewerFilterFocus(false), 150)}
                placeholder={tx("Teilnehmer filtern...", "Filtrar jogador...")}
                aria-label={tx("Teilnehmer filtern", "Filtrar jogador")}
                autoComplete="off"
                style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", color: "#FFFFFF", fontSize: 14, fontWeight: 600, padding: "8px 0" }}
              />
              {viewerFilter.length > 0 && (
                <button type="button" data-viewer-filter-clear="1" onClick={() => setViewerFilter("")} aria-label={tx("Zurücksetzen", "Limpar")} title={tx("Zurücksetzen", "Limpar")} style={{ width: 30, height: 30, borderRadius: 999, border: "1px solid rgba(247, 136, 18, 0.5)", background: "rgba(247, 136, 18, 0.18)", color: "#FFFFFF", fontSize: 16, fontWeight: 900, cursor: "pointer", flexShrink: 0, padding: 0, lineHeight: 1 }}>
                  ×
                </button>
              )}
            </div>
            {(viewerFilterFocus || viewerFilter.length > 0) && viewerSuggestions.length > 0 && !(viewerSuggestions.length === 1 && viewerSuggestions[0] === viewerFilter) && (
              <div data-viewer-filter-suggestions="1" style={{ display: "flex", gap: 6, overflowX: "auto", padding: "6px 0 2px", WebkitOverflowScrolling: "touch" }}>
                {viewerSuggestions.map((n) => (
                  <button key={n} type="button" data-viewer-filter-suggestion={n} onMouseDown={(e) => e.preventDefault()} onClick={() => setViewerFilter(n)} style={{ ...pillBtn(viewerFilter === n), padding: "4px 10px", fontSize: 12, whiteSpace: "nowrap", flexShrink: 0, minHeight: 28 }}>
                    {n}
                  </button>
                ))}
              </div>
            )}
            {viewerFilterOn && (
              <div data-viewer-filter-count="1" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6, fontSize: 12, fontWeight: 800, color: "#D8F028" }}>
                <span>
                  {(viewerFoundIds.size === 1 ? tx("1 Spiel gefunden", "1 jogo encontrado") : viewerFoundIds.size + tx(" Spiele gefunden", " jogos encontrados")) + tx(" für «", " para «") + viewerFilter.trim() + "»"}
                </span>
                <button type="button" data-viewer-filter-reset="1" onClick={() => setViewerFilter("")} style={{ background: "transparent", border: "none", color: "#C9D8F5", fontWeight: 700, fontSize: 12, cursor: "pointer", padding: 0, textDecoration: "underline" }}>
                  {tx("Zurücksetzen", "Limpar")}
                </button>
              </div>
            )}
          </div>
        )}

        {phase === "finished" && (
          <div className="pp-card pp-podium" style={cardStyle}>
            <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 12 }}>
              {"🏆 " + tx("PODIUM", "PÓDIO")}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              {shownStandings.slice(0, 3).map((st) => (
                <div key={st.player} style={{ background: st.rank === 1 ? "linear-gradient(180deg, rgba(247,136,18,0.28), rgba(10,31,86,0.9))" : "#0A1F56", border: st.rank === 1 ? "2px solid #D8F028" : "1.5px solid rgba(247, 136, 18, 0.55)", borderRadius: 14, padding: "12px 8px", textAlign: "center" }}>
                  <div style={{ fontSize: 12, fontWeight: 900, color: st.rank === 1 ? "#D8F028" : "#FF9B1A" }}>{st.rank}º</div>
                  <div style={{ fontSize: 15, fontWeight: 900, marginTop: 4 }}>{st.player}</div>
                  <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>{st.points} {unitLabel}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pp-split">
        {phase !== "finished" && (
          <div className="pp-card pp-matches" style={cardStyle}>
            <div className="pp-mhead" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 900, fontStyle: "italic" }}>
                {phase === "upcoming" ? tx("ERSTE SPIELE", "PRIMEIROS JOGOS") : tx("AKTUELLE SPIELE", "JOGOS ATUAIS")}{!perGroupRounds && " · " + tx("RUNDE", "RODADA") + " " + (phase === "upcoming" ? 1 : currentRound)}
                {!perGroupRounds && phase !== "upcoming" && randomBadge(currentRound)}
              </div>
              <span style={{ fontSize: 12, color: "#C9D8F5" }}>{targetLabel}</span>
            </div>
            {phase === "live" && renderCourtBar()}
            {perGroupRounds ? (
              renderGroupMatchBlocks(matches)
            ) : viewerFilterOn && topMatches.length === 0 ? (
              renderViewerFilterEmpty("current")
            ) : (
            <div className="pp-mgrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
              <div className="pp-round-stage" data-round-stage="1" style={{ position: "relative", overflow: "hidden" }}>
                {roundAnim && (
                  <div key={"out-" + roundAnim.id} className="pp-round-out" data-round-out="1" aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 0, pointerEvents: "none" }}>
                    <div className="pp-mgrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
                      {roundAnim.leaving.map((m) => renderMatchCard(m))}
                    </div>
                  </div>
                )}
                <div key={roundAnim ? "in-" + roundAnim.id : "in-static"} className={roundAnim ? "pp-round-in" : undefined} data-round-in={roundAnim ? "1" : undefined}>
                  <div className="pp-mgrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
                    {topMatches.map((m) => renderMatchCard(m))}
                  </div>
                </div>
              </div>
            </div>
            )}
            {scoresEditable && (
              <div className="pp-hint" style={{ fontSize: 11, color: "#C9D8F5", marginTop: 8, textAlign: "center" }}>
                {scoreMode === "total"
                  ? tx("Zahl eintippen oder − / + nutzen. Das Gegnerteam wird automatisch auf ", "Digite o número ou use − / +. A dupla adversária é completada automaticamente até ") + targetValue + tx(" ergänzt.", ".")
                  : tx("Zahl eintippen oder − / + nutzen. Beide Teams unabhängig, bis ", "Digite o número ou use − / +. As duas duplas separadamente, até ") + targetValue + "."}
                {" ⇄ " + tx("tauscht die Seiten.", "inverte os lados.")}
              </div>
            )}
            {isOrg && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                {phase === "upcoming" && (
                  <>
                    <button type="button" onClick={() => { setPhase("live"); setNewOnes([]); showToast(tx("Turnier gestartet. Runde 1 läuft.", "Torneio iniciado. A rodada 1 está em andamento.")); }} style={{ ...actionBtn, flex: 1 }}>
                      {"▶ " + tx("Turnier starten", "Iniciar torneio")}
                    </button>
                    <button type="button" onClick={() => setView("setup")} style={pillBtn(false)}>
                      {tx("Einstellungen & Spieler", "Configurações e jogadores")}
                    </button>
                  </>
                )}
                {phase === "live" && !perGroupRounds && (
                  <>
                    <button type="button" onClick={handleGenerateNextRound} style={{ ...actionBtn, flex: 1 }}>
                      {tx("Nächste Runde", "Próxima rodada") + " →"}
                    </button>
                    {format === "mexicano" && (
                      <button type="button" onClick={handleGenerateRandomRound} style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028" }}>
                        {"🎲 " + tx("Random-Runde", "Rodada aleatória")}
                      </button>
                    )}
                    <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} aria-label={tx("Weitere Aktionen", "Mais ações")} style={pillBtn(moreOpen)}>⋯</button>
                  </>
                )}
              </div>
            )}
            {isOrg && phase === "live" && moreOpen && (
              <div style={{ marginTop: 10, borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#FF9B1A" }}>{tx("Spieler nachmelden", "Inscrição tardia")}</div>
                {renderLateAdd("late")}
                <div style={{ marginTop: 12 }}>
                  <button type="button" onClick={handleFinishTournament} style={{ ...pillBtn(false), border: "1.5px solid #FF9B1A", color: "#FF9B1A" }}>
                    {"🏁 " + tx("Turnier abschliessen", "Encerrar torneio")}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {phase === "finished" && (
          <div className="pp-card pp-matches pp-land-only" style={cardStyle}>
            <div className="pp-mhead" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 900, fontStyle: "italic" }}>
                {tx("LETZTE SPIELE", "ÚLTIMOS JOGOS")} · {tx("RUNDE", "RODADA")} {currentRound}{randomBadge(currentRound)}
              </div>
            </div>
            <div className="pp-mgrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
              {viewerFilterOn && lastMatches.length === 0 ? renderViewerFilterEmpty("last") : lastMatches.map((m) => renderMatchCard(m))}
            </div>
          </div>
        )}

        {renderStandingsTable()}
        </div>

        {phase === "live" && renderAlgoLive()}
        {phase === "live" && renderAmLive()}

        {phase === "live" && !perGroupRounds && (
          <details open={viewerFilterOn ? true : undefined} style={{ ...subtleCardStyle, marginBottom: 14 }}>
            <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 800, color: "#FF9B1A" }}>
              {tx("Vorschau Runde", "Prévia da rodada")} {currentRound + 1}
            </summary>
            <div style={{ marginTop: 8 }}>{viewerFilterOn && previewMatches.length === 0 ? renderViewerFilterEmpty("upcoming") : previewMatches.map((m) => renderPreviewRow(m))}</div>
          </details>
        )}

        {phase === "live" && perGroupRounds && renderGroupHistory()}
        {phase === "live" && !perGroupRounds && pastRounds.length > 0 && (
          <div style={cardStyle}>
            <button type="button" onClick={() => setHistoryOpen((o) => !o)} aria-expanded={historyOpen} style={sectionToggleStyle}>
              <span style={{ color: "#FF9B1A" }}>{tx("BISHERIGE RUNDEN", "RODADAS ANTERIORES")} ({pastRounds.length})</span>
              <span style={{ color: "#D8F028" }}>{historyOpen ? "▲" : "▼"}</span>
            </button>
            {(historyOpen || viewerFilterOn) && <div style={{ marginTop: 10 }}>{viewerFilterOn && pastRoundsShown.length === 0 ? renderViewerFilterEmpty("past") : renderRoundList(pastRoundsShown)}</div>}
          </div>
        )}

        {phase === "finished" && (
          <div style={cardStyle}>
            <button type="button" onClick={() => setHistoryOpen((o) => !o)} aria-expanded={historyOpen} style={sectionToggleStyle}>
              <span style={{ color: "#FF9B1A" }}>{tx("ALLE RUNDEN & RESULTATE", "TODAS AS RODADAS E RESULTADOS")} 🔒</span>
              <span style={{ color: "#D8F028" }}>{historyOpen ? "▲" : "▼"}</span>
            </button>
            {(historyOpen || viewerFilterOn) && <div style={{ marginTop: 10 }}>{viewerFilterOn && allRoundsShown.length === 0 ? renderViewerFilterEmpty("past") : renderRoundList(allRoundsShown)}</div>}
          </div>
        )}

        {renderCourtsSection()}
        {renderPhotos()}

        {isOrg && phase === "finished" && (
          <div style={{ textAlign: "center", marginBottom: 14 }}>
            <button type="button" onClick={handleReopenTournament} style={{ background: "transparent", border: "none", color: "#C9D8F5", fontSize: 12, cursor: "pointer", textDecoration: "underline" }}>
              {tx("Turnier wieder öffnen (Korrektur)", "Reabrir torneio (correção)")}
            </button>
          </div>
        )}

        <div style={cardStyle}>
          <button type="button" onClick={() => setModeInfoOpen((o) => !o)} aria-expanded={modeInfoOpen} style={sectionToggleStyle}>
            <span style={{ color: "#FF9B1A" }}>ⓘ {tx("So wird hier gespielt", "Como se joga aqui")}: {format === "americano" ? "Americano" : "Mexicano"}</span>
            <span style={{ color: "#D8F028" }}>{modeInfoOpen ? "▲" : "▼"}</span>
          </button>
          {modeInfoOpen && (
            <div style={{ marginTop: 10, fontSize: 13, color: "#E5F0FF", lineHeight: 1.5, display: "grid", gap: 6 }}>
              {format === "americano" ? (
                <div>{tx("Die Partner wechseln nach einer festen Rotation: Jede Person spielt im Laufe des Turniers einmal mit jeder anderen zusammen.", "Os parceiros mudam em uma rotação fixa: cada pessoa joga uma vez com cada uma das outras ao longo do torneio.")}</div>
              ) : (
                <>
                <div>{tx("Nach jeder Runde wird die nächste Runde nach der aktuellen Rangliste zusammengestellt. Der Organisator kann zwischendurch Zufallsrunden einstreuen, markiert mit «Random».", "Depois de cada rodada, a próxima é montada pela classificação atual. O organizador pode inserir rodadas aleatórias, marcadas com «Aleatória».")}</div>
                <div>{tx("Wer bisher am wenigsten gespielt hat, kommt in der nächsten Runde zuerst dran, der Unterschied bleibt bei höchstens 1 Spiel. Wer zeitweise ein Spiel weniger hat, bekommt in der Tabelle vorläufig ½ × Zielwert (abgerundet) pro fehlendem Spiel als Ausgleich in Klammern.", "Quem jogou menos até agora entra primeiro na próxima rodada, e a diferença fica em no máximo 1 jogo. Quem tem temporariamente um jogo a menos recebe na tabela, provisoriamente, ½ × valor-alvo (arredondado para baixo) por jogo a menos, entre parênteses.")}</div>
                </>
              )}
              <div>{scoreMode === "total" ? tx("Beide Teams spielen pro Runde zusammen genau ", "Por rodada, as duas duplas jogam juntas exatamente ") + targetValue + " " + unitLabel + "." : tx("Eine Runde endet, sobald ein Team ", "A rodada termina quando uma dupla chega a ") + targetValue + " " + unitLabel + tx(" erreicht.", ".")}</div>
              <div>{tx("Es gewinnt, wer insgesamt die meisten ", "Vence quem tiver mais ")}{unitLabel}{tx(" hat. Bei Gleichstand zählen Differenz und danach Siege.", " no total. Em caso de empate, contam o saldo e depois as vitórias.")}</div>
            </div>
          )}
        </div>

        {isOrg && renderCoSection()}
      </div>
    );
  };

  return (
    <div ref={appRootRef} style={{ ...rootStyle, position: "relative" }}>
      <style>{`
.pp-land-only { display: none; }
@keyframes ppRoundOut { from { transform: translateY(0); opacity: 1; } to { transform: translateY(-100%); opacity: 0; } }
@keyframes ppRoundIn { from { transform: translateY(60%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
.pp-round-out { animation: ppRoundOut 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.pp-round-in { animation: ppRoundIn 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .pp-round-out { display: none !important; animation: none !important; }
  .pp-round-in { animation: none !important; }
}
@media (min-width: 768px) {
  .pp-frame { max-width: 1020px !important; }
  .pp-split { display: grid; grid-template-columns: minmax(250px, 42%) 1fr; gap: 12px; align-items: start; }
  .pp-stand { grid-column: 1; grid-row: 1; }
  .pp-matches { grid-column: 2; grid-row: 1; }
  .pp-land-only { display: block; }
  .pp-gscroll { max-height: 260px !important; }
  .pp-gscroll-single { max-height: 640px !important; }
}
@media (min-width: 1024px) {
  .pp-gscroll { max-height: 320px !important; }
  .pp-gscroll-single { max-height: 760px !important; }
}
@media (orientation: landscape) and (max-height: 520px) and (min-width: 560px) {
  .pp-gscroll { max-height: 118px !important; }
  .pp-gscroll-single { max-height: 230px !important; }
}
.pp-group-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
@media (orientation: landscape) and (min-width: 560px), (min-width: 900px) {
  .pp-group-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
input[type=number] { -moz-appearance: textfield; appearance: textfield; }
.pp-step { flex-wrap: nowrap !important; }
@media (orientation: landscape) and (min-width: 560px), (min-width: 900px) {
  .pp-frame { max-width: 1020px !important; }
  .pp-outer { padding: 10px 12px 20px !important; }
  .pp-header { margin-bottom: 8px !important; padding-bottom: 6px !important; }
  .pp-status { margin-bottom: 6px !important; }
  .pp-split { display: grid; grid-template-columns: minmax(250px, 42%) 1fr; gap: 12px; align-items: start; }
  .pp-stand { grid-column: 1; grid-row: 1; }
  .pp-matches { grid-column: 2; grid-row: 1; }
  .pp-land-only { display: block; }
  .pp-card { padding: 10px 12px !important; margin-bottom: 10px !important; border-radius: 12px !important; }
  .pp-stand > div:first-child { font-size: 14px !important; margin-bottom: 4px !important; }
  .pp-stand table { font-size: 13px !important; }
  .pp-stand th, .pp-stand td { padding: 3px 5px !important; }
  .pp-mhead { margin-bottom: 6px !important; }
  .pp-mhead > div:first-child { font-size: 15px !important; }
  .pp-mgrid { grid-template-columns: 1fr !important; gap: 6px !important; }
  .pp-match { padding: 7px 9px !important; margin-bottom: 0 !important; border-radius: 10px !important; }
  .pp-match > .pp-court { margin-bottom: 3px !important; }
  .pp-match .pp-sb, .pp-match .pp-si { height: 30px !important; }
  .pp-match .pp-si { font-size: 18px !important; }
  .pp-match .pp-swap { width: 30px !important; min-width: 30px !important; height: 30px !important; }
  .pp-match .pp-scorerow { margin-top: 5px !important; }
}
@media (orientation: landscape) and (max-height: 520px) and (min-width: 560px) {
  .pp-logo svg { width: 34px !important; height: 34px !important; }
  .pp-header { margin-bottom: 6px !important; padding-bottom: 4px !important; }
  .pp-online { margin-bottom: 4px !important; }
  .pp-status { margin-bottom: 4px !important; }
  .pp-hint { display: none !important; }
  .pp-podium { padding: 6px 10px !important; margin-bottom: 8px !important; }
  .pp-podium > div:first-child { margin-bottom: 4px !important; font-size: 14px !important; }
  .pp-podium > div:last-child > div { padding: 4px 6px !important; }
}
@media (orientation: landscape) and (max-height: 520px) and (min-width: 560px) {
  .pp-match { padding: 5px 8px !important; }
  .pp-court { margin-bottom: 2px !important; }
  .pp-court span { font-size: 11px !important; padding: 1px 8px !important; }
  .pp-teams > div > div { font-size: 13px !important; line-height: 1.2 !important; }
  .pp-teams span { font-size: 20px !important; }
  .pp-stand td, .pp-stand th { padding: 2px 5px !important; }
}
`}</style>
      {/* Prototyp-Steuerung: nur im Prototyp, in der echten App nicht sichtbar */}
      <div
        style={{
          background: "#1F232B",
          borderBottom: "1px solid #3A404C",
          color: "#E5E7EB",
          padding: "7px 16px",
        }}
      >
        <div
          style={{
            maxWidth: 1240,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "#9CA3AF", textTransform: "uppercase" }}>
            {tx("Prototyp-Ansicht, in der echten App nicht sichtbar", "Visualização do protótipo, não aparece no app real")}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(
              [
                { id: "viewer", label: tx("Zuschauer", "Espectador") },
                { id: "organizer", label: tx("Organisator", "Organizador") },
                { id: "superadmin", label: "Super-Admin" },
              ] as Array<{ id: RoleId; label: string }>
            ).map((r) => (
              <button key={r.id} type="button" onClick={() => handleRoleChange(r.id)} style={{
                    background: role === r.id ? "#F78812" : "transparent",
                    color: role === r.id ? "#111827" : "#E5E7EB",
                    border: "1px solid " + (role === r.id ? "#F78812" : "#4B5563"),
                    borderRadius: 999,
                    padding: "4px 12px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}>
                {r.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.06em" }}>{tx("Phase", "Fase")}</span>
            {(
              [
                { id: "upcoming", label: tx("Vor Start", "Antes do início") },
                { id: "live", label: tx("Läuft", "Em andamento") },
                { id: "finished", label: tx("Abgeschlossen", "Encerrado") },
              ] as Array<{ id: Phase; label: string }>
            ).map((p) => (
              <button key={p.id} type="button" onClick={() => handleDemoPhase(p.id)} style={{
                    background: phase === p.id ? "#D8F028" : "transparent",
                    color: phase === p.id ? "#111827" : "#E5E7EB",
                    border: "1px solid " + (phase === p.id ? "#D8F028" : "#4B5563"),
                    borderRadius: 999,
                    padding: "4px 12px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="pp-outer" style={{ padding: view === "tv" ? "18px 22px 28px" : "18px 16px 36px" }}>
      <div className="pp-frame" style={containerStyle}>
        {/* App-Header der echten Parahyba-Padel-App */}
        <div
          className="pp-header"
          data-app-header="1"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 8,
            paddingBottom: 7,
            borderBottom: "1px solid rgba(247, 136, 18, 0.35)",
            minWidth: 0,
          }}
        >
          <span className="pp-logo" style={{ display: "inline-flex", flexShrink: 0 }}><ParahybaLogo size={38} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              data-header-club="1"
              style={{
                fontSize: 9,
                letterSpacing: "0.02em",
                color: "#FF9B1A",
                fontWeight: 800,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                lineHeight: 1.25,
              }}
            >
              PARAHYBA PADEL · JOÃO PESSOA
            </div>
            <div
              data-header-title="1"
              style={{
                fontSize: view === "tv" ? 22 : 17,
                fontWeight: 900,
                fontStyle: "italic",
                lineHeight: 1.15,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {appPage === "system"
                ? tx("Systemstatus / Limits", "Estado do sistema / Limites")
                : appPage === "photos"
                  ? tx("Fotos verwalten", "Gerenciar fotos")
                  : appPage === "cache"
                    ? tx("Cache & Aktualisierung", "Cache e atualização")
                    : appPage === "versions"
                      ? tx("Versionshistorie", "Histórico de versões")
                      : view === "overview"
                        ? tx("Turniere", "Torneios")
                        : view === "setup"
                          ? tx("Neues Turnier", "Novo torneio")
                          : titleLabel(title)}
            </div>
            {appPage ? (
              <div data-header-info="1" style={{ fontSize: 11, color: "#C9D8F5", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: 1.3 }}>
                {appPage === "versions" ? tx("Alle Versionen der App", "Todas as versões do app") : tx("Gilt für die ganze App", "Vale para o app inteiro")}
              </div>
            ) : view !== "overview" && view !== "setup" && (
              <div data-header-info="1" style={{ fontSize: 11, color: "#C9D8F5", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: 1.3 }}>
                {(format === "americano" ? "Americano" : "Mexicano") + " · " + targetLabel + " · " + courtNames.length + " " + (courtNames.length === 1 ? tx("Platz", "quadra") : tx("Plätze", "quadras"))}
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <div style={{ position: "relative", flexShrink: 0 }}>
              <button
                type="button"
                data-lang-button="1"
                onClick={() => setLangMenuOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={langMenuOpen}
                aria-label={tx("Sprache", "Idioma")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  height: 38,
                  padding: "0 8px",
                  borderRadius: 10,
                  border: "1.5px solid #F78812",
                  background: langMenuOpen ? "#F78812" : "transparent",
                  color: langMenuOpen ? "#051338" : "#FFFFFF",
                  fontSize: 12,
                  fontWeight: 900,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <span aria-hidden="true" style={{ fontSize: 15 }}>{lang === "pt" ? "🇧🇷" : "🇩🇪"}</span>
                {lang.toUpperCase()}
                <span aria-hidden="true" style={{ fontSize: 10 }}>▾</span>
              </button>
              {langMenuOpen && (
                <div
                  data-lang-menu="1"
                  role="listbox"
                  style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, zIndex: 900, minWidth: 190, background: "#0A1F56", border: "1.5px solid #F78812", borderRadius: 12, padding: 5, boxShadow: "0 12px 28px rgba(0,0,0,0.5)", display: "grid", gap: 3 }}
                >
                  {([
                    { code: "de", flag: "🇩🇪", label: "DE · Deutsch", soon: false },
                    { code: "pt", flag: "🇧🇷", label: "PT · Português", soon: false },
                    { code: "en", flag: "🇬🇧", label: tx("EN · English (bald)", "EN · English (em breve)"), soon: true },
                    { code: "es", flag: "🇪🇸", label: tx("ES · Español (bald)", "ES · Español (em breve)"), soon: true },
                  ] as Array<{ code: string; flag: string; label: string; soon: boolean }>).map((o) => {
                    const active = !o.soon && lang === o.code;
                    return (
                      <button
                        key={o.code}
                        type="button"
                        role="option"
                        data-lang-option={o.code}
                        aria-selected={active}
                        aria-disabled={o.soon}
                        onClick={() => {
                          if (o.soon) {
                            showToast(tx("Diese Sprache folgt später.", "Este idioma chegará em breve."));
                            return;
                          }
                          setLang(o.code as Lang);
                          setLangMenuOpen(false);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          width: "100%",
                          minHeight: 38,
                          padding: "6px 9px",
                          borderRadius: 9,
                          border: "none",
                          background: active ? "rgba(247, 136, 18, 0.25)" : "transparent",
                          color: o.soon ? "rgba(201, 216, 245, 0.55)" : "#FFFFFF",
                          fontSize: 13,
                          fontWeight: 800,
                          cursor: o.soon ? "not-allowed" : "pointer",
                          textAlign: "left",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <span aria-hidden="true" style={{ fontSize: 16 }}>{o.flag}</span>
                        <span style={{ flex: 1 }}>{o.label}</span>
                        {active && <span style={{ color: "#D8F028" }}>✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={tx("Menü öffnen", "Abrir menu")}
              aria-expanded={menuOpen}
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                border: "1.5px solid #F78812",
                background: menuOpen ? "#F78812" : "#0A1F56",
                color: menuOpen ? "#051338" : "#FFFFFF",
                fontSize: 21,
                fontWeight: 900,
                cursor: "pointer",
                flexShrink: 0,
                padding: 0,
              }}
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>

        {menuOpen && role === "viewer" && (
          <div
            style={{
              background: "#071947",
              border: "1.5px solid #F78812",
              borderRadius: 14,
              padding: 10,
              marginBottom: 14,
              display: "grid",
              gap: 6,
            }}
          >
            <div style={{ fontSize: 11, color: "#C9D8F5", fontWeight: 700, padding: "2px 8px 4px" }}>
              {tx("MENÜ", "MENU")}
            </div>
            {renderMenuCurrent()}
            {renderMenuTv()}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setAccessInfoOpen(true);
              }}
              style={{
                textAlign: "left",
                background: "rgba(10, 31, 86, 0.8)",
                border: "1px solid rgba(247, 136, 18, 0.35)",
                borderRadius: 10,
                padding: "10px 12px",
                color: "#FFFFFF",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14 }}>{"🔗 " + tx("Organisator-Zugang", "Acesso de organizador")}</div>
              <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{tx("Einmal-Link oder QR-Code", "Link único ou código QR")}</div>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setInstallOpen(true);
              }}
              style={{
                textAlign: "left",
                background: "rgba(10, 31, 86, 0.8)",
                border: "1px solid rgba(247, 136, 18, 0.35)",
                borderRadius: 10,
                padding: "10px 12px",
                color: "#FFFFFF",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14 }}>{"📲 " + tx("App installieren", "Instalar app")}</div>
              <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{tx("Auf den Homescreen", "Adicionar à tela inicial")}</div>
            </button>
            {renderMenuVersionLink()}
          </div>
        )}
        {role === "viewer" && accessInfoOpen && renderAccessInfo()}

        {menuOpen && role !== "viewer" && (
          <div
            style={{
              background: "#071947",
              border: "1.5px solid #F78812",
              borderRadius: 14,
              padding: 10,
              marginBottom: 14,
              display: "grid",
              gap: 6,
            }}
          >
            <div style={{ fontSize: 11, color: "#C9D8F5", fontWeight: 700, padding: "2px 8px 4px" }}>
              {tx("MENÜ", "MENU")} · {role === "superadmin" ? "SUPER-ADMIN" : tx("ORGANISATOR", "ORGANIZADOR")}
            </div>
            {renderMenuCurrent()}
            {renderMenuTv()}
            {(
              [
                { id: "setup", label: tx("Neues Turnier erfassen", "Criar novo torneio"), detail: tx("Name, Datum, Zeiten, Format, Teilnehmer", "Nome, data, horários, formato, participantes") },
                {
                  id: "overview",
                  label: tx("Turniere", "Torneios"),
                  detail:
                    role === "superadmin"
                      ? tx("Alle Club-Turniere und Test-Turniere", "Todos os torneios do clube e de teste")
                      : tx("Übersicht und bereits gespielte Club-Turniere", "Visão geral e torneios do clube já jogados"),
                },
              ] as Array<{ id: ViewId; label: string; detail: string }>
            ).map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAppPage(null);
                    setView(item.id);
                    setMenuOpen(false);
                  }}
                  style={{
                    textAlign: "left",
                    background: active ? "rgba(247, 136, 18, 0.22)" : "rgba(10, 31, 86, 0.8)",
                    border: active ? "1.5px solid #FF9B1A" : "1px solid rgba(247, 136, 18, 0.35)",
                    borderRadius: 10,
                    padding: "10px 12px",
                    color: "#FFFFFF",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{item.label}</div>
                  <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{item.detail}</div>
                </button>
              );
            })}
            <button
              type="button"
              data-menu-invite="1"
              onClick={openInviteSheet}
              style={{
                textAlign: "left",
                background: "rgba(10, 31, 86, 0.8)",
                border: "1px solid rgba(216, 240, 40, 0.55)",
                borderRadius: 10,
                padding: "10px 12px",
                color: "#FFFFFF",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14 }}>{"🔗 " + tx("Organisator einladen", "Convidar organizador")}</div>
              <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{tx("Einmal-Link oder QR-Code für Co-Organisatoren", "Link único ou código QR para co-organizadores")}</div>
            </button>
            <button
              type="button"
              data-menu-sys="1"
              onClick={() => {
                setMenuOpen(false);
                setAppPage("system");
                setMenuOpen(false);
              }}
              style={{
                textAlign: "left",
                background: "rgba(10, 31, 86, 0.8)",
                border: "1px solid rgba(247, 136, 18, 0.35)",
                borderRadius: 10,
                padding: "10px 12px",
                color: "#FFFFFF",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14 }}>{"📊 " + tx("Systemstatus / Limits", "Estado do sistema / Limites")}</div>
              <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{tx("Gratis-Limits: Speicher, Abfragen, Requests, Fotos", "Limites gratuitos: armazenamento, consultas, requisições, fotos")}</div>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setInstallOpen(true);
              }}
              style={{
                textAlign: "left",
                background: "rgba(10, 31, 86, 0.8)",
                border: "1px solid rgba(247, 136, 18, 0.35)",
                borderRadius: 10,
                padding: "10px 12px",
                color: "#FFFFFF",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 14 }}>{"📲 " + tx("App installieren", "Instalar app")}</div>
              <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{tx("Auf den Homescreen", "Adicionar à tela inicial")}</div>
            </button>
            {renderMenuVersionLink()}
          </div>
        )}

        {installOpen && renderInstallModal()}

        {loggedInAs && role === "organizer" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              background: "rgba(216, 240, 40, 0.1)",
              border: "1px solid rgba(216, 240, 40, 0.5)",
              borderRadius: 12,
              padding: "7px 12px",
              marginBottom: 14,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span>{"🔑 " + tx("Als Co-Organisator angemeldet: ", "Conectado como co-organizador: ")}{loggedInAs}</span>
            <button type="button" onClick={handleCoLogout} style={{ ...pillBtn(false), padding: "4px 10px", fontSize: 12 }}>
              {tx("Abmelden", "Sair")}
            </button>
          </div>
        )}

        {activeIsTest && role === "superadmin" && view !== "overview" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              background: "rgba(216, 240, 40, 0.12)",
              border: "1.5px dashed #D8F028",
              borderRadius: 12,
              padding: "8px 12px",
              marginBottom: 14,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span>
              <strong style={{ color: "#D8F028" }}>{tx("TEST-TURNIER", "TORNEIO DE TESTE")}</strong>{tx(" · nur für den Super-Admin sichtbar", " · visível somente para o Super-Admin")}
            </span>
            <button type="button" onClick={() => setView("overview")} style={pillBtn(false)}>
              {tx("Zur Übersicht", "Voltar à visão geral")}
            </button>
          </div>
        )}

        {role !== "viewer" && view !== "tv" && (
          <div className="pp-online" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, fontSize: 12, fontWeight: 700, color: "#C9D8F5", margin: "-4px 2px 12px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: online ? "#D8F028" : "#FF9B1A", display: "inline-block" }} />
              {online
                ? tx("Online · synchronisiert", "Online · sincronizado")
                : tx("Offline · ", "Offline · ") + pendingChanges + tx(" offen", " pendente(s)")}
            </span>
            <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
              {!online && (
                <button type="button" onClick={handleSyncNow} style={{ background: "transparent", border: "none", color: "#D8F028", fontWeight: 800, fontSize: 12, cursor: "pointer", padding: 0 }}>
                  {tx("Jetzt synchronisieren", "Sincronizar agora")}
                </button>
              )}
              <button type="button" onClick={online ? handleGoOffline : handleGoOnline} style={{ background: "transparent", border: "none", color: "#C9D8F5", fontWeight: 700, fontSize: 12, cursor: "pointer", padding: 0, textDecoration: "underline" }}>
                {online ? tx("Offline testen", "Testar offline") : tx("Zurück auf Online", "Voltar para online")}
              </button>
            </span>
          </div>
        )}

        {toast ? (
          <div
            style={{
              background: "rgba(216, 240, 40, 0.16)",
              border: "1.5px solid #D8F028",
              color: "#FFFFFF",
              borderRadius: 12,
              padding: "9px 14px",
              marginBottom: 14,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {toast}
          </div>
        ) : null}

        {!appPage && (view === "live" || view === "public" || (role === "viewer" && view !== "tv")) && renderUnifiedTournament()}

        {!appPage && view === "setup" && role !== "viewer" && (
          <div>
            <div style={cardStyle}>
              <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 12 }}>
                {tx("TURNIER EINRICHTEN", "CONFIGURAR TORNEIO")}
              </div>

              {renderTemplateBar()}

              <div data-setup-section="1" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 20 }}>
                <div>
                  <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Turniername", "Nome do torneio")}</div>
                  <input
                    type="text"
                    value={title}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1.5px solid rgba(247, 136, 18, 0.6)",
                      background: "#071947",
                      color: "#FFFFFF",
                      fontSize: 14,
                      fontWeight: 700,
                    }}
                  />
                </div>
              <div data-setup-datetime="1" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, rowGap: 12, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Datum (Kalender)", "Data (calendário)")}</div>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setStartDate(e.target.value)}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1.5px solid rgba(247, 136, 18, 0.6)",
                      background: "#071947",
                      color: "#FFFFFF",
                      fontSize: 14,
                      fontWeight: 700,
                      colorScheme: "dark",
                    }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Startzeit (Uhrzeit)", "Hora de início")}</div>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setStartTime(e.target.value)}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1.5px solid rgba(247, 136, 18, 0.6)",
                      background: "#071947",
                      color: "#FFFFFF",
                      fontSize: 14,
                      fontWeight: 700,
                      colorScheme: "dark",
                    }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Endzeit (optional)", "Hora de término (opcional)")}</div>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setEndTime(e.target.value)}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1.5px solid rgba(247, 136, 18, 0.6)",
                      background: "#071947",
                      color: "#FFFFFF",
                      fontSize: 14,
                      fontWeight: 700,
                      colorScheme: "dark",
                    }}
                  />
                </div>
              </div>

              <div data-setup-section="1" style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 0 }}>
                  {tx("Geplant: ", "Programado: ")}{scheduleLabel}
                </div>
              </div>
              </div>

              <div data-setup-section="1" style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Turnierformat", "Formato do torneio")}</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" onClick={() => setFormat("americano")} style={pillBtn(format === "americano")}>
                    {tx("Americano (fester Plan)", "Americano (tabela fixa)")}
                  </button>
                  <button type="button" onClick={() => setFormat("mexicano")} style={pillBtn(format === "mexicano")}>
                    {tx("Mexicano (dynamisch)", "Mexicano (dinâmico)")}
                  </button>
                </div>
                {renderAlgoSetup()}
                {renderAmSetup()}
              </div>

              <div data-setup-section="1" style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Zählweise", "Forma de contagem")}</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                  <button type="button" onClick={() => setScoreUnit("games")} style={pillBtn(scoreUnit === "games")}>{tx("Games (Standard)", "Games (padrão)")}</button>
                  <button type="button" onClick={() => setScoreUnit("points")} style={pillBtn(scoreUnit === "points")}>{tx("Punkte", "Pontos")}</button>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button type="button" onClick={() => handleScoreModeChange("total")} style={pillBtn(scoreMode === "total")}>{tx("Gesamtanzahl", "Total")}</button>
                  <button type="button" onClick={() => handleScoreModeChange("target")} style={pillBtn(scoreMode === "target")}>{tx("Gewinnzahl (bis X)", "Até X para vencer")}</button>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={targetInput}
                    onChange={handleTargetChange}
                    onBlur={handleTargetBlur}
                    aria-label={tx("Zielwert", "Valor alvo")}
                    style={{
                      width: 84,
                      padding: "8px 10px",
                      borderRadius: 10,
                      border: "1.5px solid #F78812",
                      background: "#071947",
                      color: "#FFFFFF",
                      fontSize: 15,
                      fontWeight: 800,
                    }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 800, color: "#D8F028" }}>{targetLabel}</span>
                </div>
                <div data-setup-score-note="1" style={{ fontSize: 12, color: "#C9D8F5", marginTop: 10, lineHeight: 1.45 }}>
                  {scoreMode === "total"
                    ? tx("Beide Teams spielen zusammen genau ", "As duas duplas jogam juntas exatamente ") + targetValue + " " + unitLabel + tx(". Im Turniertag ergänzt sich das Gegnerteam automatisch.", ". No dia do torneio, a dupla adversária é completada automaticamente.")
                    : tx("Es spielt, wer zuerst ", "Vence quem chegar primeiro a ") + targetValue + " " + unitLabel + tx(" erreicht. Beide Teams werden unabhängig eingegeben.", ". As duas duplas são lançadas separadamente.")}
                </div>
              </div>

              <div data-setup-section="1" style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Gruppen (optional)", "Grupos (opcional)")}</div>
                <div style={{ display: "grid", gap: 6, marginBottom: 8 }}>
                  {groupDefs.map((g) => (
                    <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <input
                        type="checkbox"
                        checked={g.active}
                        onChange={() => handleToggleGroup(g.id)}
                        aria-label={g.name + tx(" aktiv", " ativo")}
                        style={{ width: 20, height: 20, accentColor: "#F78812", flexShrink: 0 }}
                      />
                      <input
                        type="text"
                        value={g.name}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => handleRenameGroup(g.id, e.target.value)}
                        aria-label={tx("Gruppenname ", "Nome do grupo ") + g.name}
                        style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "8px 10px", borderRadius: 10, border: g.active ? "1.5px solid #F78812" : "1.5px solid rgba(247, 136, 18, 0.4)", background: "#071947", color: g.active ? "#FFFFFF" : "#C9D8F5", fontSize: 14, fontWeight: 700 }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveGroup(g.id)}
                        aria-label={tx("Gruppe entfernen: ", "Remover grupo: ") + g.name}
                        title={tx("Gruppe entfernen", "Remover grupo")}
                        style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 10, border: "1px solid rgba(201, 216, 245, 0.4)", background: "transparent", color: "#C9D8F5", fontSize: 16, fontWeight: 800, cursor: "pointer" }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 8, marginBottom: 8, minWidth: 0 }}>
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setNewGroupName(e.target.value)}
                    onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddGroup();
                      }
                    }}
                    placeholder={tx("Neue Gruppe", "Novo grupo")}
                    aria-label={tx("Name der neuen Gruppe", "Nome do novo grupo")}
                    style={{ flex: 1, minWidth: 0, boxSizing: "border-box", padding: "9px 11px", borderRadius: 10, border: "1.5px solid rgba(216, 240, 40, 0.5)", background: "#071947", color: "#FFFFFF", fontSize: 14 }}
                  />
                  <button type="button" onClick={handleAddGroup} style={{ ...pillBtn(false), whiteSpace: "nowrap", flexShrink: 0, border: "1.5px solid #D8F028", color: "#D8F028" }}>
                    {tx("+ Gruppe", "+ Grupo")}
                  </button>
                </div>
                <div style={{ fontSize: 12, color: "#C9D8F5" }}>{groupsActive ? tx("Nur innerhalb der Gruppe, je Gruppe eine Tabelle. ", "Somente dentro do grupo, uma classificação por grupo. ") + groupLabel : tx("Ohne Gruppen spielen alle zusammen.", "Sem grupos, todos jogam juntos.")}</div>
              </div>

              <div data-setup-section="1" style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 8, fontWeight: 700 }}>{tx("Plätze (Quadras)", "Quadras")}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <button type="button" onClick={() => handleCourtCount(-1)} style={scoreBtn}>-</button>
                  <span style={{ fontWeight: 900, fontSize: 16, minWidth: 70, textAlign: "center" }}>{courtNames.length} {courtNames.length === 1 ? tx("Platz", "quadra") : tx("Plätze", "quadras")}</span>
                  <button type="button" onClick={() => handleCourtCount(1)} style={scoreBtn}>+</button>
                  <span style={{ fontSize: 12, color: "#C9D8F5" }}>{tx("1 bis 8 Plätze", "1 a 8 quadras")}</span>
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {courtNames.map((name, i) => {
                    const link = (courtStreams[i] ?? "").trim();
                    const invalid = link.length > 0 && !isHttpsUrl(link);
                    return (
                      <div key={i} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8 }}>
                        <input
                          type="text"
                          value={name}
                          onChange={(e: ChangeEvent<HTMLInputElement>) => handleCourtName(i, e.target.value)}
                          placeholder={"Quadra " + (i + 1)}
                          aria-label={tx("Name von Platz ", "Nome da quadra ") + (i + 1)}
                        style={{
                          width: "100%",
                          boxSizing: "border-box",
                          padding: "9px 11px",
                          borderRadius: 10,
                          border: "1.5px solid rgba(247, 136, 18, 0.6)",
                          background: "#071947",
                          color: "#FFFFFF",
                          fontSize: 13,
                          fontWeight: 700,
                        }}
                        />
                        <div>
                          <input
                            type="url"
                            inputMode="url"
                            value={courtStreams[i] ?? ""}
                            onChange={(e: ChangeEvent<HTMLInputElement>) => handleCourtStream(i, e.target.value)}
                            placeholder={tx("Livestream-Link (optional)", "Link da transmissão ao vivo (opcional)") + " · https://youtube.com/live/..."}
                            aria-label={tx("Livestream-Link (optional) für Platz ", "Link da transmissão ao vivo (opcional) da quadra ") + (i + 1)}
                            style={{
                              width: "100%",
                              boxSizing: "border-box",
                              padding: "9px 11px",
                              borderRadius: 10,
                              border: invalid ? "1.5px solid #FDA4AF" : "1.5px solid rgba(216, 240, 40, 0.45)",
                              background: "#071947",
                              color: "#FFFFFF",
                              fontSize: 13,
                            }}
                          />
                          {invalid && (
                            <div style={{ fontSize: 11, color: "#FDA4AF", marginTop: 3 }}>{tx("Nur https://-Links werden angezeigt.", "Somente links https:// são exibidos.")}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {renderCourtPriorities()}
            </div>

            <div style={cardStyle}>
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>
                  {tx("TEILNEHMER", "PARTICIPANTES")} · {courtNames.length} {courtNames.length === 1 ? tx("PLATZ", "QUADRA") : tx("PLÄTZE", "QUADRAS")}
                </div>
                {groupsActive && <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 2 }}>{groupLabel}</div>}
              </div>

              <div style={{ marginBottom: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(130px, 1fr))", gap: 8, maxWidth: 420 }}>
                  <div>
                    <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 5, fontWeight: 700 }}>{tx("Min. Spieler (optional)", "Mín. de jogadores (opcional)")}</div>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      inputMode="numeric"
                      value={minPlayers}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setMinPlayers(e.target.value.replace(/\D/g, "").slice(0, 2))}
                      placeholder="4"
                      readOnly={super8On}
                      aria-label={tx("Min. Spieler (optional)", "Mín. de jogadores (opcional)")}
                      style={{ width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 10, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#071947", color: "#FFFFFF", fontSize: 14, fontWeight: 700 }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 5, fontWeight: 700 }}>{tx("Max. Spieler (optional)", "Máx. de jogadores (opcional)")}</div>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      inputMode="numeric"
                      value={maxPlayers}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setMaxPlayers(e.target.value.replace(/\D/g, "").slice(0, 2))}
                      placeholder="16"
                      readOnly={super8On}
                      aria-label={tx("Max. Spieler (optional)", "Máx. de jogadores (opcional)")}
                      style={{ width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 10, border: "1.5px solid rgba(247, 136, 18, 0.6)", background: "#071947", color: "#FFFFFF", fontSize: 14, fontWeight: 700 }}
                    />
                  </div>
                </div>
                {playerLimitHints.length > 0 && (
                  <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
                    {playerLimitHints.map((h) => (
                      <div key={h} style={{ fontSize: 12, fontWeight: 700, color: "#FF9B1A" }}>{"⚠ " + h}</div>
                    ))}
                  </div>
                )}
              </div>

              <div
                data-player-counter="1"
                style={{ background: counterWarn ? "rgba(247, 136, 18, 0.16)" : "rgba(216, 240, 40, 0.08)", border: "1.5px solid " + (counterWarn ? "#F78812" : "rgba(216, 240, 40, 0.45)"), borderRadius: 12, padding: "9px 12px", marginBottom: 10 }}
              >
                <div data-counter-tone={counterWarn ? "orange" : "green"} style={{ fontSize: 15, fontWeight: 900, color: counterWarn ? "#FF9B1A" : "#D8F028" }}>
                  {maxLimit === null
                    ? players.length + tx(" Spieler erfasst", " jogadores cadastrados") + (belowMin ? tx(" · noch ", " · faltam ") + ((minLimit ?? 0) - players.length) + tx(" bis Minimum", " para o mínimo") : "")
                    : players.length + tx(" von ", " de ") + maxLimit + tx(" Spielern erfasst", " jogadores cadastrados") + (players.length > maxLimit ? tx(" · Maximum überschritten", " · máximo excedido") : maxReached ? tx(" · Maximum erreicht", " · máximo atingido") : " · " + (maxLimit - players.length) + tx(" frei", " vaga(s)")) + (belowMin ? tx(" · noch ", " · faltam ") + ((minLimit ?? 0) - players.length) + tx(" bis Minimum", " para o mínimo") : "")}
                </div>
                {(maxLimit !== null || minLimit !== null) && (
                  <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.12)", marginTop: 7, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: Math.min(100, Math.round((players.length / Math.max(1, maxLimit ?? minLimit ?? 1)) * 100)) + "%", background: counterWarn ? "#F78812" : "#D8F028", borderRadius: 999 }} />
                  </div>
                )}
                {!super8On && maxLimit !== null && players.length > maxLimit && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#FF9B1A", marginTop: 6 }}>
                    {tx("Bitte Maximum erhöhen oder Spieler entfernen. Start und weitere Zugänge sind gesperrt.", "Aumente o máximo ou remova jogadores. O início e novas entradas estão bloqueados.")}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 8, marginBottom: 12, minWidth: 0 }}>
                <input
                  type="text"
                  value={newPlayer}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setNewPlayer(e.target.value)}
                  onKeyDown={handlePlayerKeyDown}
                  placeholder={tx("Spielername eingeben", "Digite o nome do jogador")}
                  disabled={maxReached}
                  aria-label={tx("Spielername eingeben", "Digite o nome do jogador")}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    boxSizing: "border-box",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1.5px solid rgba(247, 136, 18, 0.6)",
                    background: "#071947",
                    color: "#FFFFFF",
                    fontSize: 14,
                    opacity: maxReached ? 0.55 : 1,
                  }}
                />
                <button type="button" onClick={handleAddPlayer} disabled={maxReached} aria-disabled={maxReached} style={{ ...actionBtn, whiteSpace: "nowrap", flexShrink: 0, opacity: maxReached ? 0.45 : 1, cursor: maxReached ? "not-allowed" : "pointer" }}>
                  {tx("+ Hinzufügen", "+ Adicionar")}
                </button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (maxReached) {
                      showToast(maxReachedMsg);
                      return;
                    }
                    openScan("setup");
                  }}
                  aria-disabled={maxReached}
                  style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028", whiteSpace: "nowrap", opacity: maxReached ? 0.45 : 1 }}
                >
                  {"📷 " + tx("Screenshot / Foto", "Print / foto")}
                </button>
              </div>
              {scanTarget === "setup" && renderScanPanel()}

              {groupsActive ? (
                renderGroupedPlayers()
              ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginBottom: 16 }}>
                {players.map((p, i) => (
                  <div
                    key={p}
                    data-player-card="1"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      boxSizing: "border-box",
                      minWidth: 0,
                      overflow: "hidden",
                      background: "#0A1F56",
                      border: "1px solid rgba(247, 136, 18, 0.45)",
                      borderRadius: 10,
                      padding: "7px 8px",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                      <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        <span style={{ color: "#FF9B1A", marginRight: 5 }}>{i + 1}.</span>
                        {p}
                      </span>
                      {format === "americano" && amAlgo === "team" && (
                        <span data-team-badge={Math.floor(i / 2) + 1} style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 900, padding: "1px 5px", borderRadius: 999, background: i + 1 < players.length || i % 2 === 1 ? "rgba(216, 240, 40, 0.16)" : "rgba(247, 136, 18, 0.2)", color: i + 1 < players.length || i % 2 === 1 ? "#D8F028" : "#FF9B1A" }}>
                          {i + 1 < players.length || i % 2 === 1 ? "T" + (Math.floor(i / 2) + 1) : tx("frei", "livre")}
                        </span>
                      )}
                      {format === "americano" && amAlgo === "mixed" && (
                        <button
                          type="button"
                          data-pool-toggle={p}
                          onClick={() => togglePlayerPool(p, i)}
                          aria-label={p + " " + tx("Topf wechseln", "trocar pote")}
                          style={{ flexShrink: 0, fontSize: 11, fontWeight: 900, padding: "2px 7px", borderRadius: 999, border: poolOfPlayer(p, i) === "A" ? "1px solid #D8F028" : "1px solid #FF9B1A", background: poolOfPlayer(p, i) === "A" ? "rgba(216, 240, 40, 0.16)" : "rgba(247, 136, 18, 0.16)", color: poolOfPlayer(p, i) === "A" ? "#D8F028" : "#FF9B1A", cursor: "pointer" }}
                        >
                          {poolOfPlayer(p, i)}
                        </button>
                      )}
                      <button
                        type="button"
                        data-remove-player="1"
                        onClick={() => handleRemovePlayer(p)}
                        style={{
                          flexShrink: 0,
                          width: 26,
                          height: 26,
                          borderRadius: 8,
                          background: "rgba(255,255,255,0.06)",
                          border: "none",
                          color: "#C9D8F5",
                          cursor: "pointer",
                          fontWeight: 800,
                          fontSize: 15,
                          lineHeight: 1,
                        }}
                        aria-label={p + tx(" entfernen", " remover")}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              )}

              {startBlockMsg && (
                <div data-start-block="1" role="alert" style={{ marginBottom: 8, padding: "10px 12px", borderRadius: 10, border: "1.5px solid #FF9B1A", background: "rgba(247, 136, 18, 0.14)", color: "#FF9B1A", fontWeight: 800, fontSize: 13 }}>
                  {startBlockMsg}
                </div>
              )}
              {mergeOpen && renderMergeDialog()}
              {super8Bad && (
                <div data-super8-warn="1" role="alert" style={{ marginBottom: 8, padding: "10px 12px", borderRadius: 10, border: "1.5px solid #FF9B1A", background: "rgba(247, 136, 18, 0.14)", color: "#FF9B1A", fontWeight: 800, fontSize: 13 }}>
                  {super8Warn}
                </div>
              )}
              <button type="button" data-prepare-btn="1" disabled={super8Bad} aria-disabled={super8Bad} onClick={requestPrepareTournament} style={{ ...actionBtn, width: "100%", padding: "13px 16px", fontSize: 15, opacity: super8Bad ? 0.45 : 1, cursor: super8Bad ? "not-allowed" : "pointer" }}>
                {tx("Turnier vorbereiten (Runde 1)", "Preparar torneio (rodada 1)")}
              </button>
            </div>

            {renderCoSection()}
          </div>
        )}

        {false && view === "live" && role !== "viewer" && (
          <div>
            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 12, color: "#D8F028", fontWeight: 800, letterSpacing: "0.08em" }}>
                    {tx("LIVE-EINGABE · ORGANISATOR", "LANÇAMENTO AO VIVO · ORGANIZADOR")}
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 900, fontStyle: "italic" }}>
                    {tx("RUNDE", "RODADA")} {currentRound} ({format === "americano" ? "AMERICANO" : "MEXICANO"}){randomBadge(currentRound)}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" onClick={handleGenerateNextRound} style={actionBtn}>
                    {tx("Nächste Runde generieren", "Gerar próxima rodada")}
                  </button>
                  {format === "mexicano" && (
                    <button type="button" onClick={handleGenerateRandomRound} style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028" }}>
                      {"🎲 " + tx("Random-Runde einfügen", "Inserir rodada aleatória")}
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 12 }}>
                {currentRoundMatches.map((m) => (
                  <div key={m.id} style={subtleCardStyle}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span
                        style={{
                          background: "#F78812",
                          color: "#051338",
                          fontWeight: 900,
                          fontSize: 12,
                          padding: "3px 10px",
                          borderRadius: 999,
                        }}
                      >
                        {courtLabel(m.court).toUpperCase()}
                      </span>
                      {renderStreamLink(m.court)}
                      <span style={{ fontSize: 12, color: "#C9D8F5" }}>{targetLabel}</span>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8 }}>
                      <div style={{ textAlign: "left" }}>
                        <div style={{ fontWeight: 800, fontSize: 14 }}>{m.teamA[0]}</div>
                        <div style={{ fontWeight: 800, fontSize: 14, color: "#C9D8F5" }}>{m.teamA[1]}</div>
                      </div>
                      <div style={{ fontSize: 26, fontWeight: 900, color: "#D8F028", fontVariantNumeric: "tabular-nums" }}>
                        {m.scoreA} : {m.scoreB}
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontWeight: 800, fontSize: 14 }}>{m.teamB[0]}</div>
                        <div style={{ fontWeight: 800, fontSize: 14, color: "#C9D8F5" }}>{m.teamB[1]}</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" onClick={() => handleAdjustScore(m.id, "A", -1)} style={scoreBtn}>-</button>
                        <button type="button" onClick={() => handleAdjustScore(m.id, "A", 1)} style={scoreBtn}>+</button>
                      </div>
                      <div style={{ fontSize: 11, color: "#C9D8F5", textAlign: "center" }}>
                        {scoreMode === "total" ? tx("Gegner ergänzt automatisch auf ", "Adversário completado automaticamente até ") + targetValue : unitLabel + tx(" je Team, bis ", " por dupla, até ") + targetValue}
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" onClick={() => handleAdjustScore(m.id, "B", -1)} style={scoreBtn}>-</button>
                        <button type="button" onClick={() => handleAdjustScore(m.id, "B", 1)} style={scoreBtn}>+</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={subtleCardStyle}>
              <div style={{ fontSize: 13, fontWeight: 900, color: "#FF9B1A", marginBottom: 8, letterSpacing: "0.05em" }}>
                {tx("VORSCHAU RUNDE", "PRÉVIA DA RODADA")} {currentRound + 1} ({format === "mexicano" ? tx("LIVE NACH RANGLISTE", "AO VIVO PELA CLASSIFICAÇÃO") : tx("NÄCHSTE ROTATION", "PRÓXIMA ROTAÇÃO")})
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 8 }}>
                {nextRoundPreview.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      background: "rgba(5, 19, 56, 0.7)",
                      borderRadius: 10,
                      padding: "8px 11px",
                      fontSize: 13,
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                    }}
                  >
                    <span style={{ color: "#D8F028", fontWeight: 800, marginRight: 8 }}>{courtLabel(m.court)}{renderStreamLink(m.court)}</span>
                    <strong>{m.teamA[0]} &amp; {m.teamA[1]}</strong>
                    <span style={{ color: "#FF9B1A", margin: "0 6px", fontWeight: 800 }}>vs</span>
                    <strong>{m.teamB[0]} &amp; {m.teamB[1]}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 10 }}>
                {tx("LIVE-RANGLISTE", "CLASSIFICAÇÃO AO VIVO")} · {groupLabel.toUpperCase()}
              </div>
              {groupsActive && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                  {["Alle", ...selectedGroups].map((g) => (
                    <button key={g} type="button" onClick={() => setGroupFilter(g)} style={{ ...pillBtn(groupFilter === g), padding: "5px 11px", fontSize: 12 }}>
                      {g === "Alle" ? tx("Alle Gruppen", "Todos os grupos") : groupNameOf(g)}
                    </button>
                  ))}
                </div>
              )}
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr style={{ color: "#C9D8F5", borderBottom: "1px solid rgba(247, 136, 18, 0.4)", textAlign: "left" }}>
                    <th style={{ padding: "7px 6px" }}>#</th>
                    <th style={{ padding: "7px 6px" }}>{teamMode ? tx("Team", "Dupla") : tx("Spieler", "Jogador")}</th>
                    
                    <th style={{ padding: "7px 6px", textAlign: "right" }}>{unitLabel}</th>
                    <th style={{ padding: "7px 6px", textAlign: "right" }}>+/-</th>
                    {statHeads({ padding: "7px 6px", textAlign: "right" })}
                  </tr>
                </thead>
                <tbody>
                  {shownStandings.map((row) => (
                    <tr
                      key={row.player}
                      style={{
                        borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                        background: row.rank <= 3 ? "rgba(247, 136, 18, 0.1)" : "transparent",
                      }}
                    >
                      <td style={{ padding: "8px 6px", fontWeight: 900, color: row.rank === 1 ? "#D8F028" : "#FF9B1A" }}>
                        {row.rank}.
                      </td>
                      <td style={{ padding: "8px 6px", fontWeight: 700 }}>{row.player}</td>
                      
                      <td style={{ padding: "8px 6px", textAlign: "right", fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
                        {renderPts(row)}
                      </td>
                      <td
                        style={{
                          padding: "8px 6px",
                          textAlign: "right",
                          color: row.diff > 0 ? "#D8F028" : row.diff < 0 ? "#FDA4AF" : "#C9D8F5",
                          fontWeight: 700,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      {statCells(row, { padding: "8px 6px", textAlign: "right", color: "#C9D8F5" })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {renderCompLegend(shownStandings)}
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 6 }}>
                {tx("+ SPIELER NACHTRÄGLICH HINZUFÜGEN", "+ ADICIONAR JOGADOR")}
              </div>
              <div style={{ fontSize: 12, color: "#C9D8F5", marginBottom: 10 }}>
                {tx("Auch im laufenden Turnier möglich. Der neue Spieler erscheint sofort mit 0 ", "Também é possível durante o torneio. O novo jogador aparece na hora com 0 ")}{unitLabel}{tx(" in der Tabelle und wird ab der nächsten Runde eingeplant.", " na classificação e entra a partir da próxima rodada.")}
              </div>
              {maxLimit !== null && (
                <div style={{ fontSize: 12, fontWeight: 700, color: maxReached ? "#FF9B1A" : "#C9D8F5", marginBottom: 8 }}>
                  {tx("Spieler: ", "Jogadores: ") + playerCountLabel + (maxReached ? " · " + maxReachedMsg : "")}
                </div>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={latePlayer}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setLatePlayer(e.target.value)}
                  onKeyDown={handleLateKeyDown}
                  placeholder={tx("Name des neuen Spielers", "Nome do novo jogador")}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1.5px solid rgba(247, 136, 18, 0.6)",
                    background: "#071947",
                    color: "#FFFFFF",
                    fontSize: 14,
                  }}
                />
                {groupsActive && (
                  <select
                    value={selectedGroups.includes(lateGroup) ? lateGroup : selectedGroups[0]}
                    onChange={(e: ChangeEvent<HTMLSelectElement>) => setLateGroup(e.target.value as GroupName)}
                    aria-label={tx("Gruppe des neuen Spielers", "Grupo do novo jogador")}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1.5px solid rgba(216, 240, 40, 0.6)",
                      background: "#071947",
                      color: "#D8F028",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    {selectedGroups.map((g) => (
                      <option key={g} value={g}>{groupNameOf(g)}</option>
                    ))}
                  </select>
                )}
                <button type="button" onClick={handleAddLatePlayer} style={actionBtn}>
                  {tx("+ Spieler nachträglich hinzufügen", "+ Adicionar jogador")}
                </button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => openScan("late")}
                  style={{ ...pillBtn(false), border: "1.5px solid #D8F028", color: "#D8F028" }}
                >
                  {"📷 " + tx("Screenshot / Foto", "Print / foto")}
                </button>
              </div>
              {scanTarget === "late" && renderScanPanel()}
            </div>

            {renderCoOrganizers()}
          </div>
        )}

        {false && view === "public" && (
          <div>
            <div style={cardStyle}>
              <button
                type="button"
                onClick={() => setModeInfoOpen((o) => !o)}
                aria-expanded={modeInfoOpen}
                style={{
                  width: "100%",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  background: "transparent",
                  border: "none",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  padding: 0,
                  textAlign: "left",
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>
                  ⓘ {tx("SO WIRD HIER GESPIELT", "COMO SE JOGA AQUI")}: {format === "americano" ? "AMERICANO" : "MEXICANO"}
                </span>
                <span style={{ color: "#D8F028", fontWeight: 900 }}>{modeInfoOpen ? "▲" : "▼"}</span>
              </button>
              {modeInfoOpen && (
                <div style={{ marginTop: 10, fontSize: 13, color: "#E5F0FF", lineHeight: 1.5, display: "grid", gap: 6 }}>
                  {format === "americano" ? (
                    <>
                      <div>{tx("Die Partner wechseln nach einer festen Rotation: Jede Person spielt im Laufe des Turniers einmal mit jeder anderen zusammen.", "Os parceiros mudam em uma rotação fixa: cada pessoa joga uma vez com cada uma das outras ao longo do torneio.")}</div>
                      <div>{scoreMode === "total" ? tx("Beide Teams spielen pro Runde zusammen genau ", "Por rodada, as duas duplas jogam juntas exatamente ") + targetValue + " " + unitLabel + "." : tx("Eine Runde endet, sobald ein Team ", "A rodada termina quando uma dupla chega a ") + targetValue + " " + unitLabel + tx(" erreicht.", ".")} {scoreUnit === "points" ? tx("Jeder gewonnene Ball zählt 1 Punkt.", "Cada ponto ganho vale 1.") : tx("Jedes gewonnene Game zählt.", "Cada game ganho conta.")} {tx("Beide Spieler eines Teams erhalten den Wert ihres Teams.", "Os dois jogadores de uma dupla recebem o valor da sua dupla.")}</div>
                      <div>{tx("Nach der letzten Runde gewinnt, wer insgesamt die meisten ", "Depois da última rodada, vence quem tiver mais ")}{unitLabel}{tx(" hat. Bei Gleichstand zählen Punktedifferenz und danach Siege.", " no total. Em caso de empate, contam o saldo e depois as vitórias.")}</div>
                    </>
                  ) : (
                    <>
                      <div>{tx("Nach jeder Runde wird die Rangliste neu berechnet, und die nächste Runde wird nach dem aktuellen Stand zusammengestellt.", "Depois de cada rodada, a classificação é recalculada e a próxima rodada é montada conforme a posição atual.")}</div>
                      <div>{tx("Auf Quadra 1 spielen zum Beispiel Rang 1 und 4 gegen Rang 2 und 3, auf Quadra 2 Rang 5 und 8 gegen Rang 6 und 7. So treffen Spieler mit ähnlichem Stand aufeinander.", "Na Quadra 1, por exemplo, jogam o 1º e o 4º contra o 2º e o 3º, e na Quadra 2 o 5º e o 8º contra o 6º e o 7º. Assim, jogadores com desempenho parecido se enfrentam.")}</div>
                      <div>{tx("Wer bisher am wenigsten gespielt hat, kommt in der nächsten Runde zuerst dran, der Unterschied bleibt bei höchstens 1 Spiel. Wer zeitweise ein Spiel weniger hat, bekommt in der Tabelle vorläufig ½ × Zielwert (abgerundet) pro fehlendem Spiel als Ausgleich in Klammern.", "Quem jogou menos até agora entra primeiro na próxima rodada, e a diferença fica em no máximo 1 jogo. Quem tem temporariamente um jogo a menos recebe na tabela, provisoriamente, ½ × valor-alvo (arredondado para baixo) por jogo a menos, entre parênteses.")}</div>
                      <div>{tx("Der Organisator kann zwischendurch einzelne Zufallsrunden einstreuen, um die Paarungen aufzulockern. Solche Runden sind mit «Random» markiert, danach geht es wieder nach Rangliste weiter.", "O organizador pode inserir rodadas aleatórias no meio do torneio para variar os confrontos. Essas rodadas são marcadas com «Aleatória» e, depois delas, segue-se novamente pela classificação.")}</div>
                      <div>{scoreMode === "total" ? tx("Beide Teams spielen pro Runde zusammen genau ", "Por rodada, as duas duplas jogam juntas exatamente ") + targetValue + " " + unitLabel + "." : tx("Eine Runde endet, sobald ein Team ", "A rodada termina quando uma dupla chega a ") + targetValue + " " + unitLabel + tx(" erreicht.", ".")} {scoreUnit === "points" ? tx("Jeder gewonnene Ball zählt 1 Punkt.", "Cada ponto ganho vale 1.") : tx("Jedes gewonnene Game zählt.", "Cada game ganho conta.")} {tx("Beide Spieler eines Teams erhalten den Wert ihres Teams.", "Os dois jogadores de uma dupla recebem o valor da sua dupla.")}</div>
                      <div>{tx("Am Ende gewinnt, wer insgesamt die meisten ", "No final, vence quem tiver mais ")}{unitLabel}{tx(" hat. Bei Gleichstand zählen Punktedifferenz und danach Siege.", " no total. Em caso de empate, contam o saldo e depois as vitórias.")}</div>
                    </>
                  )}
                  <div style={{ color: "#C9D8F5" }}>{groupLabel} · {scheduleLabel}</div>
                  {groupsActive && <div style={{ color: "#C9D8F5" }}>{tx("Es wird nur innerhalb der jeweiligen Gruppe gespielt, jede Gruppe hat ihre eigene Tabelle.", "Joga-se apenas dentro de cada grupo, e cada grupo tem sua própria classificação.")}</div>}
                </div>
              )}
            </div>

            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <div style={{ fontSize: 12, color: "#D8F028", fontWeight: 800 }}>
                    {tx("ÖFFENTLICHER NUR-LESE-LINK (SPIELER & ZUSCHAUER)", "LINK PÚBLICO SOMENTE LEITURA (JOGADORES E ESPECTADORES)")}
                  </div>
                  <div style={{ fontSize: 13, color: "#C9D8F5", marginTop: 2 }}>
                    parahyba-padel.pages.dev/t/torneio-19-12 · {tx("Keine Änderungen möglich", "Não é possível fazer alterações")}
                  </div>
                </div>
                <button type="button" onClick={handleCopyLink} style={actionBtn}>
                  {copiedLink ? tx("Link kopiert!", "Link copiado!") : tx("WhatsApp-Link kopieren", "Copiar link para o WhatsApp")}
                </button>
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 12 }}>
                {tx("PODIUM TOP 3", "PÓDIO TOP 3")}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {shownStandings.slice(0, 3).map((s) => (
                  <div
                    key={s.player}
                    style={{
                      background: s.rank === 1 ? "linear-gradient(180deg, rgba(247,136,18,0.28), rgba(10,31,86,0.9))" : "#0A1F56",
                      border: s.rank === 1 ? "2px solid #D8F028" : "1.5px solid rgba(247, 136, 18, 0.55)",
                      borderRadius: 14,
                      padding: "12px 10px",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 900, color: s.rank === 1 ? "#D8F028" : "#FF9B1A" }}>
                      {s.rank}º {tx("PLATZ", "LUGAR")}
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 900, marginTop: 4 }}>{s.player}</div>
                    <div style={{ fontSize: 22, fontWeight: 900, color: "#FFFFFF", marginTop: 4 }}>{s.points} {unitLabel}</div>
                    <div style={{ fontSize: 12, color: "#C9D8F5" }}>{tx("Diff", "Saldo")} {s.diff >= 0 ? `+${s.diff}` : s.diff} · {s.wins} {tx("Siege", "vitórias")}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 8 }}>
                {tx("GESAMTTABELLE", "CLASSIFICAÇÃO GERAL")}
              </div>
              {groupsActive && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                  {["Alle", ...selectedGroups].map((g) => (
                    <button key={g} type="button" onClick={() => setGroupFilter(g)} style={{ ...pillBtn(groupFilter === g), padding: "5px 11px", fontSize: 12 }}>
                      {g === "Alle" ? tx("Alle Gruppen", "Todos os grupos") : groupNameOf(g)}
                    </button>
                  ))}
                </div>
              )}
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr style={{ color: "#C9D8F5", borderBottom: "1px solid rgba(247, 136, 18, 0.4)", textAlign: "left" }}>
                    <th style={{ padding: "6px" }}>#</th>
                    <th style={{ padding: "6px" }}>{teamMode ? tx("Team", "Dupla") : tx("Spieler", "Jogador")}</th>
                    
            <th style={{ padding: "6px", textAlign: "right" }}>{unitLabel}</th>
                    <th style={{ padding: "6px", textAlign: "right" }}>+/-</th>
                    {statHeads({ padding: "6px", textAlign: "right" })}
                  </tr>
                </thead>
                <tbody>
                  {shownStandings.map((row) => (
                    <tr key={row.player} style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.08)" }}>
                      <td style={{ padding: "7px 6px", fontWeight: 800, color: "#FF9B1A" }}>{row.rank}.</td>
                      <td style={{ padding: "7px 6px", fontWeight: 700, maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.player}</td>
                      
              <td style={{ padding: "7px 6px", textAlign: "right", fontWeight: 900 }}>{renderPts(row)}</td>
                      <td style={{ padding: "7px 6px", textAlign: "right", color: "#C9D8F5" }}>
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      {statCells(row, { padding: "7px 6px", textAlign: "right", color: "#C9D8F5" })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {renderCompLegend(shownStandings)}
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#D8F028", marginBottom: 8 }}>
                {tx("LAUFENDE SPIELE", "JOGOS EM ANDAMENTO")} · {tx("RUNDE", "RODADA")} {currentRound}{randomBadge(currentRound)}
              </div>
              {currentRoundMatches.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    background: "#0A1F56",
                    border: "1px solid rgba(216, 240, 40, 0.45)",
                    borderRadius: 8,
                    padding: "8px 10px",
                    marginBottom: 6,
                    fontSize: 13,
                  }}
                >
                  <span>{courtLabel(m.court)}{renderStreamLink(m.court)}: {m.teamA[0]} &amp; {m.teamA[1]} vs. {m.teamB[0]} &amp; {m.teamB[1]}</span>
                  <strong style={{ color: "#D8F028", whiteSpace: "nowrap" }}>{m.scoreA} : {m.scoreB}</strong>
                </div>
              ))}
              <div style={{ fontSize: 12, color: "#FF9B1A", fontWeight: 800, margin: "10px 0 6px" }}>
                {tx("ALS NÄCHSTES", "A SEGUIR")} · {tx("RUNDE", "RODADA")} {currentRound + 1}
              </div>
              {nextRoundPreview.map((m) => (
                <div
                  key={m.id}
                  style={{
                    background: "rgba(10, 31, 86, 0.6)",
                    borderRadius: 8,
                    padding: "7px 10px",
                    marginBottom: 5,
                    fontSize: 13,
                  }}
                >
                  {courtLabel(m.court)}{renderStreamLink(m.court)}: {m.teamA[0]} &amp; {m.teamA[1]} {tx("gegen", "contra")} {m.teamB[0]} &amp; {m.teamB[1]}
                </div>
              ))}
            </div>

            {completedRounds.length > 0 && (
              <div style={cardStyle}>
                <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 8 }}>
                  {tx("ABGESCHLOSSENE SPIELE", "JOGOS ENCERRADOS")}
                </div>
                {completedRounds.map(([roundNum, list]) => (
                  <div key={roundNum} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: "#D8F028", marginBottom: 4 }}>{tx("RUNDE", "RODADA")} {roundNum}{randomBadge(roundNum)}</div>
                    {list.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          background: "#0A1F56",
                          borderRadius: 8,
                          padding: "7px 10px",
                          marginBottom: 5,
                          fontSize: 13,
                        }}
                      >
                        <span>{courtLabel(m.court)}{renderStreamLink(m.court)}: {m.teamA[0]} &amp; {m.teamA[1]} vs. {m.teamB[0]} &amp; {m.teamB[1]}</span>
                        <strong style={{ color: "#FF9B1A" }}>{m.scoreA} : {m.scoreB}</strong>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>
                    {tx("TURNIER-FOTOGALERIE", "GALERIA DE FOTOS DO TORNEIO")} ({photos.length})
                  </div>
                  <div style={{ fontSize: 12, color: "#C9D8F5" }}>
                    {tx("Upload nur im Organisator-Modus · Browser komprimiert automatisch auf WebP, max. 1600 px (ca. 150 bis 250 KB)", "Upload somente no modo organizador · o navegador comprime automaticamente para WebP, máx. 1600 px (aprox. 150 a 250 KB)")}
                  </div>
                </div>
                {canEdit && (
                  <label data-photo-upload-label="1" style={{ ...pillBtn(true), display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
                    {tx("+ Foto hinzufügen", "+ Adicionar foto")}
                    {renderPhotoUploadInput()}
                  </label>
                )}
              </div>
              {canEdit && renderPhotoCompressNote()}
              <div>{renderGpsToggle(canEdit)}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(195px, 1fr))", gap: 10 }}>
                {photos.map((ph) => (
                  <div
                    key={ph.id}
                    style={{
                      background: "linear-gradient(145deg, #0A1F56 0%, #051338 100%)",
                      border: `1.5px solid ${ph.accent}`,
                      borderRadius: 12,
                      padding: 12,
                    }}
                  >
                    <div
                      style={{
                        height: 92,
                        borderRadius: 8,
                        background: `radial-gradient(circle at 75% 25%, ${ph.accent}44, #040E2B 75%)`,
                        border: "1px solid rgba(255,255,255,0.1)",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        padding: 8,
                        marginBottom: 8,
                        position: "relative",
                        overflow: "hidden",
                      }}
                    >
                      {ph.previewUrl && <img data-photo-preview="1" src={ph.previewUrl} alt={ph.title} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
                      <span
                        style={{
                          alignSelf: "flex-start",
                          position: "relative",
                          zIndex: 1,
                          fontSize: 10,
                          fontWeight: 800,
                          background: ph.accent,
                          color: "#051338",
                          padding: "2px 7px",
                          borderRadius: 999,
                        }}
                      >
                        {photoLabel(ph.tag)}
                      </span>
                      <span style={{ fontSize: 11, color: "#C9D8F5", alignSelf: "flex-end", position: "relative", zIndex: 1 }}>
                        WebP · {ph.sizeKb} KB
                      </span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>{photoLabel(ph.title)}</div>
                    <div style={{ fontSize: 11, color: "#C9D8F5", marginTop: 2 }}>{photoLabel(ph.subtitle)}</div>
                    {renderPhotoMeta(ph)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {!appPage && view === "overview" && role !== "viewer" && (
          <div>
            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A" }}>
                    {role === "superadmin" ? tx("ALLE TURNIERE", "TODOS OS TORNEIOS") : tx("TURNIERE", "TORNEIOS")}
                  </div>
                  {role === "superadmin" && (
                    <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 3 }}>{tx("TEST = nur für dich sichtbar", "TESTE = visível somente para você")}</div>
                  )}
                </div>
                {role === "superadmin" && (
                  <button type="button" onClick={handleCreateTestTournament} style={actionBtn}>
                    {tx("+ Test-Turnier anlegen", "+ Criar torneio de teste")}
                  </button>
                )}
              </div>
            </div>

            {visibleTournaments.map((t) => (
              <div
                key={t.id}
                style={{
                  ...subtleCardStyle,
                  border: t.isTest ? "1.5px dashed #D8F028" : "1px solid rgba(247, 136, 18, 0.45)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 15, fontWeight: 900 }}>{titleLabel(t.title)}</span>
                      {t.isTest && (
                        <span
                          style={{
                            background: "#D8F028",
                            color: "#051338",
                            fontWeight: 900,
                            fontSize: 11,
                            padding: "2px 8px",
                            borderRadius: 999,
                          }}
                        >
                          TEST
                        </span>
                      )}
                      <span
                        style={{
                          border: t.status === "Laufend" ? "1px solid #FF9B1A" : "1px solid rgba(201, 216, 245, 0.5)",
                          color: t.status === "Laufend" ? "#FF9B1A" : "#C9D8F5",
                          fontWeight: 800,
                          fontSize: 11,
                          padding: "2px 8px",
                          borderRadius: 999,
                        }}
                      >
                        {statusLabel(t.status)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "#C9D8F5", marginTop: 4 }}>
                      {t.date} · {t.format} · {t.players} {tx("Spieler", "jogadores")}
                      
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={() => handleOpenTournament(t)} style={pillBtn(true)}>
                      {role === "superadmin" ? tx("Öffnen / Bearbeiten", "Abrir / Editar") : t.status === "Laufend" ? tx("Öffnen", "Abrir") : tx("Resultate ansehen", "Ver resultados")}
                    </button>
                    {role === "superadmin" && t.isTest && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTestTournament(t.id)}
                        style={{ ...pillBtn(false), border: "1.5px solid #FDA4AF", color: "#FDA4AF" }}
                      >
                        {tx("Löschen inkl. Test-Fotos", "Excluir com fotos de teste")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!appPage && view === "tv" && (
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                background: "rgba(5, 19, 56, 0.92)",
                border: "1.5px solid #D8F028",
                borderRadius: 14,
                padding: "10px 16px",
                marginBottom: 14,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 10, height: 10, borderRadius: 999, background: "#D8F028", display: "inline-block" }} />
                <strong style={{ fontSize: 15, letterSpacing: "0.04em" }}>
                  {tx("TV-MODUS", "MODO TV")} · {tx("RUNDE", "RODADA")} {currentRound}{randomBadge(currentRound)}
                </strong>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 13, color: "#C9D8F5", fontVariantNumeric: "tabular-nums" }}>
                  {autoRefresh ? tx("Auto-Refresh in ", "Atualização automática em ") + countdown + tx("s (ETag sparsam)", "s (ETag econômico)") : tx("Auto-Refresh pausiert", "Atualização automática pausada")}
                </span>
                <button type="button" onClick={() => setAutoRefresh((v) => !v)} style={pillBtn(autoRefresh)}>
                  {autoRefresh ? tx("Auto-Refresh EIN", "Atualização automática LIGADA") : tx("Auto-Refresh AUS", "Atualização automática DESLIGADA")}
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(360px, 100%), 1fr))", gap: 16, alignItems: "start" }}>
              <div style={{ ...cardStyle, marginBottom: 0 }}>
                <div style={{ fontSize: 19, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 10 }}>
                  {tx("AKTUELLER STAND", "CLASSIFICAÇÃO ATUAL")} · {groupLabel.toUpperCase()}
                </div>
                {groupsActive && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                    {["Alle", ...selectedGroups].map((g) => (
                      <button key={g} type="button" onClick={() => setGroupFilter(g)} style={{ ...pillBtn(groupFilter === g), padding: "5px 11px", fontSize: 12 }}>
                        {g === "Alle" ? tx("Alle Gruppen", "Todos os grupos") : groupNameOf(g)}
                      </button>
                    ))}
                  </div>
                )}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 16 }}>
                  <thead>
                    <tr style={{ color: "#C9D8F5", borderBottom: "1.5px solid #F78812", textAlign: "left", fontSize: 13 }}>
                      <th style={{ padding: "8px 6px" }}>{tx("RANG", "POS.")}</th>
                      <th style={{ padding: "8px 6px" }}>{teamMode ? tx("TEAM", "DUPLA") : tx("SPIELER", "JOGADOR")}</th>
                      
                      <th style={{ padding: "8px 6px", textAlign: "right" }}>{unitLabel.toUpperCase()}</th>
                      <th style={{ padding: "8px 6px", textAlign: "right" }}>+/-</th>
                      {statHeads({ padding: "8px 6px", textAlign: "right" }, true)}
                    </tr>
                  </thead>
                  <tbody>
                    {shownStandings.map((row) => (
                      <tr
                        key={row.player}
                        style={{
                          borderBottom: "1px solid rgba(255,255,255,0.1)",
                          background: row.rank === 1 ? "rgba(216, 240, 40, 0.14)" : row.rank <= 3 ? "rgba(247, 136, 18, 0.1)" : "transparent",
                        }}
                      >
                        <td style={{ padding: "10px 6px", fontWeight: 900, color: row.rank === 1 ? "#D8F028" : "#FF9B1A" }}>
                          {row.rank}.
                        </td>
                        <td style={{ padding: "10px 6px", fontWeight: 800 }}>{row.player}</td>
                        
                        <td style={{ padding: "10px 6px", textAlign: "right", fontWeight: 900, fontSize: 18, fontVariantNumeric: "tabular-nums" }}>
                          {renderPts(row)}
                        </td>
                        <td
                          style={{
                            padding: "10px 6px",
                            textAlign: "right",
                            fontWeight: 700,
                            color: row.diff > 0 ? "#D8F028" : row.diff < 0 ? "#FDA4AF" : "#C9D8F5",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {row.diff > 0 ? `+${row.diff}` : row.diff}
                        </td>
                        {statCells(row, { padding: "10px 6px", textAlign: "right", color: "#C9D8F5" })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              {renderCompLegend(shownStandings, true)}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ ...cardStyle, marginBottom: 0 }}>
                  <div style={{ fontSize: 18, fontWeight: 900, fontStyle: "italic", color: "#D8F028", marginBottom: 10 }}>
                    {tx("LAUFENDE SPIELE", "JOGOS EM ANDAMENTO")} · {tx("RUNDE", "RODADA")} {currentRound}{randomBadge(currentRound)}
                  </div>
                  {currentRoundMatches.map((m) => (
                    <div key={m.id} style={{ ...subtleCardStyle, padding: "14px 16px" }}>
                      <div style={{ fontSize: 12, fontWeight: 900, color: "#FF9B1A", marginBottom: 6 }}>
                        {courtLabel(m.court).toUpperCase()}{renderStreamLink(m.court, true)} · {targetLabel.toUpperCase()}
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 10 }}>
                        <div style={{ fontSize: 16, fontWeight: 800 }}>
                          {m.teamA[0]} <span style={{ color: "#C9D8F5" }}>&amp;</span> {m.teamA[1]}
                        </div>
                        <div
                          style={{
                            background: "#051338",
                            border: "1.5px solid #F78812",
                            borderRadius: 10,
                            padding: "6px 14px",
                            fontSize: 24,
                            fontWeight: 900,
                            color: "#D8F028",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {m.scoreA} : {m.scoreB}
                        </div>
                        <div style={{ fontSize: 16, fontWeight: 800, textAlign: "right" }}>
                          {m.teamB[0]} <span style={{ color: "#C9D8F5" }}>&amp;</span> {m.teamB[1]}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ ...cardStyle, marginBottom: 0, borderColor: "rgba(216, 240, 40, 0.7)" }}>
                  <div style={{ fontSize: 18, fontWeight: 900, fontStyle: "italic", color: "#FF9B1A", marginBottom: 10 }}>
                    {tx("ALS NÄCHSTES", "A SEGUIR")} · {tx("RUNDE", "RODADA")} {currentRound + 1}
                  </div>
                  {nextRoundPreview.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        background: "#0A1F56",
                        borderRadius: 10,
                        padding: "11px 14px",
                        marginBottom: 8,
                        fontSize: 15,
                      }}
                    >
                      <span
                        style={{
                          background: "#D8F028",
                          color: "#051338",
                          fontWeight: 900,
                          fontSize: 12,
                          padding: "3px 9px",
                          borderRadius: 999,
                        }}
                      >
                        {courtLabel(m.court).toUpperCase()}
                      </span>
                      {renderStreamLink(m.court, true)}
                      <div style={{ fontWeight: 800 }}>
                        {m.teamA[0]} &amp; {m.teamA[1]}
                        <span style={{ color: "#FF9B1A", margin: "0 8px" }}>{tx("gegen", "contra")}</span>
                        {m.teamB[0]} &amp; {m.teamB[1]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        {appPage === "system" && role !== "viewer" && renderSystemPage()}
        {appPage === "photos" && role !== "viewer" && renderPhotosManagePage()}
        {appPage === "cache" && role !== "viewer" && renderCachePage()}
        {appPage === "versions" && renderVersionsPage()}
      </div>
      </div>
      {renderDragGhost()}
      {renderScorePicker()}
      {inviteSheetOpen && role !== "viewer" && renderInviteSheet()}
      {renderActivation()}
    </div>
  );
}
