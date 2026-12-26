import { useEffect, useRef } from 'react';
import type { CopyBundle } from '../i18n.ts';

interface LateScoreConfirmDialogProps {
  copy: CopyBundle;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Accessible confirmation shown before changing a score after the tournament day. */
export function LateScoreConfirmDialog({ copy, onConfirm, onCancel }: LateScoreConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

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
      // Keep keyboard focus inside the modal dialog: cycle between the two buttons.
      const focusable = [cancelRef.current, confirmRef.current].filter(
        (button): button is HTMLButtonElement => button !== null && !button.disabled,
      );
      if (focusable.length === 0) return;
      event.preventDefault();
      const current = focusable.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.shiftKey ? -1 : 1;
      const next = current === -1 ? (event.shiftKey ? focusable.length - 1 : 0) : (current + step + focusable.length) % focusable.length;
      focusable[next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onCancel]);

  return (
    <div className="pp-late-score-backdrop" data-late-score-backdrop="1">
      <div
        className="pp-late-score-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pp-late-score-title"
        aria-describedby="pp-late-score-body"
        data-late-score-confirm="1"
      >
        <h2 id="pp-late-score-title">{copy.lateScoreTitle}</h2>
        <p id="pp-late-score-body">{copy.lateScoreBody}</p>
        <div className="pp-late-score-actions">
          <button ref={cancelRef} type="button" className="pp-pill" data-late-score-cancel="1" onClick={onCancel}>
            {copy.lateScoreCancel}
          </button>
          <button ref={confirmRef} type="button" className="pp-btn" data-late-score-yes="1" onClick={onConfirm}>
            {copy.lateScoreConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}
