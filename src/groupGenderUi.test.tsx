import { describe, expect, it } from '@rstest/core';
import { fireEvent, render, within } from '@testing-library/react';
import { COPY } from './i18n.ts';
import { SetupScreen } from './ui/SetupScreen.tsx';
import { LiveScreen } from './ui/LiveScreen.tsx';
import { emptyDraft, type SetupDraft } from './state/templates.ts';
import { addGroupToDraft, applyPlayerGroups, canMovePlayerToGroup, movePlayerInDraft } from './state/draftOps.ts';
import { createTournament, generateRound } from './engine/index.ts';
import type { StoredTournament } from './state/storage.ts';

function makeGenderDraft(): SetupDraft {
  const base = emptyDraft('de');
  return {
    ...base,
    grouped: true,
    groups: [
      { id: 'g-m', name: 'Iniciante(M)', active: true, genderCategory: 'men' },
      { id: 'g-f', name: 'Iniciante(F)', active: true, genderCategory: 'women' },
      { id: 'g-mix', name: 'Iniciante(Mix)', active: true, genderCategory: 'mixed' },
    ],
    players: [
      { id: 'p1', name: 'Lucas', groupId: 'g-m', mixedPool: 'A', gender: 'male' },
      { id: 'p2', name: 'Rafael', groupId: 'g-m', mixedPool: 'A', gender: 'male' },
      { id: 'p3', name: 'Bruno', groupId: 'g-m', mixedPool: 'A', gender: 'male' },
      { id: 'p4', name: 'Diego', groupId: 'g-m', mixedPool: 'A', gender: 'male' },
      { id: 'p5', name: 'Ana', groupId: 'g-f', mixedPool: 'B', gender: 'female' },
      { id: 'p6', name: 'Carla', groupId: 'g-f', mixedPool: 'B', gender: 'female' },
      { id: 'p7', name: 'Julia', groupId: 'g-f', mixedPool: 'B', gender: 'female' },
      { id: 'p8', name: 'Maria', groupId: 'g-f', mixedPool: 'B', gender: 'female' },
      { id: 'p9', name: 'Pedro', groupId: 'g-mix', mixedPool: 'A', gender: 'male' },
      { id: 'p10', name: 'Tiago', groupId: 'g-mix', mixedPool: 'A', gender: 'male' },
      { id: 'p11', name: 'Sofia', groupId: 'g-mix', mixedPool: 'B', gender: 'female' },
      { id: 'p12', name: 'Helena', groupId: 'g-mix', mixedPool: 'B' },
    ],
  };
}

