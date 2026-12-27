import { useEffect, useId, useRef, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';

export interface DeactivateDialogGroup {
  id: string;
  name: string;
}

export interface DeactivateDialogPlayer {
  id: string;
  name: string;
}

interface GroupDeactivateDialogProps {
  copy: CopyBundle;
  groupName: string;
  players: DeactivateDialogPlayer[];
  /** Other groups that are currently active, in setup order. */
  targets: DeactivateDialogGroup[];
  onConfirm: (assignments: Record<string, string | null>) => void;
  onCancel: () => void;
}

const NO_GROUP = '';

/**
 * Asks where the players of a group should go before that group is deactivated.
 * Every player defaults to "No group". Cancel, the close button, the backdrop and Escape abort.
 */
export function GroupDeactivateDialog({ copy, groupName, players, targets, onConfirm, onCancel }: GroupDeactivateDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState<string>(NO_GROUP);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusable = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), input:not([disabled])')];
      if (focusable.length === 0) return;
      const current = focusable.indexOf(document.activeElement as HTMLElement);
      if (current === -1) {
        event.preventDefault();
        focusable[0]?.focus();
        return;
      }
      if (event.shiftKey && current === 0) {
        event.preventDefault();
        focusable[focusable.length - 1]?.focus();
      } else if (!event.shiftKey && current === focusable.length - 1) {
        event.preventDefault();
        focusable[0]?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onCancel]);

  const targetIds = new Set(targets.map((target) => target.id));
  function choiceOf(playerId: string): string {
    const value = choices[playerId] ?? NO_GROUP;
    return value === NO_GROUP || targetIds.has(value) ? value : NO_GROUP;
  }

  function applyBulk(value: string) {
    const next = value === NO_GROUP || targetIds.has(value) ? value : NO_GROUP;
    setBulk(next);
    setChoices(Object.fromEntries(players.map((player) => [player.id, next])));
  }

  function confirm() {
    const assignments: Record<string, string | null> = {};
    for (const player of players) {
      const value = choiceOf(player.id);
      assignments[player.id] = value === NO_GROUP ? null : value;
    }
    onConfirm(assignments);
  }

  const body = (players.length === 1 ? copy.groupDeactivateBodyOne : copy.groupDeactivateBodyMany)
    .replace('{count}', String(players.length))
    .replace('{name}', groupName);

  const options = (
    <>
      <option value={NO_GROUP}>{copy.groupDeactivateNoGroup}</option>
      {targets.map((target) => (
        <option key={target.id} value={target.id}>
          {target.name}
        </option>
      ))}
    </>
  );

  return (
    <div
      className="pp-group-deactivate-backdrop"
      data-group-deactivate-backdrop="1"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="pp-group-deactivate-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        data-group-deactivate-dialog="1"
      >
        <div className="pp-group-deactivate-head">
          <h2 id={titleId}>{copy.groupDeactivateTitle.replace('{name}', groupName)}</h2>
          <button
            type="button"
            className="pp-icon-btn pp-group-deactivate-close"
            data-group-deactivate-close="1"
            aria-label={copy.close}
            onClick={onCancel}
          >
            ×
          </button>
        </div>
        <p id={bodyId}>{body}</p>
        {targets.length > 0 ? (
          <label className="pp-group-deactivate-bulk">
            <span>{copy.groupDeactivateMoveAll}</span>
            <select
              className="pp-select"
              data-group-reassign-all="1"
              value={bulk}
              onChange={(event) => applyBulk(event.target.value)}
            >
              {options}
            </select>
          </label>
        ) : null}
        <ul className="pp-group-deactivate-list">
          {players.map((player) => (
            <li key={player.id} className="pp-group-deactivate-player" data-group-reassign-row={player.id}>
              <span className="pp-group-deactivate-name">{player.name}</span>
              <select
                className="pp-select"
                data-group-reassign-player={player.id}
                aria-label={copy.groupDeactivatePlayerTarget.replace('{name}', player.name)}
                value={choiceOf(player.id)}
                onChange={(event) => {
                  const value = event.target.value;
                  setChoices((current) => ({ ...current, [player.id]: value === NO_GROUP || targetIds.has(value) ? value : NO_GROUP }));
                }}
              >
                {options}
              </select>
            </li>
          ))}
        </ul>
        <div className="pp-group-deactivate-actions">
          <button ref={cancelRef} type="button" className="pp-pill" data-group-deactivate-cancel="1" onClick={onCancel}>
            {copy.cancel}
          </button>
          <button type="button" className="pp-btn" data-group-deactivate-confirm="1" onClick={confirm}>
            {copy.groupDeactivateConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}
