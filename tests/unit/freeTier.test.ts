import { describe, expect, it } from '@rstest/core';
import {
  formatLocalResetClock,
  getLocalDailyResetLabel,
  nextUtcMidnight,
  remainingUntilReset,
  safeHttpsActionUrl,
  usageLevel,
  usagePercent,
  WARNING_ORANGE_PCT,
  WARNING_RED_PCT,
} from '../../src/lib/freeTier.ts';

describe('free-tier thresholds and local reset time', () => {
  it('maps usage to green, orange, and red warning levels', () => {
    expect(usageLevel(usagePercent(59, 100))).toBe('green');
    expect(usageLevel(WARNING_ORANGE_PCT)).toBe('orange');
    expect(usageLevel(WARNING_RED_PCT)).toBe('orange');
    expect(usageLevel(WARNING_RED_PCT + 0.1)).toBe('red');
    expect(usageLevel(null)).toBe('green');
    expect(usagePercent(null, 100)).toBeNull();
    expect(usagePercent(50, 0)).toBeNull();
  });

  it('computes the next daily reset from UTC midnight', () => {
    const now = new Date('2026-12-25T21:15:00.000Z');
    expect(nextUtcMidnight(now).toISOString()).toBe('2026-12-26T00:00:00.000Z');
    expect(remainingUntilReset(now, nextUtcMidnight(now))).toEqual({ hours: 2, minutes: 45 });
  });

  it('formats the reset clock in the requested local timezone with a zone label', () => {
    const now = new Date('2026-12-25T21:15:00.000Z');
    const next = nextUtcMidnight(now);
    expect(formatLocalResetClock(next, 'de', 'UTC')).toBe('00:00');
    expect(formatLocalResetClock(next, 'pt-BR', 'America/Fortaleza')).toBe('21:00');

    const german = getLocalDailyResetLabel('de', now, 'Europe/Zurich');
    expect(german).toContain('Täglich um');
    expect(german).toContain('Ortszeit Europe/Zurich');
    expect(german).toContain('2 Std. 45 Min.');
    expect(german.includes('\u00df')).toBe(false);

    const portuguese = getLocalDailyResetLabel('pt-BR', now, 'America/Fortaleza');
    expect(portuguese).toContain('Diário às 21:00');
    expect(portuguese).toContain('hora local America/Fortaleza');
    expect(portuguese).toContain('2 h 45 min');
  });

  it('accepts only allowlisted https action links', () => {
    expect(safeHttpsActionUrl('https://developers.cloudflare.com/d1/platform/limits/')).toBe(
      'https://developers.cloudflare.com/d1/platform/limits/',
    );
    expect(safeHttpsActionUrl('http://developers.cloudflare.com/d1/platform/limits/')).toBeNull();
    expect(safeHttpsActionUrl('https://evil.example/phish')).toBeNull();
    expect(safeHttpsActionUrl(`java${'script'}:alert(1)`)).toBeNull();
  });
});
