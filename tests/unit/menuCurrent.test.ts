import { describe, expect, it } from '@rstest/core';
import { getMenuCurrentTournament, type MenuTournament } from '../../src/state/menuCurrent.ts';

const running: MenuTournament = {
  id: 'live',
  title: 'Live Cup',
  date: '2026-12-25',
  status: 'running',
  format: 'Americano',
};

const finished: MenuTournament = {
  id: 'done',
  title: 'Last Week',
  date: '2026-12-20',
  status: 'done',
  completedAt: '2026-12-20',
  format: 'Mexicano',
};

describe('menu current tournament window', () => {
  it('prefers a running tournament', () => {
    const current = getMenuCurrentTournament([finished, running], new Date('2026-12-25T12:00:00'));
    expect(current?.tournament.id).toBe('live');
    expect(current?.kind).toBe('running');
  });

  it('keeps a finished tournament on top for fewer than 7 days', () => {
    const current = getMenuCurrentTournament([finished], new Date('2026-12-26T12:00:00'));
    expect(current?.kind).toBe('recent');
  });

  it('hides a finished tournament after the 7-day window', () => {
    const current = getMenuCurrentTournament([finished], new Date('2026-12-27T12:00:00'));
    expect(current).toBeNull();
  });
});
