import type { Locale } from '../i18n.ts';
import { withGroupColors, withNewGroupColors, type GroupColorId } from '../lib/groupColors.ts';
import type { AmericanoFinalsMode, AmericanoVariant, GroupGenderCategory, PlayerGender, ScoreMode, ScoreUnit, TournamentDay, TournamentFormat } from '../engine/types.ts';
import { areStorageWritesEnabled } from './storageGate.ts';

export type MexicanoAlgo = 'classic' | 'rotation' | 'swiss' | 'elo' | 'super8' | 'rei' | 'super_mexicano' | 'team';

export interface SetupPlayer {
  id: string;
  name: string;
  groupId: string | null;
  mixedPool: 'A' | 'B';
  /** Optional player gender; relevant when any active group uses a gendered category. */
  gender?: PlayerGender;
}

export interface SetupGroup {
  id: string;
  name: string;
  /** Optional palette id of the group color. */
  color?: GroupColorId;
  /** Optional gender category ('all' | 'men' | 'women' | 'mixed'). Defaults to 'all'. */
  genderCategory?: GroupGenderCategory;
  active: boolean;
  finalsEnabled?: boolean;
  finalsMode?: AmericanoFinalsMode;
}

export interface SetupCourt {
  number: number;
  name: string;
  livestreamUrl: string;
  priority: number;
}

export interface SetupDraft {
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  /** Optional extra tournament days (Day 2, Day 3, ...) when the event spans multiple days. */
  scheduleDays?: TournamentDay[];
  format: TournamentFormat;
  americanoVariant: AmericanoVariant;
  finalsEnabled: boolean;
  finalsMode: AmericanoFinalsMode;
  mexicanoAlgo: MexicanoAlgo;
  mexicanoOption: 'ranked' | 'random' | 'rematch_avoidance' | 'balanced' | 'court_priority' | 'super8' | 'super_mexicano' | 'team';
  useElo: boolean;
  scoreUnit: ScoreUnit;
  scoreMode: ScoreMode;
  targetValue: number;
  maxRounds: string;
  minPlayers: string;
  maxPlayers: string;
  grouped: boolean;
  groups: SetupGroup[];
  players: SetupPlayer[];
  courts: SetupCourt[];
  courtPriorities: Record<string, number[]>;
}

export interface TournamentTemplate {
  id: string;
  namePt: string;
  nameDe: string;
  demo: boolean;
  format: TournamentFormat;
  scoreUnit: ScoreUnit;
  scoreMode: ScoreMode;
  targetValue: number;
  groupDefs: SetupGroup[];
  courtNames: string[];
  courtStreams: string[];
  courtPrios: Record<string, number[]>;
  minPlayers: string;
  maxPlayers: string;
  demoPlayers?: Array<[string, string]>;
}

export const TEMPLATE_KEY = 'parahyba-padel-templates-v1';

export const DEFAULT_GROUPS: SetupGroup[] = [
  { id: 'g-iniciante', name: 'Iniciante', active: false },
  { id: 'g-intermediario', name: 'Intermediário', active: false },
  { id: 'g-avancado', name: 'Avançado', active: false },
];

export const DEMO_2PLUS1_PLAYERS: Array<[string, string]> = [
  ['Lucas M.', 'g-iniciante'],
  ['Rafael S.', 'g-iniciante'],
  ['Camila R.', 'g-iniciante'],
  ['Bruno T.', 'g-iniciante'],
  ['Mariana L.', 'g-iniciante'],
  ['Diego P.', 'g-iniciante'],
  ['Fernanda C.', 'g-iniciante'],
  ['Thiago A.', 'g-iniciante'],
  ['Ana P.', 'g-avancado'],
  ['João V.', 'g-avancado'],
  ['Beatriz M.', 'g-avancado'],
  ['Caio F.', 'g-avancado'],
];

