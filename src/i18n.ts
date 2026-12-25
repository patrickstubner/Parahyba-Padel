export type Locale = 'pt-BR' | 'de';

export interface CopyBundle {
  tagline: string;
  badge: string;
  heading: string;
  summary: string;
  nextStepsTitle: string;
  nextSteps: readonly string[];
  languageLabel: string;
  versionLabel: string;
}

export const APP_VERSION = '0.1.0';

export const COPY: Record<Locale, CopyBundle> = {
  'pt-BR': {
    tagline: 'Torneios Americano e Mexicano',
    badge: 'Setup MVP pronto',
    heading: 'Parahyba Padel',
    summary:
      'Aplicativo web gratuito e offline-first para torneios de Padel, com modo TV ao vivo e links pessoais de uso unico para organizadores.',
    nextStepsTitle: 'Referencia de desenvolvimento',
    nextSteps: [
      'Prototipo arquivado (v0.9.12) disponivel em prototype/',
      'Arquitetura e esquema D1 documentados em ARCHITECTURE.md',
      'Acompanhe as entregas da Fase 1 nas issues do GitHub',
    ],
    languageLabel: 'Idioma',
    versionLabel: 'Versao',
  },
  de: {
    tagline: 'Americano- & Mexicano-Turniere',
    badge: 'MVP-Setup bereit',
    heading: 'Parahyba Padel',
    summary:
      'Kostenlose, offline-faehige Web-App fuer Padel-Turniere mit Live-TV-Modus und persoenlichen Einmal-Links fuer Organisatoren.',
    nextStepsTitle: 'Entwicklungsreferenz',
    nextSteps: [
      'Archivierter Prototyp (v0.9.12) unter prototype/',
      'Architektur und D1-Schema in ARCHITECTURE.md dokumentiert',
      'Phase-1-Arbeitspakete in den offenen GitHub-Issues',
    ],
    languageLabel: 'Sprache',
    versionLabel: 'Version',
  },
};

export function isSupportedLocale(value: string): value is Locale {
  return value === 'pt-BR' || value === 'de';
}
