export type ChangelogKind = 'feature' | 'tech';

export interface ChangelogEntry {
  id: string;
  version: string;
  date: string;
  kind: ChangelogKind;
  titleDe: string;
  titlePt: string;
  itemsDe: string[];
  itemsPt: string[];
}

/** Shipped product milestones for the real app, newest first. */
export const VERSION_HISTORY: ChangelogEntry[] = [
  {
    id: 'system-status',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'feature',
    titleDe: 'Systemstatus / Limits & Versionshistorie',
    titlePt: 'Estado do sistema / Limites e histórico de versões',
    itemsDe: [
      'Eigene Seite «Systemstatus / Limits» mit Gratis-Limits für Cloudflare D1, Workers und Cloudinary, Ampel-Frühwarnung und Reset-Zeit in der lokalen Browser-Zeit inklusive Zeitzone.',
      'Jede Warnung hat direkte https-Links zu den offiziellen Limit-Seiten. Ohne Functions zeigt die App lokale Browser-Speicherwerte und die Referenz-Limits ohne Fehlermeldung.',
      'Die Versionsanzeige unten im Menü öffnet die Versionshistorie mit Unterscheidung zwischen neuen Funktionen und technischen Updates.',
    ],
    itemsPt: [
      'Página própria «Estado do sistema / Limites» com limites gratuitos do Cloudflare D1, Workers e Cloudinary, semáforo de alerta antecipado e horário de reset no fuso local do navegador.',
      'Cada alerta tem links https diretos para as páginas oficiais de limites. Sem Functions, o app mostra o armazenamento local do navegador e os limites de referência, sem mensagem de erro.',
      'A versão no fim do menu abre o histórico de versões, distinguindo novidades de atualizações técnicas.',
    ],
  },
  {
    id: 'spectator-tv',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'feature',
    titleDe: 'Zuschaueransicht & Club-TV-Modus',
    titlePt: 'Visão de espectador e modo TV do clube',
    itemsDe: [
      'Öffentliche Nur-Lesen-Route /t/<slug> mit Live-Stand, Rundenplan und Spielerfilter ohne Gross-/Kleinschreibung und Akzente.',
      '16:9 Club-TV-Modus unter dem aktuellen Turnier, ungefiltert, mit 15-Sekunden-Aktualisierung per ETag und lokalem Fallback.',
    ],
    itemsPt: [
      'Rota pública somente leitura /t/<slug> com classificação ao vivo, tabela de rodadas e filtro de jogadores sem diferenciar maiúsculas, minúsculas ou acentos.',
      'Modo TV 16:9 do clube junto ao torneio atual, sem filtro, com atualização a cada 15 segundos via ETag e fallback local.',
    ],
  },
  {
    id: 'setup-live',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'feature',
    titleDe: 'Turnier-Setup & Live-Spieltag',
    titlePt: 'Configuração do torneio e dia de jogos ao vivo',
    itemsDe: [
      'Mobile-first Organisator-Oberfläche mit kompaktem Header, Sprachwahl pt-BR/de, Vorlagen, Spielerkarten, Resultateingabe und Live-Tabelle.',
      'Oberfläche folgt dem validierten Prototyp v0.9.12 für Layout, Farben und Bedienung.',
    ],
    itemsPt: [
      'Interface mobile-first do organizador com cabeçalho compacto, idioma pt-BR/de, modelos, cartões de jogadores, lançamento de placar e classificação ao vivo.',
      'A interface segue o protótipo validado v0.9.12 em layout, cores e uso.',
    ],
  },
  {
    id: 'engine',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'feature',
    titleDe: 'Americano- & Mexicano-Engine',
    titlePt: 'Motor Americano e Mexicano',
    itemsDe: [
      'Reine TypeScript-Engine für Americano (Team-Standard, Einzel, Mixed) und Mexicano mit sechs Paarungsoptionen, flexiblem Scoring, Nachzüglern und Pausenausgleich.',
    ],
    itemsPt: [
      'Motor TypeScript puro para Americano (padrão em duplas, individual, misto) e Mexicano com seis opções de pareamento, placar flexível, inscrição tardia e compensação de pausa.',
    ],
  },
  {
    id: 'bootstrap',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'tech',
    titleDe: 'Repository-Grundlage & Sicherheitsheader',
    titlePt: 'Base do repositório e cabeçalhos de segurança',
    itemsDe: [
      'Öffentliches Repository mit Rsbuild, React 19, TypeScript, Cloudflare Pages/D1-Grundlage, /api/health und Sicherheitsheadern.',
    ],
    itemsPt: [
      'Repositório público com Rsbuild, React 19, TypeScript, base Cloudflare Pages/D1, /api/health e cabeçalhos de segurança.',
    ],
  },
];