export function emptyDraft(eventDate: string): SetupDraft {
  return {
    title: 'Parahyba Open',
    eventDate,
    startTime: '16:30',
    endTime: '',
    format: 'mexicano',
    americanoVariant: 'team',
    finalsEnabled: false,
    finalsMode: 'final_only',
    mexicanoAlgo: 'classic',
    mexicanoOption: 'ranked',
    useElo: false,
    scoreUnit: 'games',
    scoreMode: 'target',
    targetValue: 3,
    maxRounds: '',
    minPlayers: '',
    maxPlayers: '',
    grouped: false,
    groups: withNewGroupColors(DEFAULT_GROUPS.map((group) => ({ ...group, finalsEnabled: false }))),
    players: [],
    courts: [
      { number: 1, name: 'Quadra 1', livestreamUrl: '', priority: 1 },
      { number: 2, name: 'Quadra 2', livestreamUrl: '', priority: 2 },
    ],
    courtPriorities: {},
  };
}

export const TEMPLATES: TournamentTemplate[] = [
  {
    id: 'tpl-mex-abend',
    namePt: 'Mexicano noite (2 quadras)',
    nameDe: 'Mexicano Abend (2 Plätze)',
    demo: false,
    format: 'mexicano',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    groupDefs: withNewGroupColors(DEFAULT_GROUPS.map((group) => ({ ...group }))),
    courtNames: ['Quadra 1', 'Quadra 2'],
    courtStreams: ['', ''],
    courtPrios: {},
    minPlayers: '8',
    maxPlayers: '16',
  },
  {
    id: 'tpl-ame-3g',
    namePt: 'Americano 3 grupos (3 quadras)',
    nameDe: 'Americano 3 Gruppen (3 Plätze)',
    demo: false,
    format: 'americano',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    groupDefs: withNewGroupColors(DEFAULT_GROUPS.map((group) => ({ ...group, active: true }))),
    courtNames: ['Quadra 1', 'Quadra 2', 'Quadra 3'],
    courtStreams: ['', '', ''],
    courtPrios: { 'g-iniciante': [1, 2], 'g-intermediario': [2, 3], 'g-avancado': [3, 1] },
    minPlayers: '12',
    maxPlayers: '24',
  },
  {
    id: 'tpl-demo-2plus1',
    namePt: 'Grupos 2+1 quadras (Demo)',
    nameDe: 'Gruppen 2+1 Plätze (Demo)',
    demo: true,
    format: 'mexicano',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    groupDefs: withNewGroupColors([
      { id: 'g-iniciante', name: 'Iniciante', active: true },
      { id: 'g-intermediario', name: 'Intermediário', active: false },
      { id: 'g-avancado', name: 'Avançado', active: true },
    ]),
    courtNames: ['Quadra 1', 'Quadra 2', 'Quadra 3'],
    courtStreams: ['', '', ''],
    courtPrios: { 'g-iniciante': [1, 2], 'g-avancado': [3, 1] },
    minPlayers: '12',
    maxPlayers: '24',
    demoPlayers: DEMO_2PLUS1_PLAYERS,
  },
];

export function mexicanoAlgoToOption(algo: MexicanoAlgo): SetupDraft['mexicanoOption'] {
  if (algo === 'rotation') return 'rematch_avoidance';
  if (algo === 'swiss') return 'balanced';
  if (algo === 'rei') return 'court_priority';
  if (algo === 'super8') return 'super8';
  if (algo === 'super_mexicano') return 'super_mexicano';
  if (algo === 'team') return 'team';
  return 'ranked';
}

export function applyMexicanoAlgo(draft: SetupDraft, algo: MexicanoAlgo): SetupDraft {
  const next: SetupDraft = {
    ...draft,
    mexicanoAlgo: algo,
    mexicanoOption: mexicanoAlgoToOption(algo),
    useElo: algo === 'elo',
  };
  if (algo === 'super8') {
    next.minPlayers = '8';
    next.maxPlayers = '8';
  }
  return next;
}

