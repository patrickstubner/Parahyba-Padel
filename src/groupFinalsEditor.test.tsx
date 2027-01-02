import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from '@rstest/core';
import { useState } from 'react';
import { COPY, LOCALES, type Locale } from './i18n.ts';
import { createTournament } from './engine/index.ts';
import { resolveGroupFinalsConfig } from './engine/finals.ts';
import type { AmericanoFinalsMode, AmericanoVariant } from './engine/types.ts';
import { toTournamentInput } from './state/draftOps.ts';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import { groupDisplayName } from './lib/groupDisplayName.ts';
import { finalsModeLabel } from './ui/finalsLabels.ts';
import { SetupScreen } from './ui/SetupScreen.tsx';

function makeDraft(): SetupDraft {
  return {
    ...emptyDraft('2099-12-31'),
    format: 'americano',
    americanoVariant: 'individual',
    grouped: true,
    groups: [
      { id: 'g1', name: 'Alpha', active: true, genderCategory: 'all', finalsEnabled: true, finalsMode: 'semifinals_final' },
      { id: 'g2', name: 'Beta', active: true, genderCategory: 'all', finalsEnabled: false, finalsMode: 'final_only' },
      { id: 'g3', name: 'Gamma', active: true, genderCategory: 'women', finalsEnabled: true, finalsMode: 'quarterfinals_final' },
      { id: 'g4', name: 'Inactive', active: false },
    ],
    players: [
      ...Array.from({ length: 8 }, (_, i) => ({ id: 'a' + i, name: 'Alpha ' + i, groupId: 'g1', mixedPool: 'A' as const })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: 'b' + i, name: 'Beta ' + i, groupId: 'g2', mixedPool: 'A' as const })),
      ...Array.from({ length: 4 }, (_, i) => ({ id: 'c' + i, name: 'Gamma ' + i, groupId: 'g3', mixedPool: 'B' as const, gender: 'female' as const })),
    ],
  };
}

let latest: SetupDraft;

function Harness({ initial, locale = 'en' }: { initial: SetupDraft; locale?: Locale }) {
  const [draft, setDraft] = useState(initial);
  return (
    <SetupScreen
      copy={COPY[locale]}
      locale={locale}
      draft={draft}
      templates={[]}
      selectedTemplate=""
      startBlock=""
      mergeOpen={false}
      mergeSel={[]}
      mergeName=""
      onChange={(next) => {
          latest = next;
          setDraft(next);
        }}
      onSelectTemplate={() => undefined}
      onSaveTemplate={() => undefined}
      onDeleteTemplate={() => undefined}
      onPrepare={() => undefined}
      onToast={() => undefined}
      onMergeToggle={() => undefined}
      onMergeAll={() => undefined}
      onMergeName={() => undefined}
      onMergeConfirm={() => undefined}
      onMergeWithout={() => undefined}
      onMergeClose={() => undefined}
    />
  );
}

afterEach(cleanup);

