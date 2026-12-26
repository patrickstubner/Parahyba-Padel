interface RevealOptions {
  /** Move keyboard focus to the element after scrolling (without jumping the scroll position). */
  focus?: boolean;
}

/**
 * Smoothly scrolls a setup field or notice into the center of the viewport so it is
 * visible on small phone screens, and optionally focuses it.
 */
export function revealSetupElement(element: HTMLElement | null | undefined, options: RevealOptions = {}): void {
  if (!element) {
    return;
  }
  if (typeof element.scrollIntoView === 'function') {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (options.focus && typeof element.focus === 'function') {
    element.focus({ preventScroll: true });
  }
}
