import type { Locale } from '../i18n.ts';

export const FREE_TIER_LIMITS = {
  d1Bytes: 500 * 1024 * 1024,
  d1AccountBytes: 5 * 1024 * 1024 * 1024,
  d1ReadsPerDay: 5_000_000,
  d1WritesPerDay: 100_000,
  workerRequestsPerDay: 100_000,
  cloudinaryCreditsPer30Days: 25,
  localStorageBytes: 5 * 1024 * 1024,
} as const;

export const WARNING_ORANGE_PCT = 60;
export const WARNING_RED_PCT = 85;

export type UsageLevel = 'green' | 'orange' | 'red';

export const ACTION_LINKS = {
  d1Limits: 'https://developers.cloudflare.com/d1/platform/limits/',
  workerLimits: 'https://developers.cloudflare.com/workers/platform/limits/',
  cloudinaryPricing: 'https://cloudinary.com/pricing',
} as const;

const ALLOWED_ACTION_HOSTS = new Set(['developers.cloudflare.com', 'cloudinary.com']);

export function usagePercent(used: number | null, limit: number): number | null {
  if (used === null || !Number.isFinite(used) || used < 0 || !Number.isFinite(limit) || limit <= 0) {
    return null;
  }
  return Math.min(100, (used / limit) * 100);
}

export function usageLevel(pct: number | null): UsageLevel {
  if (pct === null || pct < WARNING_ORANGE_PCT) {
    return 'green';
  }
  if (pct <= WARNING_RED_PCT) {
    return 'orange';
  }
  return 'red';
}

export function formatPercent(pct: number): string {
  const text = pct >= 10 ? String(Math.round(pct)) : pct.toFixed(1).replace('.', ',');
  return `${text}%`;
}

export function nextUtcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
}

export function browserTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && zone.length > 0 ? zone : 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatLocalResetClock(nextUtc: Date, locale: Locale, timeZone = browserTimeZone()): string {
  try {
    return new Intl.DateTimeFormat(locale === 'de' ? 'de-CH' : 'pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).format(nextUtc);
  } catch {
    const hours = String(nextUtc.getHours()).padStart(2, '0');
    const minutes = String(nextUtc.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
}

export function remainingUntilReset(now: Date, nextUtc: Date): { hours: number; minutes: number } {
  const totalMin = Math.max(0, Math.ceil((nextUtc.getTime() - now.getTime()) / 60000));
  return { hours: Math.floor(totalMin / 60), minutes: totalMin % 60 };
}

export function getLocalDailyResetLabel(locale: Locale, now = new Date(), timeZone = browserTimeZone()): string {
  const nextUtc = nextUtcMidnight(now);
  const time = formatLocalResetClock(nextUtc, locale, timeZone);
  const { hours, minutes } = remainingUntilReset(now, nextUtc);
  if (locale === 'pt-BR') {
    return `Diário às ${time} (hora local ${timeZone}, em ${hours} h ${minutes} min)`;
  }
  return `Täglich um ${time} Uhr (Ortszeit ${timeZone}, in ${hours} Std. ${minutes} Min.)`;
}

export function safeHttpsActionUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') {
      return null;
    }
    if (url.username || url.password) {
      return null;
    }
    if (!ALLOWED_ACTION_HOSTS.has(url.hostname)) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number, locale: Locale): string {
  const decimal = locale === 'de' || locale === 'pt-BR' ? ',' : '.';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', decimal)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${Math.max(0, Math.round(bytes))} B`;
}

export function formatCount(value: number, locale: Locale): string {
  return value.toLocaleString(locale === 'de' ? 'de-CH' : 'pt-BR');
}
