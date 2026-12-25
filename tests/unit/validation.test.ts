import { describe, expect, it } from '@rstest/core';
import {
  isFlag01,
  isIntegerInRange,
  isValidId,
  isValidSlug,
  validateLivestreamUrl,
} from '../../functions/lib/validation.ts';

describe('livestream_url validation', () => {
  it('accepts empty values and strict https URLs', () => {
    expect(validateLivestreamUrl(null)).toEqual({ ok: true, url: null });
    expect(validateLivestreamUrl('')).toEqual({ ok: true, url: null });
    expect(validateLivestreamUrl('https://youtube.com/live/club')).toEqual({
      ok: true,
      url: 'https://youtube.com/live/club',
    });
  });

  it('rejects http, javascript, data, and malformed URLs', () => {
    expect(validateLivestreamUrl('http://youtube.com/live').ok).toBe(false);
    expect(validateLivestreamUrl(`java${'script:'}alert(1)`).ok).toBe(false);
    expect(validateLivestreamUrl('data:text/html,hi').ok).toBe(false);
    expect(validateLivestreamUrl('https://').ok).toBe(false);
    expect(validateLivestreamUrl('not a url').ok).toBe(false);
    expect(validateLivestreamUrl('https://user:pass@example.com/live').ok).toBe(false);
  });
});

describe('id and bounds helpers', () => {
  it('accepts compact ids and slugs', () => {
    expect(isValidId('trn_01')).toBe(true);
    expect(isValidId('bad id')).toBe(false);
    expect(isValidSlug('torneio-19-12')).toBe(true);
    expect(isValidSlug('Torneio')).toBe(false);
  });

  it('enforces integer bounds and 0/1 flags', () => {
    expect(isIntegerInRange(6, 1, 99)).toBe(true);
    expect(isIntegerInRange(0, 1, 99)).toBe(false);
    expect(isIntegerInRange(1.5, 1, 99)).toBe(false);
    expect(isFlag01(0)).toBe(true);
    expect(isFlag01(1)).toBe(true);
    expect(isFlag01(2)).toBe(false);
  });
});
