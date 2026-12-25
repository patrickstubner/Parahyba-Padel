import { describe, expect, it } from '@rstest/core';
import { clearInviteHash, inviteUrl, readInviteTokenFromHash, takeInviteTokenFromLocation } from '../../src/lib/inviteToken.ts';
import { qrEncode } from '../../src/lib/qrEncode.ts';
import { parseAppRoute } from '../../src/lib/appRoute.ts';

const TOKEN = 'A'.repeat(43);

describe('invite fragment handling and local QR encoding', () => {
  it('reads #token= values and ignores query-like hashes without a token', () => {
    expect(readInviteTokenFromHash(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(readInviteTokenFromHash('#token=short')).toBeNull();
    expect(readInviteTokenFromHash(`#${TOKEN}`)).toBeNull();
    expect(inviteUrl('club-open', TOKEN, 'https://example.test')).toBe(`https://example.test/t/club-open/einladen#token=${TOKEN}`);
    expect(parseAppRoute('/t/club-open/einladen')).toEqual({ kind: 'invite', slug: 'club-open' });
    expect(parseAppRoute('/t/club-open')).toEqual({ kind: 'spectator', slug: 'club-open' });
  });

  it('clears the fragment from the address bar', () => {
    window.history.replaceState({}, '', `/t/club-open/einladen#token=${TOKEN}`);
    expect(takeInviteTokenFromLocation()).toBe(TOKEN);
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/t/club-open/einladen');
    clearInviteHash();
    expect(window.location.hash).toBe('');
  });

  it('strips #token= after a same-document hashchange', () => {
    window.history.replaceState({}, '', '/t/club-open/einladen');
    window.location.hash = `#token=${TOKEN}`;
    expect(takeInviteTokenFromLocation()).toBe(TOKEN);
    expect(window.location.hash).toBe('');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(window.location.hash).toBe('');
  });

  it('encodes invite URLs as a local QR matrix', () => {
    const matrix = qrEncode(`https://example.test/t/club-open/einladen#token=${TOKEN}`);
    expect(matrix).not.toBeNull();
    expect(matrix?.length).toBeGreaterThan(20);
    expect(matrix?.[0]?.some(Boolean)).toBe(true);
  });
});
