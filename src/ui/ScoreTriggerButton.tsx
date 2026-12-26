import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

/** How long a finger must rest on a score field before score editing opens. */
export const SCORE_HOLD_MS = 500;
/** Finger movement (in px on either axis) that turns a touch into a scroll and cancels the hold. */
export const SCORE_SCROLL_SLOP_PX = 8;
/** Window after the hold pointer is released in which a trailing synthetic click is swallowed. */
const TRAILING_CLICK_WINDOW_MS = 800;

interface HoldState {
  pointerId: number;
  startX: number;
  startY: number;
  timer: ReturnType<typeof setTimeout>;
  cleanup: () => void;
}

interface ScoreTriggerButtonProps {
  label: string;
  value: number;
  /** `touchHold` is true when a touch hold opened the picker while the finger is still on the screen. */
  onOpen: (rect: DOMRect, touchHold?: boolean) => void;
}

/**
 * Score field button that opens the score picker.
 *
 * Mouse, pen and keyboard activate immediately. Touch requires a still hold of
 * {@link SCORE_HOLD_MS}; any scroll movement, scroll event or pointer cancel
 * aborts the hold so scrolling the match list never opens the picker.
 */
export function ScoreTriggerButton({ label, value, onOpen }: ScoreTriggerButtonProps) {
  const [holding, setHolding] = useState(false);
  const holdRef = useRef<HoldState | null>(null);
  const suppressClickRef = useRef(false);
  const suppressCleanupRef = useRef<(() => void) | null>(null);
  const keyboardActivationRef = useRef(false);

  const cancelHold = () => {
    const hold = holdRef.current;
    if (!hold) {
      return;
    }
    clearTimeout(hold.timer);
    hold.cleanup();
    holdRef.current = null;
    setHolding(false);
  };

  const clearSuppression = () => {
    suppressClickRef.current = false;
    suppressCleanupRef.current?.();
    suppressCleanupRef.current = null;
  };

  /**
   * After a touch hold opens the picker, the finger lift is followed by a
   * synthetic click that may land on the picker (under the finger) and commit a
   * value. Swallow exactly that click; a new pointer press ends suppression.
   */
  const armClickSuppression = () => {
    clearSuppression();
    suppressClickRef.current = true;
    let released = false;
    let releaseTimer: ReturnType<typeof setTimeout> | null = null;
    const onClick = (event: MouseEvent) => {
      if (!suppressClickRef.current) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      clearSuppression();
    };
    const onPointerDown = () => {
      if (released) {
        clearSuppression();
      }
    };
    const onRelease = (event: PointerEvent) => {
      const hold = holdRef.current;
      if (hold && event.pointerId !== hold.pointerId) {
        return;
      }
      released = true;
      window.removeEventListener('pointerup', onRelease, true);
      window.removeEventListener('pointercancel', onRelease, true);
      releaseTimer = setTimeout(() => clearSuppression(), TRAILING_CLICK_WINDOW_MS);
    };
    window.addEventListener('click', onClick, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onRelease, true);
    window.addEventListener('pointercancel', onRelease, true);
    suppressCleanupRef.current = () => {
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onRelease, true);
      window.removeEventListener('pointercancel', onRelease, true);
      if (releaseTimer !== null) {
        clearTimeout(releaseTimer);
      }
    };
  };

  useEffect(
    () => () => {
      const hold = holdRef.current;
      if (hold) {
        clearTimeout(hold.timer);
        hold.cleanup();
        holdRef.current = null;
      }
      suppressCleanupRef.current?.();
    },
    [],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== 'touch') {
      // Mouse, pen and unknown pointer types keep the instant behaviour.
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      onOpen(event.currentTarget.getBoundingClientRect());
      return;
    }
    if (holdRef.current) {
      return;
    }
    const button = event.currentTarget;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;

    const onMove = (move: PointerEvent) => {
      const hold = holdRef.current;
      if (!hold || move.pointerId !== hold.pointerId) {
        return;
      }
      if (
        Math.abs(move.clientX - hold.startX) > SCORE_SCROLL_SLOP_PX ||
        Math.abs(move.clientY - hold.startY) > SCORE_SCROLL_SLOP_PX
      ) {
        cancelHold();
      }
    };
    const onEnd = (end: PointerEvent) => {
      const hold = holdRef.current;
      if (!hold || end.pointerId !== hold.pointerId) {
        return;
      }
      // Lifted before the hold completed (or the browser took over for scrolling).
      cancelHold();
    };
    const onScroll = () => cancelHold();
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      window.removeEventListener('scroll', onScroll, true);
    };
    const timer = setTimeout(() => {
      const hold = holdRef.current;
      if (!hold) {
        return;
      }
      // Stop tracking movement, but keep the hold record until release so the
      // suppression logic knows which pointer is still down.
      clearTimeout(hold.timer);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('scroll', onScroll, true);
      const finish = (end: PointerEvent) => {
        if (end.pointerId !== pointerId) {
          return;
        }
        window.removeEventListener('pointerup', finish, true);
        window.removeEventListener('pointercancel', finish, true);
        holdRef.current = null;
        setHolding(false);
      };
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      window.addEventListener('pointerup', finish, true);
      window.addEventListener('pointercancel', finish, true);
      hold.cleanup = () => {
        window.removeEventListener('pointerup', finish, true);
        window.removeEventListener('pointercancel', finish, true);
      };
      armClickSuppression();
      onOpen(button.getBoundingClientRect(), true);
    }, SCORE_HOLD_MS);

    holdRef.current = { pointerId, startX, startY, timer, cleanup };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
    window.addEventListener('scroll', onScroll, true);
    setHolding(true);
  };

  const handleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const fromKeyboard = keyboardActivationRef.current;
    keyboardActivationRef.current = false;
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // Only keyboard activation (Enter / Space) opens on click; pointer presses are
    // handled on pointerdown (mouse/pen) or after the touch hold.
    if (fromKeyboard) {
      onOpen(event.currentTarget.getBoundingClientRect());
    }
  };

  return (
    <button
      type="button"
      className={holding ? 'pp-si is-holding' : 'pp-si'}
      data-pick-trigger="1"
      aria-label={label}
      aria-haspopup="listbox"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          keyboardActivationRef.current = true;
        }
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {value}
    </button>
  );
}
