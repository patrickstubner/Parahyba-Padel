import { groupDisplayName } from '../lib/groupDisplayName.ts';
import { useState } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { groupColorOf, type GroupColorId } from '../lib/groupColors.ts';
import {
  activeGroups,
  draftFixedPairing,
  isFixedTeamDraft,
  isInvalidMixedManualPair,
  isMixedDraftGroup,
  pairOrSwapTeamPlayers,
  restoreTeamOrder,
  shuffleTeamPairs,
} from '../state/draftOps.ts';
import type { SetupDraft, SetupPlayer } from '../state/templates.ts';
import { GroupBadge } from './GroupBadge.tsx';

interface TeamPairingToolProps {
  copy: CopyBundle;
  draft: SetupDraft;
  onChange: (draft: SetupDraft) => void;
}

interface PairingSection {
  key: string;
  groupId: string | null;
  name: string | null;
  color: GroupColorId | null;
  members: SetupPlayer[];
  pairs: Array<[SetupPlayer, SetupPlayer]>;
  unpaired: SetupPlayer[];
}

function orderDiffers(currentIds: readonly string[], baselineIds: readonly string[]): boolean {
  const rank = new Map(baselineIds.map((id, index) => [id, index]));
  const expected = [...currentIds].sort((a, b) => {
    const rankA = rank.get(a);
    const rankB = rank.get(b);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return 0;
  });
  return expected.some((id, index) => id !== currentIds[index]);
}

/**
 * Interactive fixed-team pairing tool shown in Setup whenever fixed teams are active
 * (Team Americano or Team Mexicano). Operates purely on player list order per group
 * (or ungrouped list), keeping T1/T2 badges, previews, and engine team derivation in sync.
 */
