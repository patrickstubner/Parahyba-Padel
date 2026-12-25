import { describe, expect, it } from '@rstest/core';
import { loadTemplates, TEMPLATE_KEY, TEMPLATES } from '../../src/state/templates.ts';

describe('template storage guard', () => {
  it('ignores saved templates whose groupDefs are missing or malformed', () => {
    window.localStorage.setItem(
      TEMPLATE_KEY,
      JSON.stringify([
        {
          id: 'broken',
          namePt: 'Quebrado',
          nameDe: 'Kaputt',
          demo: false,
          format: 'mexicano',
          scoreUnit: 'games',
          scoreMode: 'total',
          targetValue: 6,
          courtNames: ['Quadra 1'],
          courtStreams: [''],
          courtPrios: {},
          minPlayers: '',
          maxPlayers: '',
        },
      ]),
    );
    const loaded = loadTemplates();
    expect(loaded.map((item) => item.id)).toEqual(TEMPLATES.map((item) => item.id));
  });
});
