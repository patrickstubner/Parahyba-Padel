import { useEffect, useRef, useState } from 'react';
import type { CopyBundle } from '../i18n.ts';

export interface ScorePickerState {
  matchId: string;
  team: 'A' | 'B';
  value: number;
  left: number;
  top: number;
  cols: number;
  cell: number;
  vertical: boolean;
  /** True when a touch hold opened the picker while the finger was still down. */
  openedByTouchHold?: boolean;
}

/** Delay after the opening finger lifts before the picker accepts input again. */
export const PICKER_ARM_DELAY_MS = 120;

export function pickLayout(target: number): { vertical: boolean; cols: number; cell: number } {
  if (target <= 10) {
    return { vertical: true, cols: 1, cell: 42 };
  }
  return { vertical: false, cols: target <= 24 ? 5 : 6, cell: 44 };
}

export function placePicker(cx: number, cy: number, target: number): Omit<ScorePickerState, 'matchId' | 'team' | 'value'> {
  const layout = pickLayout(target);
  const mid = Math.round(target / 2);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const pad = 8;
  const rows = layout.vertical ? target + 1 : Math.ceil((target + 1) / layout.cols);
  const width = layout.cols * layout.cell + pad * 2;
  const height = rows * layout.cell + pad * 2 + (layout.vertical ? 0 : 26);
  const midCol = layout.vertical ? 0 : mid % layout.cols;
  const midRow = layout.vertical ? mid : Math.floor(mid / layout.cols);
  let left = cx - (pad + midCol * layout.cell + layout.cell / 2);
  let top = cy - (pad + (layout.vertical ? 0 : 26) + midRow * layout.cell + layout.cell / 2);
  left = Math.max(6, Math.min(left, vw - width - 6));
  top = Math.max(6, Math.min(top, vh - height - 6));
  return { left, top, cols: layout.cols, cell: layout.cell, vertical: layout.vertical };
}

interface ScorePickerProps {
  copy: CopyBundle;
  picker: ScorePickerState;
  targetValue: number;
  onCommit: (value: number) => void;
  onClose: () => void;
}

export function ScorePicker({ copy, picker, targetValue, onCommit, onClose }: ScorePickerProps) {
  const [hover, setHover] = useState<number | null>(null);
  const drag = useRef({ active: false, moved: false, sx: 0, sy: 0 });
  // Touch-hold opening: stay disarmed until the opening finger lifts and a short
  // delay has passed, so the lift (and its trailing synthetic click) never picks a value.
  const disarmedRef = useRef(picker.openedByTouchHold === true);
  const [disarmed, setDisarmed] = useState(picker.openedByTouchHold === true);

  useEffect(() => {
    if (!disarmedRef.current) {
      return;
    }
    let armTimer: ReturnType<typeof setTimeout> | null = null;
    const swallow = (event: Event) => {
      if (!disarmedRef.current) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    const onRelease = () => {
      if (armTimer !== null) {
        return;
      }
      armTimer = setTimeout(() => {
        armTimer = null;
        disarmedRef.current = false;
        setDisarmed(false);
      }, PICKER_ARM_DELAY_MS);
    };
    window.addEventListener('pointerup', onRelease, true);
    window.addEventListener('touchend', onRelease, true);
    window.addEventListener('pointercancel', onRelease, true);
    window.addEventListener('touchcancel', onRelease, true);
    window.addEventListener('click', swallow, true);
    return () => {
      window.removeEventListener('pointerup', onRelease, true);
      window.removeEventListener('touchend', onRelease, true);
      window.removeEventListener('pointercancel', onRelease, true);
      window.removeEventListener('touchcancel', onRelease, true);
      window.removeEventListener('click', swallow, true);
      if (armTimer !== null) {
        clearTimeout(armTimer);
      }
    };
  }, []);

  useEffect(() => {
    const hoverFromPoint = (x: number, y: number): number | null => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null;
      const item = el?.closest?.('[data-pick-val]') as HTMLElement | null;
      if (!item) {
        return null;
      }
      const value = Number.parseInt(item.getAttribute('data-pick-val') || '', 10);
      return Number.isFinite(value) ? value : null;
    };
    const onMove = (event: PointerEvent) => {
      if (!drag.current.active || disarmedRef.current) {
        return;
      }
      if (Math.hypot(event.clientX - drag.current.sx, event.clientY - drag.current.sy) >= 6) {
        drag.current.moved = true;
      }
      if (!drag.current.moved) {
        return;
      }
      setHover(hoverFromPoint(event.clientX, event.clientY));
    };
    const onUp = (event: PointerEvent) => {
      if (!drag.current.active || disarmedRef.current) {
        drag.current.active = false;
        return;
      }
      drag.current.active = false;
      const value = drag.current.moved ? hoverFromPoint(event.clientX, event.clientY) : null;
      if (drag.current.moved && value !== null) {
        onCommit(value);
      } else {
        setHover(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (drag.current.active) {
        return;
      }
      if (disarmedRef.current) {
        return;
      }
      if (target?.closest?.('[data-pick-overlay]') || target?.closest?.('[data-pick-trigger]')) {
        return;
      }
      onClose();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose, onCommit]);

  const values = Array.from({ length: targetValue + 1 }, (_, index) => index);

  return (
    <div
      className="pp-picker"
      data-pick-overlay="1"
      role="listbox"
      aria-label={copy.pickScore}
      data-pick-disarmed={disarmed ? '1' : undefined}
      style={{ left: picker.left, top: picker.top, pointerEvents: disarmed ? 'none' : undefined }}
      onPointerDown={(event) => {
        if (disarmedRef.current) {
          return;
        }
        drag.current = { active: true, moved: false, sx: event.clientX, sy: event.clientY };
      }}
    >
      {!picker.vertical ? (
        <div style={{ height: 26, fontSize: 11, fontWeight: 800, color: '#C9D8F5', textAlign: 'center' }}>
          {copy.team} {picker.team}
        </div>
      ) : null}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${picker.cols}, ${picker.cell}px)`, gridAutoRows: `${picker.cell}px` }}>
        {values.map((value) => {
          const hovered = hover === value;
          const current = picker.value === value;
          return (
            <button
              key={value}
              type="button"
              data-pick-val={value}
              role="option"
              aria-selected={current}
              className={hovered ? 'pp-pick-val is-hover' : current ? 'pp-pick-val is-current' : 'pp-pick-val'}
              onClick={() => {
                if (!disarmedRef.current) {
                  onCommit(value);
                }
              }}
            >
              {value}
            </button>
          );
        })}
      </div>
    </div>
  );
}
