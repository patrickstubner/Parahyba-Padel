import { useState, type DragEvent, type KeyboardEvent } from 'react';
import type { CopyBundle } from '../i18n.ts';
import {
  addPlayerToDraft,
  movePlayerInDraft,
  removePlayerFromDraft,
  reorderPlayer,
} from '../state/draftOps.ts';
import type { SetupDraft } from '../state/templates.ts';

interface PlayerBoardProps {
  copy: CopyBundle;
  draft: SetupDraft;
  onChange: (draft: SetupDraft) => void;
}

export function PlayerBoard({ copy, draft, onChange }: PlayerBoardProps) {
  const [name, setName] = useState('');
  const [moveFor, setMoveFor] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const groups = draft.grouped && draft.groups.length > 0 ? draft.groups : [{ id: '', name: copy.participants }];

  function submitPlayer() {
    onChange(addPlayerToDraft(draft, name));
    setName('');
  }

  function onDrop(groupId: string, event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const playerId = event.dataTransfer.getData('text/plain') || dragging;
    if (!playerId) {
      return;
    }
    onChange(movePlayerInDraft(draft, playerId, groupId || null));
    setDragging(null);
  }

  function onCardKey(playerId: string, event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      onChange(reorderPlayer(draft, playerId, -1));
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      onChange(reorderPlayer(draft, playerId, 1));
    }
  }

  return (
    <section className="pp-card" data-player-board="1">
      <div className="pp-section-head">
        <h2 className="pp-section-title">
          {copy.participants} · {draft.players.length}
        </h2>
      </div>
      <div className="pp-inline">
        <input
          className="pp-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submitPlayer();
            }
          }}
          placeholder={copy.playerName}
          aria-label={copy.playerName}
          maxLength={80}
        />
        <button type="button" className="pp-btn" onClick={submitPlayer}>
          {copy.addPlayer}
        </button>
      </div>
      <div className={draft.grouped ? 'pp-group-grid' : undefined}>
        {groups.map((group) => {
          const members = draft.players.filter((player) =>
            draft.grouped ? player.groupId === group.id : true,
          );
          return (
            <div
              key={group.id || 'open'}
              className="pp-dropzone"
              data-group-drop={group.id || 'open'}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDrop(group.id, event)}
            >
              {draft.grouped ? (
                <div className="pp-section-head">
                  <strong>{group.name}</strong>
                  <span className="pp-count">{members.length}</span>
                </div>
              ) : null}
              {members.map((player, index) => (
                <article
                  key={player.id}
                  className={dragging === player.id ? 'pp-player-card is-dragging' : 'pp-player-card'}
                  data-player-card={player.id}
                  draggable
                  tabIndex={0}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', player.id);
                    setDragging(player.id);
                  }}
                  onDragEnd={() => setDragging(null)}
                  onKeyDown={(event) => onCardKey(player.id, event)}
                >
                  <span className="pp-grip" aria-hidden="true" title={copy.dragHandle}>
                    ::
                  </span>
                  <span className="pp-player-index">{index + 1}.</span>
                  <span className="pp-ellipsis">{player.name}</span>
                  {draft.format === 'americano' && draft.americanoVariant === 'mixed' ? (
                    <button
                      type="button"
                      className="pp-chip"
                      onClick={() =>
                        onChange({
                          ...draft,
                          players: draft.players.map((item) =>
                            item.id === player.id
                              ? { ...item, mixedPool: item.mixedPool === 'A' ? 'B' : 'A' }
                              : item,
                          ),
                        })
                      }
                    >
                      {copy.mixedPool} {player.mixedPool}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="pp-icon-btn"
                    aria-label={`${copy.movePlayer}: ${player.name}`}
                    onClick={() => setMoveFor((current) => (current === player.id ? null : player.id))}
                  >
                    ↕
                  </button>
                  <button
                    type="button"
                    className="pp-icon-btn"
                    aria-label={`${copy.removePlayer}: ${player.name}`}
                    onClick={() => onChange(removePlayerFromDraft(draft, player.id))}
                  >
                    ×
                  </button>
                  {moveFor === player.id ? (
                    <div className="pp-move-menu" role="group" aria-label={`${copy.movePlayer}: ${player.name}`}>
                      <button type="button" className="pp-btn-ghost" onClick={() => onChange(reorderPlayer(draft, player.id, -1))}>
                        {copy.moveUp}
                      </button>
                      <button type="button" className="pp-btn-ghost" onClick={() => onChange(reorderPlayer(draft, player.id, 1))}>
                        {copy.moveDown}
                      </button>
                      {draft.grouped
                        ? draft.groups
                            .filter((item) => item.id !== player.groupId)
                            .map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className="pp-btn-ghost"
                                onClick={() => {
                                  onChange(movePlayerInDraft(draft, player.id, item.id));
                                  setMoveFor(null);
                                }}
                              >
                                {copy.moveToGroup}: {item.name}
                              </button>
                            ))
                        : null}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
