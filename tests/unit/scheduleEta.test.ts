import { describe, expect, it } from '@rstest/core';
import {
  computeAmericanoRoundEtas,
  createTournament,
  estimateInitialRoundMinutes,
  generateRound,
  parseScheduledStartMs,
} from '../../src/engine/index.ts';

function mustOk<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function makePlayers(count: number) {
  return Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}` }));
}

describe('Americano dynamic approximate match times (ETAs)', () => {
  it('estimates realistic initial round durations for Golden-Point games and points', () => {
    // First to 3 games (Golden Point): ~4.65 * 3.25 + 2 = 17 min
    expect(estimateInitialRoundMinutes({ scoreUnit: 'games', scoreMode: 'target', targetValue: 3 })).toBe(17);
    // Total 6 games (Golden Point): 6 * 3.25 + 2 = 22 min
    expect(estimateInitialRoundMinutes({ scoreUnit: 'games', scoreMode: 'total', targetValue: 6 })).toBe(22);
    // Total 21 points: 21 * 0.65 + 2 = 16 min
    expect(estimateInitialRoundMinutes({ scoreUnit: 'points', scoreMode: 'total', targetValue: 21 })).toBe(16);
    // First to 16 points: 25.6 * 0.65 + 2 = 19 min
    expect(estimateInitialRoundMinutes({ scoreUnit: 'points', scoreMode: 'target', targetValue: 16 })).toBe(19);
    // Clamps extreme values
    expect(estimateInitialRoundMinutes({ scoreUnit: 'points', scoreMode: 'total', targetValue: 1 })).toBe(5);
    expect(estimateInitialRoundMinutes({ scoreUnit: 'games', scoreMode: 'total', targetValue: 50 })).toBe(90);
  });

  it('parses valid local dates/times and rejects missing or invalid values', () => {
    const ms = parseScheduledStartMs('2026-12-27', '16:30');
    expect(ms).not.toBeNull();
    const d = new Date(ms!);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(27);
    expect(d.getHours()).toBe(16);
    expect(d.getMinutes()).toBe(30);

    expect(parseScheduledStartMs('2026-12-27', '')).toBeNull();
    expect(parseScheduledStartMs('2026-12-27', '25:00')).toBeNull();
    expect(parseScheduledStartMs('2026-02-31', '16:30')).toBeNull();
    expect(parseScheduledStartMs('not-a-date', '16:30')).toBeNull();
  });

  it('computes initial upcoming ETAs and adapts dynamically for speedup and slowdown', () => {
    // 6 total games -> initial = 22 min
    const base = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        players: makePlayers(8),
        courtCount: 2,
        scoreUnit: 'games',
        scoreMode: 'total',
        targetValue: 6,
      }),
    );
    const r1 = mustOk(generateRound(base));
    const startMs = parseScheduledStartMs('2026-12-27', '16:00')!;

    // Before start (upcoming): R1=16:00, R2=16:22, R3=16:44
    const upcoming = computeAmericanoRoundEtas({
      state: r1.state,
      groupId: null,
      eventDate: '2026-12-27',
      startTime: '16:00',
      phase: 'upcoming',
      roundNumbers: [1, 2, 3],
      nowMs: startMs - 10 * 60_000,
    });
    expect(upcoming.roundMinutes).toBe(22);
    expect(upcoming.adapted).toBe(false);
    expect(upcoming.times).toEqual({ 1: '16:00', 2: '16:22', 3: '16:44' });

    // Advance to Round 2 after Round 1 finished fast in 12 minutes (at 16:12)
    const r2 = mustOk(generateRound(r1.state));
    const fast = computeAmericanoRoundEtas({
      state: r2.state,
      groupId: null,
      eventDate: '2026-12-27',
      startTime: '16:00',
      phase: 'live',
      roundNumbers: [3, 4],
      startedAt: startMs,
      roundCompletedAt: { '': { 1: startMs + 12 * 60_000 } },
      nowMs: startMs + 13 * 60_000,
    });
    expect(fast.adapted).toBe(true);
    // Blended: 0.5 * 22 + 0.5 * 12 = 17 min -> R3 at 16:12 + 17 = 16:29, R4 at 16:46 (shifted earlier than 16:44 / 17:06)
    expect(fast.roundMinutes).toBe(17);
    expect(fast.times).toEqual({ 3: '16:29', 4: '16:46' });

    // Advance to Round 2 after Round 1 finished slowly in 34 minutes (at 16:34)
    const slow = computeAmericanoRoundEtas({
      state: r2.state,
      groupId: null,
      eventDate: '2026-12-27',
      startTime: '16:00',
      phase: 'live',
      roundNumbers: [3, 4],
      startedAt: startMs,
      roundCompletedAt: { '': { 1: startMs + 34 * 60_000 } },
      nowMs: startMs + 35 * 60_000,
    });
    expect(slow.adapted).toBe(true);
    // Blended: 0.5 * 22 + 0.5 * 34 = 28 min -> R3 at 16:34 + 28 = 17:02, R4 at 17:30 (shifted later)
    expect(slow.roundMinutes).toBe(28);
    expect(slow.times).toEqual({ 3: '17:02', 4: '17:30' });

    // Never shows a time in the past when current round runs overtime
    const overtime = computeAmericanoRoundEtas({
      state: r2.state,
      groupId: null,
      eventDate: '2026-12-27',
      startTime: '16:00',
      phase: 'live',
      roundNumbers: [3],
      startedAt: startMs,
      roundCompletedAt: { '': { 1: startMs + 34 * 60_000 } },
      nowMs: startMs + 75 * 60_000, // 17:15
    });
    expect(overtime.times[3]).toBe('17:15');
  });

  it('omits ETAs for Mexicano or missing startTime', () => {
    const mex = mustOk(
      createTournament({
        format: 'mexicano',
        players: makePlayers(8),
        courtCount: 2,
      }),
    );
    const mexRes = computeAmericanoRoundEtas({
      state: mex,
      groupId: null,
      eventDate: '2026-12-27',
      startTime: '16:00',
      phase: 'live',
      roundNumbers: [2, 3],
    });
    expect(mexRes.times).toEqual({});

    const am = mustOk(
      createTournament({
        format: 'americano',
        americanoVariant: 'team',
        players: makePlayers(8),
        courtCount: 2,
      }),
    );
    const noTime = computeAmericanoRoundEtas({
      state: am,
      groupId: null,
      eventDate: '2026-12-27',
      startTime: '',
      phase: 'live',
      roundNumbers: [2, 3],
    });
    expect(noTime.times).toEqual({});
  });
});
