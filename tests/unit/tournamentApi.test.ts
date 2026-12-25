import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { deleteRemoteTournament } from '../../src/lib/tournamentApi.ts';

describe('deleteRemoteTournament', () => {
  afterEach(() => {
    rs.unstubAllGlobals();
  });

  it('returns false when fetch rejects or the server returns 500', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => {
        throw new Error('network down');
      }),
    );
    expect(await deleteRemoteTournament('club-1', false)).toBe(false);

    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'unavailable' }), { status: 500, headers: { 'Content-Type': 'application/json' } })),
    );
    expect(await deleteRemoteTournament('club-1', false)).toBe(false);
  });

  it('returns false for HTML SPA fallback responses and true for JSON success or 404', async () => {
    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
    );
    expect(await deleteRemoteTournament('club-1', false)).toBe(false);

    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })),
    );
    expect(await deleteRemoteTournament('club-1', false)).toBe(true);

    rs.stubGlobal(
      'fetch',
      rs.fn(async () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json' } })),
    );
    expect(await deleteRemoteTournament('club-1', false)).toBe(true);
  });
});
