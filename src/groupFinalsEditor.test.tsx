import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from '@rstest/core';
import { useState } from 'react';
import { COPY, LOCALES, type Locale } from './i18n.ts';
import { createTournament, validateTournamentInput } from './engine/index.ts';
import { finalsStatus, planNextFinalsRound, resolveGroupFinalsConfig } from './engine/finals.ts';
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

function choose(container: HTMLElement, id: string, value: string) {
  fireEvent.change(el<HTMLSelectElement>(container, '[data-am-finals-select="' + id + '"]'), { target: { value } });
}

function chooseValue(container: HTMLElement, id: string): string {
  return el<HTMLSelectElement>(container, '[data-am-finals-select="' + id + '"]').value;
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
      if (group.genderCategory !== 'all') {
        expect(children.shift()!.getAttribute('data-group-display-name')).toBe(group.id);
      }
      expect(children[0]!.classList.contains('pp-group-row')).toBe(true);
      expect(children[1]!.getAttribute('data-am-group-finals')).toBe(group.id);
      expect(children[2]!.getAttribute('data-group-gender-checkboxes')).toBe(group.id);
      expect(children[3]!.textContent).toBe(COPY[locale].groupGenderExplanation);
      const select = el<HTMLSelectElement>(container, '[data-am-finals-select="' + group.id + '"]');
      expect(card.contains(select)).toBe(true);
      expect(select.disabled).toBe(false);
      expect(select.getAttribute('aria-label')).toBe(COPY[locale].finalsModeLabel + ' (' + groupDisplayName(group, COPY[locale]) + ')');
      expect(select.options[0]!.value).toBe('none');
      expect(select.options[0]!.textContent).toBe(COPY[locale].finalsNone);
      expect(COPY[locale].finalsNone.trim().length).toBeGreaterThan(0);
      expect(select.value).toBe(group.finalsEnabled ? group.finalsMode : 'none');
      expect(select.nextElementSibling).toBe(el(container, '[data-am-finals-teams="' + group.id + '"]'));
    });

    expect(cards[2]!.querySelector('[data-group-display-name]')?.textContent).toBe(groupDisplayName(initial.groups[2]!, COPY[locale]));
    expect(cards[3]!.querySelector('[data-am-group-finals]')).toBeNull();
    expect(container.querySelector('[data-am-finals-panel]')).toBeNull();
    expect(container.querySelector('[data-am-finals-toggle]')).toBeNull();
    expect(container.querySelectorAll('[data-am-finals-select]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-am-finals-seeding]')).toHaveLength(1);
  });

  const finalsCountModes: Array<[string, Partial<SetupDraft>, number]> = [
    ['Individual Americano', { format: 'americano', americanoVariant: 'individual' }, 4],
    ['Mixed Americano', { format: 'americano', americanoVariant: 'mixed' }, 4],
    ['Team Americano', { format: 'americano', americanoVariant: 'team' }, 2],
  ];

  it.each(finalsCountModes)('counts Mixed group finals teams for %s', (_name, mode, expected) => {
    const base = makeDraft();
    const genders = ['male', 'male', 'male', 'male', 'male', 'male', 'female', 'female'] as const;
    const initial: SetupDraft = {
      ...base,
      ...mode,
      groups: [{ id: 'g1', name: 'Mixed', active: true, genderCategory: 'mixed', finalsEnabled: true, finalsMode: 'semifinals_final' }],
      players: genders.map((gender, i) => ({ id: 'm' + i, name: 'Mixed ' + i, groupId: 'g1', mixedPool: 'A' as const, gender })),
    };
    const { container } = render(<Harness initial={initial} />);
    const copy = COPY.en;
    expect(el(container, '[data-am-finals-teams="g1"]').textContent?.trim()).toBe(expected + ' ' + copy.team);
    const semifinals = el<HTMLOptionElement>(container, '[data-am-finals-select="g1"] option[value="semifinals_final"]');
    expect(semifinals.disabled).toBe(expected < 4);
    expect(container.querySelector('[data-am-group-finals="g1"] .pp-finals-fallback') !== null).toBe(expected < 4);
  });

  it('counts open group finals teams independently of gender in every Americano mode', () => {
    for (const americanoVariant of ['individual', 'mixed', 'team'] as const) {
      const { container, unmount } = render(<Harness initial={{ ...makeDraft(), americanoVariant }} />);
      expect(el(container, '[data-am-finals-teams="g1"]').textContent?.trim()).toBe('4 ' + COPY.en.team);
      unmount();
    }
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
    expect(chooseValue(container, 'g2')).toBe('none');
  });

  it('writes independent group settings to the tournament used by the engine', () => {
    const { container } = render(<Harness initial={makeDraft()} />);
    choose(container, 'g1', 'none');
    choose(container, 'g3', 'all_placements');
    choose(container, 'g2', 'all_placements');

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
    expect(chooseValue(container, 'g1')).toBe('none');
    expect(chooseValue(container, 'g2')).toBe('all_placements');
  });

  it('produces the same validated tournament and schedule as previously disabled finals', () => {
    const { container } = render(<Harness initial={makeDraft()} />);
    choose(container, 'g1', 'none');
    choose(container, 'g3', 'none');
    expect(container.querySelector('[data-am-finals-seeding]')).toBeNull();
    expect(container.querySelector('[data-am-finals-fallback]')).toBeNull();

    const previous = makeDraft();
    previous.groups = previous.groups.map((group) => (group.active ? { ...group, finalsEnabled: false } : group));
    previous.groups[0] = { ...previous.groups[0]!, finalsMode: 'semifinals_final' };
    expect(toTournamentInput(latest)).toEqual(toTournamentInput(previous));

    const validated = validateTournamentInput(toTournamentInput(latest));
    const previousValidated = validateTournamentInput(toTournamentInput(previous));
    expect(validated.ok).toBe(true);
    expect(validated).toEqual(previousValidated);

    const created = createTournament(toTournamentInput(latest));
    const previousCreated = createTournament(toTournamentInput(previous));
    if (!created.ok || !previousCreated.ok) throw new Error('Tournament creation failed');
    for (const id of ['g1', 'g2', 'g3']) {
      expect(finalsStatus(created.value, id).enabled).toBe(false);
      expect(finalsStatus(created.value, id)).toEqual(finalsStatus(previousCreated.value, id));
      expect(planNextFinalsRound(created.value, id)).toEqual(planNextFinalsRound(previousCreated.value, id));
    }
    expect(created.value.config.finalsEnabled).toBe(false);
    expect(JSON.stringify(toTournamentInput(latest))).not.toContain('"mode":"none"');

    const invalid = validateTournamentInput({
      ...toTournamentInput(latest),
      groupFinals: { g1: { enabled: false, mode: 'none' as AmericanoFinalsMode } },
    });
    expect(invalid.ok).toBe(false);

    choose(container, 'g1', 'unknown');
    expect(latest.groups[0]).toMatchObject({ finalsEnabled: false, finalsMode: 'semifinals_final' });
  });

  it('defaults newly created groups to no final round', () => {
    const base = { ...emptyDraft('2099-12-31'), format: 'americano' as const };
    expect(base.groups.every((group) => group.finalsEnabled === false)).toBe(true);
    const initial: SetupDraft = { ...base, finalsEnabled: true, groups: [] };
    const { container } = render(<Harness initial={initial} />);
    fireEvent.change(el<HTMLInputElement>(container, 'input[aria-label="' + COPY.en.newGroupName + '"]'), {
      target: { value: 'New group' },
    });
    fireEvent.click(Array.from(container.querySelectorAll('button')).find((button) => button.textContent === COPY.en.addGroup)!);
    const select = el<HTMLSelectElement>(container, '.pp-group-item [data-am-finals-select]');
    expect(select.value).toBe('none');
    expect(latest.groups[0]!.finalsEnabled).toBe(false);
  });

  it('shows the display name above the name input and updates it live', () => {
    const draft: SetupDraft = {
      ...emptyDraft('2099-12-31'),
      format: 'americano',
      grouped: true,
      groups: [{ id: 'g1', name: 'Intermediário', active: true }],
    };
    const { container } = render(<Harness initial={draft} locale="de" />);
    const card = el(container, '.pp-group-item');
    expect(card.querySelector('[data-group-display-name]')).toBeNull();

    fireEvent.click(el(container, '[data-group-gender-checkbox="g1:women"]'));
    expect(card.firstElementChild?.getAttribute('data-group-display-name')).toBe('g1');
    expect(card.firstElementChild?.textContent).toBe('Intermediário (Frauen)');
    expect(card.firstElementChild?.nextElementSibling?.classList.contains('pp-group-row')).toBe(true);

    fireEvent.change(el<HTMLInputElement>(container, '.pp-group-row > .pp-input'), { target: { value: 'Avançado' } });
    expect(card.firstElementChild?.textContent).toBe('Avançado (Frauen)');

    fireEvent.click(el(container, '[data-group-gender-checkbox="g1:men"]'));
    expect(card.firstElementChild?.textContent).toBe('Avançado (Mixed)');

    fireEvent.click(el(container, '[data-group-gender-checkbox="g1:men"]'));
    fireEvent.click(el(container, '[data-group-gender-checkbox="g1:women"]'));
    expect(card.querySelector('[data-group-display-name]')).toBeNull();
    expect(card.firstElementChild?.classList.contains('pp-group-row')).toBe(true);
  });

  it('uses tournament defaults for groups without their own finals settings', () => {
    const draft = makeDraft();
    draft.finalsEnabled = true;
    draft.finalsMode = 'final_only';
    draft.groups = draft.groups.map(({ id, name, active }) => ({ id, name, active }));
    const { container } = render(<Harness initial={draft} />);
    expect(chooseValue(container, 'g1')).toBe('final_only');
    choose(container, 'g1', 'none');
    expect(toTournamentInput(latest).groupFinals?.g1).toEqual({ enabled: false, mode: 'final_only' });
  });

  it.each<AmericanoVariant>(['team', 'individual', 'mixed'])('shows per-group finals for Americano %s and hides them for Mexicano', (variant) => {
    const initial = { ...makeDraft(), americanoVariant: variant };
    const view = render(<Harness initial={initial} />);
    expect(view.container.querySelectorAll('.pp-group-item [data-am-group-finals]')).toHaveLength(3);
    view.unmount();

    const mexicano = render(<Harness initial={{ ...initial, format: 'mexicano' }} />);
    expect(mexicano.container.querySelector('[data-am-finals-select]')).toBeNull();
    expect(mexicano.container.querySelector('[data-am-finals-seeding]')).toBeNull();
  });

  it.each([false, true])('keeps tournament-wide finals when no group is active (inactive groups present: %s)', (inactive) => {
    const base = emptyDraft('2099-12-31');
    const initial: SetupDraft = { ...base, format: 'americano', groups: inactive ? base.groups : [], players: [] };
    const { container } = render(<Harness initial={initial} />);
    const panel = el(container, '[data-am-finals-panel="1"]');
    const select = el<HTMLSelectElement>(panel, '[data-am-finals-select="1"]');
    expect(container.querySelector('[data-am-group-finals]')).toBeNull();
    expect(panel.querySelector('input[type="checkbox"]')).toBeNull();
    expect(select.value).toBe('none');

    fireEvent.change(select, { target: { value: 'all_placements' } });
    expect(toTournamentInput(latest)).toMatchObject({ finalsEnabled: true, finalsMode: 'all_placements' });
    expect(toTournamentInput(latest).groupFinals).toBeUndefined();

    fireEvent.change(select, { target: { value: 'none' } });
    expect(toTournamentInput(latest)).toMatchObject({ finalsEnabled: false, finalsMode: 'all_placements' });
    expect(select.value).toBe('none');
  });
});
