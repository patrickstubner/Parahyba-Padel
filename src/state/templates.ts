import type { AmericanoVariant, MexicanoOption, ScoreMode, ScoreUnit, TournamentFormat } from '../engine/types.ts';

export interface SetupPlayer {
  id: string;
  name: string;
  groupId: string | null;
  mixedPool: 'A' | 'B';
}

export interface SetupGroup {
  id: string;
  name: string;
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
  format: TournamentFormat;
  americanoVariant: AmericanoVariant;
  mexicanoOption: MexicanoOption;
  scoreUnit: ScoreUnit;
  scoreMode: ScoreMode;
  targetValue: number;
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
  draft: Omit<SetupDraft, 'eventDate' | 'title'> & { titlePt: string; titleDe: string };
}

const DEMO_PLAYERS: SetupPlayer[] = [
  { id: 'p1', name: 'Lucas M.', groupId: null, mixedPool: 'A' },
  { id: 'p2', name: 'Rafael S.', groupId: null, mixedPool: 'B' },
  { id: 'p3', name: 'Camila R.', groupId: null, mixedPool: 'A' },
  { id: 'p4', name: 'Bruno T.', groupId: null, mixedPool: 'B' },
  { id: 'p5', name: 'Mariana L.', groupId: null, mixedPool: 'A' },
  { id: 'p6', name: 'Diego P.', groupId: null, mixedPool: 'B' },
  { id: 'p7', name: 'Fernanda C.', groupId: null, mixedPool: 'A' },
  { id: 'p8', name: 'Thiago A.', groupId: null, mixedPool: 'B' },
];

export function emptyDraft(eventDate: string): SetupDraft {
  return {
    title: 'Parahyba Open',
    eventDate,
    format: 'americano',
    americanoVariant: 'team',
    mexicanoOption: 'ranked',
    scoreUnit: 'games',
    scoreMode: 'total',
    targetValue: 6,
    grouped: false,
    groups: [
      { id: 'g1', name: 'Iniciante' },
      { id: 'g2', name: 'Intermediario' },
      { id: 'g3', name: 'Avancado' },
    ],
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
    id: 'tpl-demo-team',
    namePt: 'Demo Team-Americano (8 jogadores)',
    nameDe: 'Demo Team-Americano (8 Spieler)',
    demo: true,
    draft: {
      titlePt: 'Demo Team-Americano',
      titleDe: 'Demo Team-Americano',
      format: 'americano',
      americanoVariant: 'team',
      mexicanoOption: 'ranked',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      grouped: false,
      groups: [
        { id: 'g1', name: 'Iniciante' },
        { id: 'g2', name: 'Intermediario' },
      ],
      players: DEMO_PLAYERS,
      courts: [
        { number: 1, name: 'Quadra 1', livestreamUrl: '', priority: 1 },
        { number: 2, name: 'Quadra 2', livestreamUrl: '', priority: 2 },
      ],
      courtPriorities: {},
    },
  },
  {
    id: 'tpl-mexicano',
    namePt: 'Mexicano noite (2 quadras)',
    nameDe: 'Mexicano Abend (2 Plaetze)',
    demo: false,
    draft: {
      titlePt: 'Mexicano da noite',
      titleDe: 'Mexicano am Abend',
      format: 'mexicano',
      americanoVariant: 'team',
      mexicanoOption: 'ranked',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      grouped: false,
      groups: [
        { id: 'g1', name: 'Iniciante' },
        { id: 'g2', name: 'Avancado' },
      ],
      players: DEMO_PLAYERS,
      courts: [
        { number: 1, name: 'Quadra 1', livestreamUrl: '', priority: 1 },
        { number: 2, name: 'Quadra 2', livestreamUrl: '', priority: 2 },
      ],
      courtPriorities: {},
    },
  },
  {
    id: 'tpl-groups',
    namePt: 'Americano 2 grupos',
    nameDe: 'Americano 2 Gruppen',
    demo: false,
    draft: {
      titlePt: 'Americano em grupos',
      titleDe: 'Americano mit Gruppen',
      format: 'americano',
      americanoVariant: 'individual',
      mexicanoOption: 'ranked',
      scoreUnit: 'games',
      scoreMode: 'total',
      targetValue: 6,
      grouped: true,
      groups: [
        { id: 'g1', name: 'Iniciante' },
        { id: 'g2', name: 'Avancado' },
      ],
      players: [
        { id: 'p1', name: 'Lucas M.', groupId: 'g1', mixedPool: 'A' },
        { id: 'p2', name: 'Rafael S.', groupId: 'g1', mixedPool: 'B' },
        { id: 'p3', name: 'Camila R.', groupId: 'g1', mixedPool: 'A' },
        { id: 'p4', name: 'Bruno T.', groupId: 'g1', mixedPool: 'B' },
        { id: 'p5', name: 'Mariana L.', groupId: 'g2', mixedPool: 'A' },
        { id: 'p6', name: 'Diego P.', groupId: 'g2', mixedPool: 'B' },
        { id: 'p7', name: 'Fernanda C.', groupId: 'g2', mixedPool: 'A' },
        { id: 'p8', name: 'Thiago A.', groupId: 'g2', mixedPool: 'B' },
      ],
      courts: [
        { number: 1, name: 'Quadra 1', livestreamUrl: '', priority: 1 },
        { number: 2, name: 'Quadra 2', livestreamUrl: '', priority: 2 },
      ],
      courtPriorities: { g1: [1], g2: [2] },
    },
  },
];

export function applyTemplate(template: TournamentTemplate, locale: 'pt-BR' | 'de', eventDate: string): SetupDraft {
  return {
    title: locale === 'de' ? template.draft.titleDe : template.draft.titlePt,
    eventDate,
    format: template.draft.format,
    americanoVariant: template.draft.americanoVariant,
    mexicanoOption: template.draft.mexicanoOption,
    scoreUnit: template.draft.scoreUnit,
    scoreMode: template.draft.scoreMode,
    targetValue: template.draft.targetValue,
    grouped: template.draft.grouped,
    groups: template.draft.groups.map((group) => ({ ...group })),
    players: template.draft.players.map((player) => ({ ...player })),
    courts: template.draft.courts.map((court) => ({ ...court })),
    courtPriorities: { ...template.draft.courtPriorities },
  };
}
