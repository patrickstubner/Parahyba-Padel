import type { Locale } from '../i18n.ts';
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
  /** English text, also used for every language other than de and pt-BR. */
  titleEn: string;
  itemsEn: string[];
}

/** Shipped product milestones for the real app, newest first. */
export const VERSION_HISTORY: ChangelogEntry[] = [
  {
    id: 'live-sync',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'feature',
    titleDe: 'Live-Sync für Zuschauer und Club-TV',
    titlePt: 'Sincronização ao vivo para espectadores e TV do clube',
    itemsDe: [
      'Zuschauer- und TV-Ansichten aktualisieren sich per WebSocket, sobald der Organisator Resultate speichert.',
      'Faellt die Live-Verbindung aus oder ist der Worker noch nicht bereit, bleibt die sparsame ETag-Abfrage aktiv. Die 15-Sekunden-Countdown-Anzeige entfaellt.',
    ],
    itemsPt: [
      'As visões de espectador e TV atualizam por WebSocket assim que o organizador salva placares.',
      'Se a conexão ao vivo cair ou o Worker ainda não estiver publicado, a consulta ETag econômica continua. O temporizador de 15 segundos sai da tela.',
    ],
    titleEn: "Live sync for spectators and club TV",
    itemsEn: [
      "Spectator and TV views update via WebSocket as soon as the organizer saves scores.",
      "If the live connection drops or the Worker is not deployed yet, the economical ETag polling stays active. The 15-second countdown display is gone.",
    ],
  },
  {
    id: 'organizer-invites',
    version: '0.1.0',
    date: '25.12.2026',
    kind: 'feature',
    titleDe: 'Organisatoren per Einmal-Link und QR-Code einladen',
    titlePt: 'Convidar organizadores por link único e código QR',
    itemsDe: [
      'Persönliche Einmal-Links (24 Std.) und Live-QR-Codes (15 Min.) für Haupt-Organisator und Co-Organisatoren, ohne Pflicht-E-Mail.',
      'Das Token steht nur hinter «#». Öffnen zeigt zuerst «Als Organisator anmelden?»; erst «Zugang aktivieren» löst den Link einmalig ein und setzt ein signiertes HttpOnly-Cookie.',
      'Teilen per WhatsApp, E-Mail oder Kopieren. QR-Codes werden lokal erzeugt. Widerrufen und «Neuer Link» gelten für offene und aktive Zugänge.',
    ],
    itemsPt: [
      'Links únicos pessoais (24 h) e códigos QR ao vivo (15 min) para o organizador principal e co-organizadores, sem e-mail obrigatório.',
      'O token fica só depois de «#». Abrir mostra primeiro «Entrar como organizador?»; só «Ativar acesso» usa o link uma vez e grava um cookie HttpOnly assinado.',
      'Compartilhar por WhatsApp, e-mail ou cópia. Os códigos QR são gerados localmente. Revogar e «Novo link» valem para acessos abertos e ativos.',
    ],
    titleEn: "Invite organizers via one-time link and QR code",
    itemsEn: [
      "Personal one-time links (24 h) and live QR codes (15 min) for the main organizer and co-organizers, without a required email.",
      "The token is only placed after «#». Opening first shows «Sign in as organizer?»; only «Activate access» redeems the link once and sets a signed HttpOnly cookie.",
      "Share via WhatsApp, email or copy. QR codes are generated locally. Revoke and «New link» apply to open and active access.",
    ],
  },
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
    titleEn: "System status / Limits & version history",
    itemsEn: [
      "Dedicated «System status / Limits» page with free limits for Cloudflare D1, Workers and Cloudinary, traffic-light early warning and reset time in the local browser time including time zone.",
      "Every warning has direct https links to the official limit pages. Without Functions, the app shows local browser storage values and the reference limits without an error message.",
      "The version display at the bottom of the menu opens the version history, distinguishing new features from technical updates.",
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
      '16:9 Club-TV-Modus unter dem aktuellen Turnier, ungefiltert, mit Live-Verbindung und ETag-Fallback.',
    ],
    itemsPt: [
      'Rota pública somente leitura /t/<slug> com classificação ao vivo, tabela de rodadas e filtro de jogadores sem diferenciar maiúsculas, minúsculas ou acentos.',
      'Modo TV 16:9 do clube junto ao torneio atual, sem filtro, com conexão ao vivo e fallback ETag.',
    ],
    titleEn: "Spectator view & club TV mode",
    itemsEn: [
      "Public read-only route /t/<slug> with live standings, round schedule and player filter ignoring case and accents.",
      "16:9 club TV mode next to the current tournament, unfiltered, with live connection and ETag fallback.",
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
    titleEn: "Tournament setup & live match day",
    itemsEn: [
      "Mobile-first organizer interface with compact header, language selection, templates, player cards, score entry and live standings.",
      "The interface follows the validated prototype v0.9.12 for layout, colors and operation.",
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
    titleEn: "Americano & Mexicano engine",
    itemsEn: [
      "Pure TypeScript engine for Americano (team default, individual, mixed) and Mexicano with six pairing options, flexible scoring, late entries and break compensation.",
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
    titleEn: "Repository foundation & security headers",
    itemsEn: [
      "Public repository with Rsbuild, React 19, TypeScript, Cloudflare Pages/D1 foundation, /api/health and security headers.",
    ],
  },
];

/** Title and items of a changelog entry in the active language. */
export function changelogText(entry: ChangelogEntry, locale: Locale): { title: string; items: string[] } {
  if (locale === 'de') {
    return { title: entry.titleDe, items: entry.itemsDe };
  }
  if (locale === 'pt-BR') {
    return { title: entry.titlePt, items: entry.itemsPt };
  }
  return { title: entry.titleEn, items: entry.itemsEn };
}