function el<T extends HTMLElement = HTMLElement>(container: HTMLElement, selector: string): T {
  const found = container.querySelectorAll<T>(selector);
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe('Finals settings in the group editor', () => {
  it.each(LOCALES)('places each group finals controls between the group row and gender options in %s', (locale) => {
    const initial = makeDraft();
    const { container } = render(<Harness initial={initial} locale={locale} />);
    const cards = Array.from(container.querySelectorAll<HTMLElement>('.pp-group-item'));
    expect(cards).toHaveLength(4);

    initial.groups.slice(0, 3).forEach((group, index) => {
      const card = cards[index]!;
      const children = Array.from(card.children);
      expect(children[0]!.classList.contains('pp-group-row')).toBe(true);
      expect(children[1]!.getAttribute('data-am-group-finals')).toBe(group.id);
      expect(children[2]!.getAttribute('data-group-gender-checkboxes')).toBe(group.id);
      expect(children[3]!.textContent).toBe(COPY[locale].groupGenderExplanation);
      const toggle = el<HTMLInputElement>(container, '[data-am-finals-toggle="' + group.id + '"]');
      const select = el<HTMLSelectElement>(container, '[data-am-finals-select="' + group.id + '"]');
      expect(card.contains(toggle)).toBe(true);
      expect(card.contains(select)).toBe(true);
      expect(toggle.getAttribute('aria-label')).toBe(COPY[locale].finalsToggleLabel + ' (' + groupDisplayName(group, COPY[locale]) + ')');
    });

    expect(cards[2]!.querySelector('[data-group-display-name]')?.textContent).toBe(groupDisplayName(initial.groups[2]!, COPY[locale]));
    expect(cards[3]!.querySelector('[data-am-group-finals]')).toBeNull();
    expect(container.querySelector('[data-am-finals-panel]')).toBeNull();
    expect(container.querySelectorAll('[data-am-finals-toggle]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-am-finals-seeding]')).toHaveLength(1);
  });

  it('shows team counts, minimum team hints and fallback warnings', () => {
    const { container } = render(<Harness initial={makeDraft()} />);
    const copy = COPY.en;
    expect(el(container, '[data-am-finals-teams="g1"]').textContent?.trim()).toBe('4 ' + copy.team);
    expect(el(container, '[data-am-finals-teams="g2"]').textContent?.trim()).toBe('2 ' + copy.team);

    const blocked = el<HTMLOptionElement>(container, '[data-am-finals-select="g2"] option[value="semifinals_final"]');
    expect(blocked.disabled).toBe(true);
    expect(blocked.textContent).toBe(finalsModeLabel(copy, 'semifinals_final') + ' (' + copy.finalsMinTeams.replace('{n}', '4') + ')');
    expect(el(container, '[data-am-finals-fallback="g3"]').textContent).toBe(
      copy.finalsFallbackNote.replace('{teams}', '2').replace('{mode}', finalsModeLabel(copy, 'final_only')),
    );
    expect(el<HTMLSelectElement>(container, '[data-am-finals-select="g2"]').disabled).toBe(true);
  });

  it('writes independent group settings to the tournament used by the engine', () => {
    const { container } = render(<Harness initial={makeDraft()} />);
    fireEvent.click(el(container, '[data-am-finals-toggle="g1"]'));
    fireEvent.click(el(container, '[data-am-finals-toggle="g2"]'));
    fireEvent.change(el<HTMLSelectElement>(container, '[data-am-finals-select="g3"]'), { target: { value: 'all_placements' } });
    fireEvent.change(el<HTMLSelectElement>(container, '[data-am-finals-select="g2"]'), { target: { value: 'all_placements' } });

    const expected: Record<string, { enabled: boolean; mode: AmericanoFinalsMode }> = {
      g1: { enabled: false, mode: 'semifinals_final' },
      g2: { enabled: true, mode: 'all_placements' },
      g3: { enabled: true, mode: 'all_placements' },
    };
    const input = toTournamentInput(latest);
    expect(input.groupFinals).toEqual(expected);
    const created = createTournament(input);
    if (!created.ok) throw new Error(created.error.message);
    for (const [id, config] of Object.entries(expected)) {
      expect(resolveGroupFinalsConfig(created.value, id)).toEqual(config);
    }
    expect(el<HTMLSelectElement>(container, '[data-am-finals-select="g1"]').disabled).toBe(true);
    expect(el<HTMLSelectElement>(container, '[data-am-finals-select="g2"]').disabled).toBe(false);
  });

  it('uses tournament defaults for groups without their own finals settings', () => {
    const draft = makeDraft();
    draft.finalsEnabled = true;
    draft.finalsMode = 'final_only';
    draft.groups = draft.groups.map(({ id, name, active }) => ({ id, name, active }));
    const { container } = render(<Harness initial={draft} />);
    expect(el<HTMLInputElement>(container, '[data-am-finals-toggle="g1"]').checked).toBe(true);
    expect(el<HTMLSelectElement>(container, '[data-am-finals-select="g1"]').value).toBe('final_only');
  });

  it.each<AmericanoVariant>(['team', 'individual', 'mixed'])('shows per-group finals for Americano %s and hides them for Mexicano', (variant) => {
    const initial = { ...makeDraft(), americanoVariant: variant };
    const view = render(<Harness initial={initial} />);
    expect(view.container.querySelectorAll('.pp-group-item [data-am-group-finals]')).toHaveLength(3);
    view.unmount();

    const mexicano = render(<Harness initial={{ ...initial, format: 'mexicano' }} />);
    expect(mexicano.container.querySelector('[data-am-finals-toggle]')).toBeNull();
    expect(mexicano.container.querySelector('[data-am-finals-seeding]')).toBeNull();
  });

  it.each([false, true])('keeps tournament-wide finals when no group is active (inactive groups present: %s)', (inactive) => {
    const base = emptyDraft('2099-12-31');
    const initial: SetupDraft = { ...base, format: 'americano', groups: inactive ? base.groups : [], players: [] };
    const { container } = render(<Harness initial={initial} />);
    const panel = el(container, '[data-am-finals-panel="1"]');
    const toggle = el<HTMLInputElement>(panel, '[data-am-finals-toggle="1"]');
    const select = el<HTMLSelectElement>(panel, '[data-am-finals-select="1"]');
    expect(container.querySelector('[data-am-group-finals]')).toBeNull();

    fireEvent.click(toggle);
    fireEvent.change(select, { target: { value: 'all_placements' } });
    expect(toTournamentInput(latest)).toMatchObject({ finalsEnabled: true, finalsMode: 'all_placements' });
    expect(toTournamentInput(latest).groupFinals).toBeUndefined();
  });
});
