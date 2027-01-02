import { groupDisplayName } from '../lib/groupDisplayName.ts';
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { CopyBundle } from '../i18n.ts';
import { genderOfPerson, isPersonAllowedInGroup, sanitizeGroupGenderCategory, validateGroupGenderMembers } from '../engine/index.ts';
import { addPlayerToDraft, assignDefaultGroups, draftFixedPairing, draftGroupMembersWithGender, applyPlayerGroups, canMovePlayerToGroup, hasGenderedGroups, isFixedTeamDraft, movePlayerInDraft, personGroupIds, removePlayerFromDraft, reorderPlayer, setPlayerGender, activeGroups } from '../state/draftOps.ts';
import type { SetupDraft } from '../state/templates.ts';
import { GroupBadge, GroupColorDot } from './GroupBadge.tsx';
import { groupColorOf } from '../lib/groupColors.ts';

interface PlayerBoardProps {
  copy: CopyBundle;
  draft: SetupDraft;
  maxReached: boolean;
  remainingSlots?: number | null;
  maxReachedMessage?: string;
  onChange: (draft: SetupDraft) => void;
  onToast: (message: string) => void;
  /** Marks the player name input as invalid after a blocked start attempt. */
  nameInputInvalid?: boolean;
}

interface DragState {
  playerId: string;
  sx: number;
  sy: number;
  active: boolean;
  mouse: boolean;
  fromHandle: boolean;
  moved: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

interface DropSpot {
  groupId: string;
  index: number;
  twoCol: boolean;
}

export function PlayerBoard({ copy, draft, maxReached, onChange, onToast, nameInputInvalid }: PlayerBoardProps) {
  const [name, setName] = useState('');
  const [moveFor, setMoveFor] = useState<string | null>(null);
  /** Pending multi-group selection inside the open dialog; discarded on cancel/close. */
  const [groupSelection, setGroupSelection] = useState<string[] | null>(null);
  const [groupHint, setGroupHint] = useState<'none' | 'limit' | 'gender_mismatch' | null>(null);
  const [dropRejectedHint, setDropRejectedHint] = useState<string | null>(null);
  const [newOnes, setNewOnes] = useState<string[]>([]);
  const [dragPlayer, setDragPlayer] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 });
  const [dropSpot, setDropSpot] = useState<DropSpot | null>(null);
  const [pressHold, setPressHold] = useState<string | null>(null);
  const cardDrag = useRef<DragState | null>(null);
  const pendingTap = useRef<string | null>(null);
  const draftRef = useRef(draft);
  const groups = activeGroups(draft);
  const showGenderToggle = hasGenderedGroups(draft) || (draft.format === 'americano' && draft.americanoVariant === 'mixed');
  const fixedTeams = isFixedTeamDraft(draft);

  function openMoveMenu(playerId: string | null, source: SetupDraft = draftRef.current) {
    setMoveFor(playerId);
    setGroupSelection(playerId === null ? null : personGroupIds(source, playerId));
    setGroupHint(null);
  }

  function toggleGroupSelection(groupId: string) {
    setGroupSelection((current) => {
      const base = current ?? [];
      return base.includes(groupId) ? base.filter((id) => id !== groupId) : [...base, groupId];
    });
    setGroupHint(null);
  }

  function applyGroupSelection(playerId: string) {
    const limitText = draft.maxPlayers.trim();
    const limit = /^\d{1,2}$/.test(limitText) ? Number.parseInt(limitText, 10) : null;
    const result = applyPlayerGroups(draft, playerId, groupSelection ?? [], limit !== null && limit > 0 ? limit : null);
    if (!result.ok) {
      if (result.reason === 'none_selected') {
        setGroupHint('none');
      } else if (result.reason === 'limit') {
        setGroupHint('limit');
      } else if (result.reason === 'gender_mismatch') {
        setGroupHint('gender_mismatch');
      }
      return;
    }
    onChange(result.draft);
    openMoveMenu(null);
  }

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  function onCardKeyDown(event: ReactKeyboardEvent, playerId: string, groupedCard: boolean) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onChange(reorderPlayer(draft, playerId, -1));
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      onChange(reorderPlayer(draft, playerId, 1));
      return;
    }
    if (groupedCard && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openMoveMenu(playerId);
    }
  }

  function submitPlayer() {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean) {
      return;
    }
    if (draft.players.some((player) => player.name.toLowerCase() === clean.toLowerCase())) {
      onToast(copy.playerExists);
      return;
    }
    if (maxReached) {
      return;
    }
    const next = addPlayerToDraft(draft, clean);
    const added = next.players[next.players.length - 1];
    onChange(next);
    if (added && groups.length > 0) {
      setNewOnes((current) => [...current, added.id]);
      openMoveMenu(added.id, next);
    }
    setName('');
  }

  function dropSpotAt(x: number, y: number, dragged: string): DropSpot | null {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const zone = el?.closest?.('[data-group-drop]') as HTMLElement | null;
    if (!zone) {
      return groups.length === 0 ? { groupId: '', index: draftRef.current.players.length, twoCol: true } : null;
    }
    const groupId = zone.getAttribute('data-group-drop') ?? '';
    const cards = ([...zone.querySelectorAll('[data-card-player]')] as HTMLElement[]).filter(
      (card) => card.getAttribute('data-card-player') !== dragged,
    );
    const grid = zone.querySelector('.pp-group-grid, .pp-player-grid') as HTMLElement | null;
    const twoCol = !!grid && getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length >= 2;
    if (cards.length === 0) {
      return { groupId, index: 0, twoCol };
    }
    const cardEl = el?.closest?.('[data-card-player]') as HTMLElement | null;
    if (cardEl && zone.contains(cardEl)) {
      const id = cardEl.getAttribute('data-card-player');
      if (id === dragged) {
        const members = draftRef.current.players.filter((player) => (groups.length > 0 ? player.groupId === groupId : true));
        return { groupId, index: members.findIndex((player) => player.id === dragged), twoCol };
      }
      const index = cards.indexOf(cardEl);
      const rect = cardEl.getBoundingClientRect();
      const before = twoCol ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
      return { groupId, index: before ? index : index + 1, twoCol };
    }
    return { groupId, index: cards.length, twoCol };
  }

  function beginCardPointer(event: ReactPointerEvent, playerId: string, fromHandle: boolean) {
    const target = event.target as HTMLElement | null;
    if (!fromHandle && (target?.closest?.('[data-remove-player]') || target?.closest?.('[data-gender-toggle]'))) {
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    if (!fromHandle && event.pointerType !== 'mouse') {
      const state: DragState = {
        playerId,
        sx: event.clientX,
        sy: event.clientY,
        active: false,
        mouse: false,
        fromHandle: false,
        moved: false,
        timer: null,
      };
      state.timer = setTimeout(() => {
        if (cardDrag.current !== state || state.moved) {
          return;
        }
        state.active = true;
        state.timer = null;
        setPressHold(playerId);
        setDragPlayer(playerId);
        setDragPos({ x: state.sx, y: state.sy });
        openMoveMenu(null);
      }, 220);
      cardDrag.current = state;
      return;
    }
    cardDrag.current = {
      playerId,
      sx: event.clientX,
      sy: event.clientY,
      active: fromHandle,
      mouse: event.pointerType === 'mouse',
      fromHandle,
      moved: false,
      timer: null,
    };
    if (fromHandle) {
      setDragPlayer(playerId);
      setDragPos({ x: event.clientX, y: event.clientY });
      openMoveMenu(null);
    }
  }

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const state = cardDrag.current;
      if (!state) {
        return;
      }
      const dist = Math.hypot(event.clientX - state.sx, event.clientY - state.sy);
      if (!state.mouse && !state.fromHandle && !state.active) {
        if (dist > 8) {
          state.moved = true;
          if (state.timer) {
            clearTimeout(state.timer);
            state.timer = null;
          }
        }
        return;
      }
      if (!state.active && dist > 6) {
        state.active = true;
        setDragPlayer(state.playerId);
        openMoveMenu(null);
      }
      if (!state.active) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      state.moved = true;
      setDragPos({ x: event.clientX, y: event.clientY });
      setDropSpot(dropSpotAt(event.clientX, event.clientY, state.playerId));
      if (event.clientY < 56) {
        window.scrollBy(0, -14);
      } else if (event.clientY > window.innerHeight - 56) {
        window.scrollBy(0, 14);
      }
    };
    const onUp = (event: PointerEvent) => {
      const state = cardDrag.current;
      if (!state) {
        return;
      }
      cardDrag.current = null;
      if (state.timer) {
        clearTimeout(state.timer);
      }
      setPressHold(null);
      if (state.active && (state.moved || !state.fromHandle)) {
        const spot = dropSpotAt(event.clientX, event.clientY, state.playerId);
        if (spot) {
          const current = draftRef.current;
          const targetGroupId = spot.groupId || null;
          if (targetGroupId && !canMovePlayerToGroup(current, state.playerId, targetGroupId)) {
            const dragged = current.players.find((item) => item.id === state.playerId);
            const targetGroup = current.groups.find((item) => item.id === targetGroupId);
            if (dragged && targetGroup) {
              const reason =
                targetGroup.genderCategory === 'men'
                  ? copy.groupGenderDisallowedMen
                  : copy.groupGenderDisallowedWomen;
              const msg = copy.groupGenderDropRejected
                .replace('{name}', dragged.name)
                .replace('{group}', groupDisplayName(targetGroup, copy))
                .replace('{reason}', reason);
              setDropRejectedHint(msg);
              onToast(msg);
            }
          } else {
            setDropRejectedHint(null);
            onChange(movePlayerInDraft(current, state.playerId, targetGroupId, spot.index));
            setNewOnes((list) => list.filter((id) => id !== state.playerId));
          }
        }
        setDragPlayer(null);
        setDropSpot(null);
        return;
      }
      if (!state.moved) {
        pendingTap.current = state.playerId;
      }
      setDragPlayer(null);
      setDropSpot(null);
    };
    const onClick = () => {
      const id = pendingTap.current;
      if (!id) {
        return;
      }
      pendingTap.current = null;
      openMoveMenu(moveFor === id ? null : id);
    };
    const onCancel = () => {
      pendingTap.current = null;
      if (cardDrag.current?.timer) {
        clearTimeout(cardDrag.current.timer);
      }
      setPressHold(null);
      cardDrag.current = null;
      setDragPlayer(null);
      setDropSpot(null);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('click', onClick);
    };
    // Pointer listeners stay mounted for the board lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange, groups.length]);

  const draggedName = draft.players.find((player) => player.id === dragPlayer)?.name ?? '';

  return (
    <div data-player-board="1" tabIndex={-1} style={{ position: 'relative', outline: 'none' }}>
      <div className="pp-inline" style={{ marginBottom: 12 }}>
        <input
          style={{ flex: 1 }}
          value={name}
          disabled={maxReached}
          placeholder={copy.playerName}
          aria-label={copy.playerName}
          data-player-name-input="1"
          aria-invalid={nameInputInvalid === true ? true : undefined}
          className={nameInputInvalid === true ? 'pp-input is-invalid' : 'pp-input'}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submitPlayer();
            }
          }}
        />
        <button type="button" className="pp-btn" disabled={maxReached} onClick={submitPlayer}>
          {copy.addPlayer}
        </button>
      </div>
      {groups.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10, marginBottom: 16 }}>
          {groups.map((group) => {
            const members = draft.players.filter((player) => player.groupId === group.id);
            const maxCount = Math.max(0, ...groups.map((item) => draft.players.filter((player) => player.groupId === item.id).length));
            const sparse = maxCount - members.length >= 2;
            const over = dropSpot?.groupId === group.id && dragPlayer !== null;
            const rejectedOver = over && dragPlayer !== null && !canMovePlayerToGroup(draft, dragPlayer, group.id);
            const genderCheck = validateGroupGenderMembers(
              group.genderCategory,
              group.genderCategory === 'mixed' ? draftGroupMembersWithGender(draft, group.id) : members,
              fixedTeams,
            );
            const mixedPairing = group.genderCategory === 'mixed' ? draftFixedPairing(draft, group.id) : null;
            const mixedTeamNumbers = new Map<string, number>();
            mixedPairing?.pairs.forEach((pair, index) => pair.forEach((player) => mixedTeamNumbers.set(player.id, index + 1)));
            const teamNumberOf = (playerId: string, pos: number): number | null =>
              mixedPairing
                ? mixedTeamNumbers.get(playerId) ?? null
                : pos + 1 < members.length || pos % 2 === 1
                  ? Math.floor(pos / 2) + 1
                  : null;
            const sectionClass = rejectedOver
              ? 'pp-group-section is-rejected'
              : over
                ? 'pp-group-section is-over'
                : 'pp-group-section';
            return (
              <div
                key={group.id}
                className={sectionClass}
                data-group-drop={group.id}
                data-drop-rejected={rejectedOver ? '1' : undefined}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8, minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 900, fontSize: 14, color: '#FF9B1A', minWidth: 0, maxWidth: '100%', flex: '1 1 0%' }}>
                    {sparse ? <span title={copy.groupSmaller} style={{ width: 8, height: 8, borderRadius: 999, background: '#F78812', flexShrink: 0 }} /> : null}
                    <GroupBadge copy={copy} name={group.name} color={groupColorOf(groups, group.id)} genderCategory={group.genderCategory} />
                  </span>
                  <span style={{ background: '#F78812', color: '#051338', fontWeight: 900, fontSize: 12, padding: '2px 9px', borderRadius: 999, flexShrink: 0 }}>
                    {members.length} {members.length === 1 ? copy.playerWord : copy.playersWord}
                  </span>
                </div>
                {members.length === 0 ? (
                  <div style={{ position: 'relative', border: '1.5px dashed rgba(201, 216, 245, 0.45)', borderRadius: 10, padding: '12px 8px', textAlign: 'center', fontSize: 12, color: '#C9D8F5' }}>
                    {copy.dropHere}
                  </div>
                ) : (
                  <div className="pp-group-grid">
                    {members.map((player, pos) => {
                      const isNew = newOnes.includes(player.id);
                      const others = members.filter((item) => item.id !== dragPlayer);
                      const spotHere = dropSpot !== null && dragPlayer !== null && dropSpot.groupId === group.id && !rejectedOver;
                      const lineBefore = spotHere && dropSpot.index < others.length && others[dropSpot.index]?.id === player.id;
                      const lineAfter = Boolean(spotHere && player.id !== dragPlayer && dropSpot && dropSpot.index === others.length && others[others.length - 1]?.id === player.id);
                      return (
                        <div key={player.id} data-card-player={player.id} style={{ position: 'relative', minWidth: 0, gridColumn: moveFor === player.id ? '1 / -1' : undefined }}>
                          {lineBefore ? <span data-insert-line="before" style={{ position: 'absolute', left: 0, right: 0, top: -5, height: 4, borderRadius: 2, background: '#FF9B1A' }} /> : null}
                          {lineAfter && !lineBefore ? <span data-insert-line="after" style={{ position: 'absolute', left: 0, right: 0, bottom: -5, height: 4, borderRadius: 2, background: '#FF9B1A' }} /> : null}
                          <div
                            data-player-card={player.id}
                            className={[
                              'pp-grouped-card',
                              isNew ? 'is-new' : '',
                              moveFor === player.id ? 'is-open' : '',
                              dragPlayer === player.id ? 'is-dragging' : '',
                              pressHold === player.id ? 'is-hold' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            tabIndex={0}
                            aria-label={player.name}
                            onPointerDown={(event) => beginCardPointer(event, player.id, false)}
                            onKeyDown={(event) => onCardKeyDown(event, player.id, true)}
                          >
                            <span
                              className="pp-grip"
                              data-drag-handle="1"
                              aria-label={player.name + copy.movePlayer}
                              title={copy.dragHint}
                              onPointerDown={(event) => {
                                event.stopPropagation();
                                beginCardPointer(event, player.id, true);
                              }}
                            >
                              <svg width="18" height="24" viewBox="0 0 24 24" aria-hidden="true">
                                <circle cx="12" cy="6" r="1.8" fill="currentColor" />
                                <circle cx="12" cy="12" r="1.8" fill="currentColor" />
                                <circle cx="12" cy="18" r="1.8" fill="currentColor" />
                              </svg>
                            </span>
                            <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, padding: '4px 6px 4px 9px' }}>
                              <span style={{ color: '#FFD08A', fontWeight: 900, fontSize: 12 }}>{pos + 1}.</span>
                              <span className="pp-ellipsis">{player.name}</span>
                              {isFixedTeamDraft(draft) ? (
                                <span
                                  data-team-badge={mixedPairing ? mixedTeamNumbers.get(player.id) ?? 0 : Math.floor(pos / 2) + 1}
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 900,
                                    padding: '1px 5px',
                                    borderRadius: 999,
                                    flexShrink: 0,
                                    background: teamNumberOf(player.id, pos) !== null ? 'rgba(216, 240, 40, 0.16)' : 'rgba(247, 136, 18, 0.2)',
                                    color: teamNumberOf(player.id, pos) !== null ? '#D8F028' : '#FF9B1A',
                                  }}
                                >
                                  {teamNumberOf(player.id, pos) !== null ? 'T' + teamNumberOf(player.id, pos) : '–'}
                                </span>
                              ) : null}
                              {isNew ? (
                                <span style={{ background: '#38BDF8', color: '#051338', fontSize: 9, fontWeight: 900, padding: '1px 5px', borderRadius: 999 }}>{copy.newBadge}</span>
                              ) : null}
                            </span>
                            {showGenderToggle ? (
                              <span
                                className="pp-gender-toggle"
                                data-gender-toggle={player.id}
                                onClick={(event) => event.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  className={player.gender === 'male' ? 'pp-gender-btn is-male' : 'pp-gender-btn'}
                                  data-player-gender-m={player.id}
                                  aria-pressed={player.gender === 'male'}
                                  aria-label={`${player.name}: ${copy.playerGenderMale}`}
                                  title={copy.playerGenderMale}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    onChange(setPlayerGender(draft, player.id, player.gender === 'male' ? undefined : 'male'));
                                  }}
                                >
                                  {copy.playerGenderMaleShort}
                                </button>
                                <button
                                  type="button"
                                  className={player.gender === 'female' ? 'pp-gender-btn is-female' : 'pp-gender-btn'}
                                  data-player-gender-f={player.id}
                                  aria-pressed={player.gender === 'female'}
                                  aria-label={`${player.name}: ${copy.playerGenderFemale}`}
                                  title={copy.playerGenderFemale}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    onChange(setPlayerGender(draft, player.id, player.gender === 'female' ? undefined : 'female'));
                                  }}
                                >
                                  {copy.playerGenderFemaleShort}
                                </button>
                              </span>
                            ) : null}
                            <button
                              type="button"
                              data-remove-player="1"
                              aria-label={player.name}
                              onClick={() => onChange(removePlayerFromDraft(draft, player.id))}
                              style={{ width: 36, minHeight: 36, marginRight: 4, borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: 'none', color: '#C9D8F5', cursor: 'pointer' }}
                            >
                              ×
                            </button>
                          </div>
                          {moveFor === player.id ? (
                            <div className="pp-move-menu" data-move-menu="1" role="group" aria-label={copy.playerGroupsTitle.replace('{name}', player.name)}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                <div style={{ fontSize: 15, fontWeight: 900, color: '#D8F028' }}>
                                  {copy.playerGroupsTitle.replace('{name}', player.name)}
                                </div>
                                <button type="button" data-move-menu-close="1" onClick={() => openMoveMenu(null)} aria-label={copy.close} style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.08)', border: 'none', color: '#fff' }}>
                                  ×
                                </button>
                              </div>
                              {members.length >= 2 ? (
                                <div style={{ marginBottom: 10 }}>
                                  <div className="pp-hint" style={{ marginBottom: 6 }}>
                                    {copy.positionInGroup} ({pos + 1}/{members.length})
                                  </div>
                                  <div className="pp-inline">
                                    <button type="button" className="pp-pill" disabled={pos <= 0} onClick={() => onChange(reorderPlayer(draft, player.id, -1))}>
                                      {copy.moveUp}
                                    </button>
                                    <button type="button" className="pp-pill" disabled={pos >= members.length - 1} onClick={() => onChange(reorderPlayer(draft, player.id, 1))}>
                                      {copy.moveDown}
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                              <div className="pp-hint" style={{ marginBottom: 6 }}>
                                {copy.playerGroupsHint}
                              </div>
                              <div style={{ display: 'grid', gap: 7 }}>
                                {groups.map((target) => {
                                  const count = draft.players.filter((item) => item.groupId === target.id).length;
                                  const selected = (groupSelection ?? personGroupIds(draft, player.id)).includes(target.id);
                                  const targetCat = sanitizeGroupGenderCategory(target.genderCategory);
                                  const disallowed = !isPersonAllowedInGroup(draft.players, player.id, targetCat);
                                  const disabled = disallowed && !selected;
                                  const reason =
                                    targetCat === 'men'
                                      ? copy.groupGenderDisallowedMen
                                      : targetCat === 'women'
                                        ? copy.groupGenderDisallowedWomen
                                        : '';
                                  return (
                                    <button
                                      key={target.id}
                                      type="button"
                                      disabled={disabled}
                                      data-move-target={target.id}
                                      data-group-selected={selected ? '1' : '0'}
                                      data-group-disallowed={disallowed ? '1' : undefined}
                                      className="pp-pill"
                                      role="checkbox"
                                      aria-checked={selected}
                                      aria-disabled={disabled || undefined}
                                      title={disallowed && reason ? `${groupDisplayName(target, copy)} (${reason})` : groupDisplayName(target, copy)}
                                      style={{
                                        width: '100%',
                                        minHeight: 46,
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 8,
                                        display: 'flex',
                                        opacity: disabled ? 0.5 : 1,
                                        cursor: disabled ? 'not-allowed' : 'pointer',
                                        background: selected ? 'rgba(216, 240, 40, 0.16)' : '#0A1F56',
                                        border: selected ? '2px solid #D8F028' : '1.5px solid rgba(247, 136, 18, 0.6)',
                                      }}
                                      onClick={() => {
                                        if (disabled) return;
                                        toggleGroupSelection(target.id);
                                      }}
                                    >
                                      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        <GroupColorDot color={groupColorOf(groups, target.id)} />
                                        {groupDisplayName(target, copy)} · {count} {count === 1 ? copy.playerWord : copy.playersWord}
                                        {disallowed && reason ? (
                                          <span style={{ marginLeft: 6, fontSize: 11, color: '#FDA4AF' }}>({reason})</span>
                                        ) : null}
                                      </span>
                                      {selected ? (
                                        <span data-group-check="1" aria-hidden="true" style={{ color: '#D8F028', fontSize: 16, fontWeight: 900, flexShrink: 0 }}>
                                          ✓
                                        </span>
                                      ) : null}
                                    </button>
                                  );
                                })}
                              </div>
                              {(groupSelection ?? personGroupIds(draft, player.id)).length > 1 ? (
                                <div className="pp-hint" data-multi-group-rest-hint="1" style={{ marginTop: 8 }}>
                                  {copy.multiGroupRestHint}
                                </div>
                              ) : null}
                              {groupHint ? (
                                <div className="pp-alert" data-group-selection-hint={groupHint} role="alert" style={{ marginTop: 8 }}>
                                  {groupHint === 'none'
                                    ? copy.playerGroupsNeedOne
                                    : groupHint === 'gender_mismatch'
                                      ? copy.groupGenderWrongHint.replace('{count}', '1')
                                      : copy.maxReachedHint}
                                </div>
                              ) : null}
                              <div className="pp-group-dialog-actions" data-group-dialog-actions="1">
                                <button type="button" className="pp-btn" data-move-menu-apply="1" onClick={() => applyGroupSelection(player.id)}>
                                  {copy.apply}
                                </button>
                                <button type="button" className="pp-pill" data-move-menu-cancel="1" onClick={() => openMoveMenu(null)}>
                                  {copy.cancel}
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
                {genderCheck.category !== 'all' && members.length > 0 ? (
                  <div data-group-gender-hints={group.id}>
                    {genderCheck.wrongGenderCount > 0 ? (
                      <div className="pp-group-gender-hint is-error" data-group-gender-wrong={group.id} role="alert">
                        {copy.groupGenderWrongHint.replace('{count}', String(genderCheck.wrongGenderCount))}
                      </div>
                    ) : null}
                    {genderCheck.missingGenderCount > 0 ? (
                      <div className="pp-group-gender-hint" data-group-gender-missing={group.id}>
                        {copy.groupGenderMissingHint.replace('{count}', String(genderCheck.missingGenderCount))}
                      </div>
                    ) : null}
                    {genderCheck.category === 'mixed' && genderCheck.blockReason === 'mixed_fixed_teams' ? (
                      <div className="pp-group-gender-hint is-error" data-group-gender-mixed-fixed={group.id} role="alert">
                        {fixedTeams && mixedPairing && mixedPairing.unpaired.length > 0
                          ? copy.teamPairMixedUnpairedHint.replace('{names}', () => mixedPairing.unpaired.map((player) => player.name).join(', '))
                          : copy.groupGenderMixedFixedTeamsHint}
                      </div>
                    ) : null}
                    {genderCheck.category === 'mixed' && genderCheck.blockReason === 'mixed_min' ? (
                      <div className="pp-group-gender-hint is-error" data-group-gender-mixed-min={group.id} role="alert">
                        {copy.groupGenderMixedMinHint
                          .replace('{men}', String(genderCheck.menCount))
                          .replace('{women}', String(genderCheck.womenCount))}
                      </div>
                    ) : null}
                    {genderCheck.category === 'mixed' && genderCheck.unevenMixed && !genderCheck.impossiblePairing ? (
                      <div className="pp-group-gender-hint" data-group-gender-mixed-uneven={group.id}>
                        {copy.groupGenderMixedUnevenHint
                          .replace('{men}', String(genderCheck.menCount))
                          .replace('{women}', String(genderCheck.womenCount))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {draft.players.some((player) => !groups.some((group) => group.id === player.groupId)) ? (
            <div className="pp-group-section" data-unassigned-players="1">
              <div style={{ fontWeight: 900, fontSize: 14, color: '#FF9B1A', marginBottom: 8 }}>
                {copy.groupGenderUnassignedTitle}
              </div>
              <div className="pp-group-gender-hint is-error" role="status" data-unassigned-players-hint="1">
                {copy.groupGenderUnassignedHint}
              </div>
              {draft.players
                .filter((player) => !groups.some((group) => group.id === player.groupId))
                .map((player) => {
                  const gender = genderOfPerson(draft.players, player.id);
                  return (
                    <div
                      key={player.id}
                      data-unassigned-player={player.id}
                      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 }}
                    >
                      <strong style={{ flex: '1 1 120px', overflowWrap: 'anywhere' }}>{player.name}</strong>
                      <select
                        aria-label={copy.playerGenderLabel + ': ' + player.name}
                        data-unassigned-gender={player.id}
                        value={gender ?? ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          const next = setPlayerGender(draft, player.id, value === 'male' || value === 'female' ? value : undefined);
                          onChange(assignDefaultGroups(next));
                        }}
                        style={{ minHeight: 40 }}
                      >
                        <option value="">{copy.playerGenderUnset}</option>
                        <option value="male">{copy.playerGenderMale}</option>
                        <option value="female">{copy.playerGenderFemale}</option>
                      </select>
                      <select
                        aria-label={player.name + copy.movePlayer}
                        data-unassigned-move={player.id}
                        value=""
                        onChange={(event) => {
                          if (event.target.value) onChange(movePlayerInDraft(draft, player.id, event.target.value));
                        }}
                        style={{ minHeight: 40, maxWidth: '100%' }}
                      >
                        <option value="">{copy.groupGenderUnassignedTitle}</option>
                        {groups.map((group) => (
                          <option
                            key={group.id}
                            value={group.id}
                            disabled={!isPersonAllowedInGroup(draft.players, player.id, group.genderCategory)}
                          >
                            {groupDisplayName(group, copy)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label={player.name}
                        data-remove-player="1"
                        onClick={() => onChange(removePlayerFromDraft(draft, player.id))}
                        style={{ width: 40, minHeight: 40, borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: 'none', color: '#C9D8F5', cursor: 'pointer' }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
            </div>
          ) : null}
          {dropRejectedHint ? (
            <div className="pp-alert" data-drop-rejected-hint="1" role="alert">
              {dropRejectedHint}
            </div>
          ) : null}
          {newOnes.some((id) => draft.players.some((player) => player.id === id)) ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: '#38BDF8', fontWeight: 700 }}>
              <span>{'● ' + copy.newLegend}</span>
              <button type="button" className="pp-pill" onClick={() => setNewOnes([])}>
                {copy.ok}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="pp-player-grid" data-group-drop="">
          {draft.players.map((player, index) => (
            <div
              key={player.id}
              className="pp-ungrouped-card"
              data-player-card={player.id}
              data-card-player={player.id}
              tabIndex={0}
              aria-label={player.name}
              onKeyDown={(event) => onCardKeyDown(event, player.id, false)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span className="pp-ellipsis" style={{ flex: 1 }}>
                  <span style={{ color: '#FF9B1A', marginRight: 5 }}>{index + 1}.</span>
                  {player.name}
                </span>
                {isFixedTeamDraft(draft) ? (
                  <span
                    data-team-badge={Math.floor(index / 2) + 1}
                    style={{
                      fontSize: 10.5,
                      fontWeight: 900,
                      padding: '1px 5px',
                      borderRadius: 999,
                      background: index + 1 < draft.players.length || index % 2 === 1 ? 'rgba(216, 240, 40, 0.16)' : 'rgba(247, 136, 18, 0.2)',
                      color: index + 1 < draft.players.length || index % 2 === 1 ? '#D8F028' : '#FF9B1A',
                    }}
                  >
                    {index + 1 < draft.players.length || index % 2 === 1 ? `T${Math.floor(index / 2) + 1}` : '–'}
                  </span>
                ) : null}
                {draft.format === 'americano' && draft.americanoVariant === 'mixed' ? (
                  <button
                    type="button"
                    className="pp-pill"
                    data-pool-toggle={player.id}
                    onClick={() =>
                      onChange({
                        ...draft,
                        players: draft.players.map((item) =>
                          item.id === player.id ? { ...item, mixedPool: item.mixedPool === 'A' ? 'B' : 'A' } : item,
                        ),
                      })
                    }
                  >
                    {player.mixedPool}
                  </button>
                ) : null}
                <button
                  type="button"
                  data-remove-player="1"
                  aria-label={player.name}
                  onClick={() => onChange(removePlayerFromDraft(draft, player.id))}
                  style={{ width: 26, height: 26, borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: 'none', color: '#C9D8F5' }}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {dragPlayer ? (
        <div className="pp-drag-ghost" data-drag-ghost="1" style={{ position: 'fixed', left: dragPos.x + 12, top: dragPos.y + 12 }}>
          {draggedName}
        </div>
      ) : null}
    </div>
  );
}
