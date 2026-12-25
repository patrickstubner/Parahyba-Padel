import { describe, expect, it } from '@rstest/core';
import { foldName, nameMatchesFilter } from '../../src/lib/foldName.ts';

describe('accent- and case-insensitive name folding', () => {
  it('matches joao to João and ignores case', () => {
    expect(foldName('João')).toBe('joao');
    expect(nameMatchesFilter('João', 'joao')).toBe(true);
    expect(nameMatchesFilter('JOÃO', 'JoAo')).toBe(true);
  });

  it('matches müller to Müller and Muller', () => {
    expect(nameMatchesFilter('Müller', 'müller')).toBe(true);
    expect(nameMatchesFilter('Müller', 'muller')).toBe(true);
    expect(nameMatchesFilter('Muller', 'Müller')).toBe(true);
  });

  it('does not match unrelated names', () => {
    expect(nameMatchesFilter('Camila R.', 'joao')).toBe(false);
    expect(nameMatchesFilter('João', '')).toBe(false);
  });
});