export function applyTemplate(template: TournamentTemplate, _locale: Locale, current: SetupDraft): SetupDraft {
  const groups = withGroupColors(template.groupDefs.map((group) => ({ ...group })));
  const active = groups.filter((group) => group.active).map((group) => group.id);
  let players = current.players.map((player) => ({ ...player }));
  if (template.demoPlayers) {
    players = template.demoPlayers.map(([name, groupId], index) => ({
      id: `p${index + 1}`,
      name,
      groupId,
      mixedPool: index % 2 === 0 ? 'A' : 'B',
    }));
  } else if (active.length > 0) {
    const counts = new Map(active.map((id) => [id, 0]));
    players = players.map((player) => {
      if (player.groupId && counts.has(player.groupId)) {
        counts.set(player.groupId, (counts.get(player.groupId) ?? 0) + 1);
        return player;
      }
      let best = active[0] ?? null;
      for (const id of active) {
        if ((counts.get(id) ?? 0) < (counts.get(best ?? '') ?? 0)) {
          best = id;
        }
      }
      if (best) {
        counts.set(best, (counts.get(best) ?? 0) + 1);
      }
      return { ...player, groupId: best };
    });
  } else {
    players = players.map((player) => ({ ...player, groupId: null }));
  }
  return {
    ...current,
    title: current.title,
    format: template.format,
    scoreUnit: template.scoreUnit,
    scoreMode: template.scoreMode,
    targetValue: template.targetValue,
    grouped: active.length > 0,
    groups,
    players,
    courts: template.courtNames.map((name, index) => ({
      number: index + 1,
      name,
      livestreamUrl: template.courtStreams[index] ?? '',
      priority: index + 1,
    })),
    courtPriorities: { ...template.courtPrios },
    minPlayers: template.minPlayers,
    maxPlayers: template.maxPlayers,
  };
}

export function snapshotTemplate(name: string, id: string, draft: SetupDraft): TournamentTemplate {
  return {
    id,
    namePt: name,
    nameDe: name,
    demo: false,
    format: draft.format,
    scoreUnit: draft.scoreUnit,
    scoreMode: draft.scoreMode,
    targetValue: draft.targetValue,
    groupDefs: draft.groups.map((group) => ({ ...group })),
    courtNames: draft.courts.map((court) => court.name),
    courtStreams: draft.courts.map((court) => court.livestreamUrl),
    courtPrios: { ...draft.courtPriorities },
    minPlayers: draft.minPlayers,
    maxPlayers: draft.maxPlayers,
  };
}

function isTemplateGroup(value: unknown): boolean {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as SetupGroup).id === 'string' &&
    typeof (value as SetupGroup).name === 'string' &&
    typeof (value as SetupGroup).active === 'boolean'
  );
}

function isTemplate(value: unknown): value is TournamentTemplate {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as TournamentTemplate;
  return (
    typeof item.id === 'string' &&
    typeof item.nameDe === 'string' &&
    typeof item.namePt === 'string' &&
    Array.isArray(item.courtNames) &&
    Array.isArray(item.groupDefs) &&
    item.groupDefs.every(isTemplateGroup) &&
    Array.isArray(item.courtStreams) &&
    typeof item.courtPrios === 'object' &&
    item.courtPrios !== null
  );
}

export function loadTemplates(): TournamentTemplate[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return TEMPLATES.map((item) => ({ ...item }));
    }
    const raw = window.localStorage.getItem(TEMPLATE_KEY);
    if (!raw) {
      return TEMPLATES.map((item) => ({ ...item }));
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return TEMPLATES.map((item) => ({ ...item }));
    }
    const valid = parsed.filter(isTemplate);
    return valid.length > 0 ? valid : TEMPLATES.map((item) => ({ ...item }));
  } catch {
    return TEMPLATES.map((item) => ({ ...item }));
  }
}

export function persistTemplates(templates: TournamentTemplate[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (!areStorageWritesEnabled()) {
      return;
    }
    window.localStorage.setItem(TEMPLATE_KEY, JSON.stringify(templates));
  } catch {
    // Ignore storage failures; in-memory templates still work.
  }
}

/** English names of the built-in templates, used for every language except de and pt-BR. */
const BUILTIN_TEMPLATE_NAMES_EN: Record<string, string> = {
  'tpl-mex-abend': 'Mexicano evening (2 courts)',
  'tpl-ame-3g': 'Americano 3 groups (3 courts)',
  'tpl-demo-2plus1': 'Groups 2+1 courts (Demo)',
};

/** Display name of a template in the active language (user templates keep the name they were saved with). */
export function templateDisplayName(template: TournamentTemplate, locale: Locale): string {
  if (locale === 'de') {
    return template.nameDe;
  }
  if (locale === 'pt-BR') {
    return template.namePt;
  }
  return BUILTIN_TEMPLATE_NAMES_EN[template.id] ?? template.namePt;
}