export function TeamPairingTool({ copy, draft, onChange }: TeamPairingToolProps) {
  const [selected, setSelected] = useState<{ sectionKey: string; playerId: string } | null>(null);
  const [baselines, setBaselines] = useState<Record<string, string[]>>({});
  const [manualError, setManualError] = useState<string | null>(null);

  if (!isFixedTeamDraft(draft) || draft.players.length < 2) {
    return null;
  }

  const groups = activeGroups(draft);
  const sections: PairingSection[] =
    groups.length > 0
      ? groups
          .map((group) => ({
            key: group.id,
            groupId: group.id,
            name: groupDisplayName(group, copy),
            color: groupColorOf(draft.groups, group.id),
            members: draft.players.filter((player) => player.groupId === group.id),
            ...draftFixedPairing(draft, group.id),
          }))
          .filter((section) => section.members.length >= 1)
      : [
          {
            key: 'open',
            groupId: null,
            name: null,
            color: null,
            members: draft.players,
            ...draftFixedPairing(draft, null),
          },
        ];

  if (sections.length === 0) {
    return null;
  }

  function ensureBaseline(section: PairingSection) {
    setBaselines((prev) => {
      if (prev[section.key]) {
        return prev;
      }
      return { ...prev, [section.key]: section.members.map((player) => player.id) };
    });
  }

  function handlePlayerClick(section: PairingSection, player: SetupPlayer) {
    setManualError(null);
    if (!selected || selected.sectionKey !== section.key) {
      setSelected({ sectionKey: section.key, playerId: player.id });
      return;
    }
    if (selected.playerId === player.id) {
      setSelected(null);
      return;
    }
    const posA = section.members.findIndex((item) => item.id === selected.playerId);
    const posB = section.members.findIndex((item) => item.id === player.id);
    if (posA < 0 || posB < 0) {
      setSelected({ sectionKey: section.key, playerId: player.id });
      return;
    }
    if (isInvalidMixedManualPair(draft, selected.playerId, player.id)) {
      setManualError(section.key);
      return;
    }
    const sameTeam = isMixedDraftGroup(draft, section.groupId)
      ? section.pairs.some((pair) => pair.some((item) => item.id === selected.playerId) && pair.some((item) => item.id === player.id))
      : Math.floor(posA / 2) === Math.floor(posB / 2);
    if (sameTeam) {
      setSelected(null);
      return;
    }
    ensureBaseline(section);
    onChange(pairOrSwapTeamPlayers(draft, selected.playerId, player.id));
    setSelected(null);
  }

  function handleRandom(section: PairingSection) {
    if (section.members.length < 3) {
      return;
    }
    ensureBaseline(section);
    setSelected(null);
    setManualError(null);
    onChange(shuffleTeamPairs(draft, section.groupId));
  }

  function handleReset(section: PairingSection) {
    const saved = baselines[section.key];
    if (!saved) {
      return;
    }
    setSelected(null);
    setManualError(null);
    onChange(restoreTeamOrder(draft, saved, section.groupId));
    setBaselines((prev) => {
      const next = { ...prev };
      delete next[section.key];
      return next;
    });
  }

  return (
    <div className="pp-team-pair-box" data-team-pairing-tool="1">
      <div className="pp-team-pair-top">
        <div className="pp-team-pair-title">{copy.teamPairTitle}</div>
        <div className="pp-hint">{copy.teamPairHint}</div>
      </div>

      <div className="pp-team-pair-sections">
        {sections.map((section) => {
          const pairCount = section.pairs.length;
          const activeSelection =
            selected && selected.sectionKey === section.key
              ? section.members.find((player) => player.id === selected.playerId) ?? null
              : null;
          const saved = baselines[section.key];
          const canReset = saved !== undefined && orderDiffers(section.members.map((player) => player.id), saved);

          return (
            <div key={section.key} className="pp-team-pair-section" data-team-pair-section={section.key}>
              <div className="pp-team-pair-head">
                <div className="pp-team-pair-head-label">
                  {section.name !== null ? (
                    <GroupBadge name={section.name} color={section.color} />
                  ) : null}
                  <span className="pp-team-pair-count">
                    {pairCount} {copy.team}
                  </span>
                </div>
                <div className="pp-team-pair-actions">
                  <button
                    type="button"
                    className="pp-pill pp-team-pair-action-btn"
                    data-team-pair-random={section.key}
                    disabled={section.members.length < 3}
                    onClick={() => handleRandom(section)}
                  >
                    {'🎲 ' + copy.teamPairRandom}
                  </button>
                  <button
                    type="button"
                    className="pp-pill pp-team-pair-action-btn"
                    data-team-pair-reset={section.key}
                    disabled={!canReset}
                    onClick={() => handleReset(section)}
                  >
                    {'↺ ' + copy.teamPairReset}
                  </button>
                </div>
              </div>

              {activeSelection ? (
                <div className="pp-team-pair-prompt" data-team-pair-prompt={section.key} role="status">
                  <span>{copy.teamPairSelectPartner.replace('{name}', activeSelection.name)}</span>
                  <button
                    type="button"
                    className="pp-team-pair-cancel"
                    aria-label={copy.cancel}
                    onClick={() => setSelected(null)}
                  >
                    ×
                  </button>
                </div>
              ) : null}

              {manualError === section.key ? (
                <div className="pp-group-gender-hint is-error" data-team-pair-error={section.key} role="alert">
                  {copy.groupGenderMixedFixedTeamsHint}
                </div>
              ) : null}
              {isMixedDraftGroup(draft, section.groupId) && section.unpaired.length > 0 ? (
                <div className="pp-group-gender-hint" data-team-pair-mixed-hint={section.key} role="status">
                  {copy.teamPairMixedUnpairedHint.replace('{names}', () => section.unpaired.map((player) => player.name).join(', '))}
                </div>
              ) : null}

              <div className="pp-team-pair-list">
                {section.pairs.map(([playerA, playerB], index) => {
                  const selA = activeSelection?.id === playerA.id;
                  const selB = activeSelection?.id === playerB.id;
                  return (
                    <div key={`${playerA.id}-${playerB.id}`} className="pp-team-pair-row" data-team-pair-row={`${section.key}-${index + 1}`}>
                      <span className="pp-team-pair-badge">{`T${index + 1}`}</span>
                      <div className="pp-team-pair-players">
                        <button
                          type="button"
                          className={selA ? 'pp-team-pair-btn is-selected' : 'pp-team-pair-btn'}
                          data-team-pair-player={playerA.id}
                          aria-pressed={selA}
                          onClick={() => handlePlayerClick(section, playerA)}
                        >
                          {playerA.name}
                        </button>
                        <span className="pp-team-pair-amp" aria-hidden="true">
                          &amp;
                        </span>
                        <button
                          type="button"
                          className={selB ? 'pp-team-pair-btn is-selected' : 'pp-team-pair-btn'}
                          data-team-pair-player={playerB.id}
                          aria-pressed={selB}
                          onClick={() => handlePlayerClick(section, playerB)}
                        >
                          {playerB.name}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {section.unpaired.map((trailing) => (
                  <div key={trailing.id} className="pp-team-pair-row is-unpaired" data-team-pair-unpaired={section.key}>
                    <span className="pp-team-pair-badge is-unpaired">–</span>
                    <div className="pp-team-pair-players">
                      <button
                        type="button"
                        className={activeSelection?.id === trailing.id ? 'pp-team-pair-btn is-selected' : 'pp-team-pair-btn'}
                        data-team-pair-player={trailing.id}
                        aria-pressed={activeSelection?.id === trailing.id}
                        onClick={() => handlePlayerClick(section, trailing)}
                      >
                        {trailing.name}
                      </button>
                      <span className="pp-team-pair-unpaired-label">{copy.teamPairUnpaired}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