describe('Group gender categories UI', () => {
  it('renders group category radios, preselects new group from (Mix), and hides player toggles when all groups are All', () => {
    let draft = emptyDraft('de');
    draft = {
      ...draft,
      grouped: true,
      groups: [{ id: 'g1', name: 'Open', active: true }],
      players: [{ id: 'p1', name: 'Lucas', groupId: 'g1', mixedPool: 'A' }],
    };

    const { container, rerender } = render(
      <SetupScreen
        copy={COPY.de}
        locale="de"
        draft={draft}
        templates={[]}
        selectedTemplate=""
        startBlock=""
        mergeOpen={false}
        mergeSel={[]}
        mergeName=""
        onChange={(next) => { draft = next; }}
        onSelectTemplate={() => {}}
        onSaveTemplate={() => {}}
        onDeleteTemplate={() => {}}
        onPrepare={() => {}}
        onMergeToggle={() => {}}
        onMergeName={() => {}}
        onMergeConfirm={() => {}}
        onMergeAll={() => {}}
        onMergeWithout={() => {}}
        onMergeClose={() => {}}
        onToast={() => {}}
      />,
    );

    // Radios exist for active group and default to All
    const allRadio = container.querySelector<HTMLInputElement>('[data-group-gender-radio="g1:all"]');
    expect(allRadio?.checked).toBe(true);
    // Player gender toggle is NOT shown when all groups are All
    expect(container.querySelector('[data-gender-toggle="p1"]')).toBeNull();

    // Selecting Mixed turns on player gender toggle
    const mixedRadio = container.querySelector<HTMLInputElement>('[data-group-gender-radio="g1:mixed"]')!;
    fireEvent.click(mixedRadio);
    expect(draft.groups[0]?.genderCategory).toBe('mixed');

    rerender(
      <SetupScreen
        copy={COPY.de}
        locale="de"
        draft={draft}
        templates={[]}
        selectedTemplate=""
        startBlock=""
        mergeOpen={false}
        mergeSel={[]}
        mergeName=""
        onChange={(next) => { draft = next; }}
        onSelectTemplate={() => {}}
        onSaveTemplate={() => {}}
        onDeleteTemplate={() => {}}
        onPrepare={() => {}}
        onMergeToggle={() => {}}
        onMergeName={() => {}}
        onMergeConfirm={() => {}}
        onMergeAll={() => {}}
        onMergeWithout={() => {}}
        onMergeClose={() => {}}
        onToast={() => {}}
      />,
    );
    expect(container.querySelector('[data-gender-toggle="p1"]')).not.toBeNull();

    // New group named "Test (Mix)" preselects mixed
    const added = addGroupToDraft(draft, 'Test (Mix)');
    expect(added.groups[added.groups.length - 1]?.genderCategory).toBe('mixed');
  });

  it('shows inline validation hints, blocks Prepare when Mixed pairing is impossible, and disables opposite-gender groups in multi-group dialog', () => {
    const draft = makeGenderDraft();
    let prepared = false;

    const { container } = render(
      <SetupScreen
        copy={COPY.de}
        locale="de"
        draft={draft}
        templates={[]}
        selectedTemplate=""
        startBlock=""
        mergeOpen={false}
        mergeSel={[]}
        mergeName=""
        onChange={() => {}}
        onSelectTemplate={() => {}}
        onSaveTemplate={() => {}}
        onDeleteTemplate={() => {}}
        onPrepare={() => { prepared = true; }}
        onMergeToggle={() => {}}
        onMergeName={() => {}}
        onMergeConfirm={() => {}}
        onMergeAll={() => {}}
        onMergeWithout={() => {}}
        onMergeClose={() => {}}
        onToast={() => {}}
      />,
    );

    // g-mix has 2 M, 1 F, 1 unset => missing gender hint + mixed min error
    expect(container.querySelector('[data-group-gender-missing="g-mix"]')).not.toBeNull();
    expect(container.querySelector('[data-group-gender-mixed-min="g-mix"]')).not.toBeNull();

    // Clicking Prepare is blocked with reason next to action
    fireEvent.click(container.querySelector('[data-prepare-btn="1"]')!);
    expect(prepared).toBe(false);
    expect(container.querySelector('[data-setup-summary="1"]')?.textContent).toContain('Iniciante(Mix)');

    // Open multi-group dialog for male player Lucas (p1): Women group (g-f) must be disabled with reason
    const lucasCard = container.querySelector<HTMLElement>('[data-player-card="p1"]')!;
    fireEvent.keyDown(lucasCard, { key: 'Enter' });
    const dialog = container.querySelector<HTMLElement>('[data-move-menu="1"]')!;
    const womenBtn = within(dialog).getByText(/Iniciante\(F\)/).closest('button')!;
    expect(womenBtn.disabled).toBe(true);
    expect(womenBtn.textContent).toContain(COPY.de.groupGenderDisallowedWomen);

    // Direct draft helpers also reject opposite-gender moves
    expect(canMovePlayerToGroup(draft, 'p1', 'g-f')).toBe(false);
    expect(movePlayerInDraft(draft, 'p1', 'g-f')).toBe(draft);
    const applyRes = applyPlayerGroups(draft, 'p1', ['g-m', 'g-f']);
    expect(applyRes.ok).toBe(false);
    if (!applyRes.ok) expect(applyRes.reason).toBe('gender_mismatch');
  });

  it('LiveScreen: disables opposite-gender target in Move Group and logs emergency gender substitution override', () => {
    const created = createTournament({
      format: 'americano',
      americanoVariant: 'individual',
      courtCount: 2,
      groups: [
        { id: 'gM', name: 'Men', genderCategory: 'men' },
        { id: 'gF', name: 'Women', genderCategory: 'women' },
      ],
      players: [
        { id: 'm1', name: 'M1', groupId: 'gM', gender: 'male' },
        { id: 'm2', name: 'M2', groupId: 'gM', gender: 'male' },
        { id: 'm3', name: 'M3', groupId: 'gM', gender: 'male' },
        { id: 'm4', name: 'M4', groupId: 'gM', gender: 'male' },
        { id: 'm5', name: 'M5', groupId: 'gM', gender: 'male' },
        { id: 'f1', name: 'F1', groupId: 'gF', gender: 'female' },
        { id: 'f2', name: 'F2', groupId: 'gF', gender: 'female' },
        { id: 'f3', name: 'F3', groupId: 'gF', gender: 'female' },
        { id: 'f4', name: 'F4', groupId: 'gF', gender: 'female' },
        { id: 'f5', name: 'F5', groupId: 'gF', gender: 'female' },
      ],
    });
    if (!created.ok) throw new Error(created.error.message);
    const r1 = generateRound(created.value, { groupId: 'gM' });
    if (!r1.ok) throw new Error(r1.error.message);
    const r2 = generateRound(r1.value.state, { groupId: 'gF' });
    if (!r2.ok) throw new Error(r2.error.message);

    let current: StoredTournament = {
      id: 't1',
      slug: 't1',
      title: 'Live Gender Test',
      eventDate: '2027-01-02',
      completedAt: null,
      livestreams: {},
      engine: r2.value.state,
      phase: 'live',
      startTime: '18:00',
      endTime: '21:00',
      randomRounds: [],
      groupRandomRounds: {},
      queuedMatchIds: [],
      version: 1,
      isTest: false,
    };

    const gFMatch = current.engine.matches.find((m) => m.groupId === 'gF')!;
    const gFPlaying = new Set([...gFMatch.teamA, ...gFMatch.teamB]);
    const freeFemale = ['f1', 'f2', 'f3', 'f4', 'f5'].find((id) => !gFPlaying.has(id))!;
    const gMMatch = current.engine.matches.find((m) => m.groupId === 'gM')!;
    const injuredMale = gMMatch.teamA[0];

    const { container } = render(
      <LiveScreen
        copy={COPY.en}
        locale="en"
        tournament={current}
        pendingScores={{}}
        organizerName="Patrick"
        onPending={() => {}}
        onTournament={(next) => { current = next; }}
        onSetup={() => {}}
        onToast={() => {}}
      />,
    );

    // Open Players & Groups roster panel
    const rosterToggle = container.querySelector<HTMLButtonElement>('[data-roster-toggle]');
    expect(rosterToggle).not.toBeNull();
    if (rosterToggle!.getAttribute('aria-expanded') !== 'true') {
      fireEvent.click(rosterToggle!);
    }

    // Open edit for injuredMale
    const entry = container.querySelector<HTMLElement>(`[data-roster-entry="${injuredMale}"]`)!;
    expect(entry).not.toBeNull();
    fireEvent.click(entry.querySelector('[data-edit-player-btn]')!);

    // Move group select disables Women group
    const moveBtn = entry.querySelector<HTMLButtonElement>('[data-move-group-btn]');
    expect(moveBtn).not.toBeNull();
    fireEvent.click(moveBtn!);
    const select = container.querySelector<HTMLSelectElement>(`[data-move-target="${injuredMale}"]`)!;
    const womenOpt = [...select.options].find((o) => o.value === 'gF')!;
    expect(womenOpt.disabled).toBe(true);

    // Open substitute panel for injuredMale
    const subBtn = entry.querySelector<HTMLButtonElement>('[data-sub-btn]')!;
    fireEvent.click(subBtn);

    // Emergency toggle is OFF by default
    const toggle = container.querySelector<HTMLInputElement>(`[data-sub-allow-any-gender="${injuredMale}"]`)!;
    expect(toggle.checked).toBe(false);

    // Turn ON emergency toggle -> warning appears, freeFemale becomes selectable
    fireEvent.click(toggle);
    expect(container.querySelector(`[data-sub-any-gender-warning="${injuredMale}"]`)).not.toBeNull();

    // Switch source to other_team, pick freeFemale, confirm
    const otherRadio = container.querySelector<HTMLInputElement>('[data-sub-source="other_team"]')!;
    fireEvent.click(otherRadio);
    const candSelect = container.querySelector<HTMLSelectElement>(`[data-sub-candidate="${injuredMale}"]`)!;
    fireEvent.change(candSelect, { target: { value: freeFemale } });
    fireEvent.click(container.querySelector<HTMLButtonElement>(`[data-sub-confirm="${injuredMale}"]`)!);

    expect(current.multiGroupOverrides?.some((o) => o.kind === 'gender_substitution')).toBe(true);
  });
});
