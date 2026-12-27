import { useEffect, useState } from 'react';

/**
 * The Chromium `beforeinstallprompt` event. It is not part of the standard DOM
 * typings, so only the members the app uses are declared here.
 */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

export type InstallPromptOutcome = 'accepted' | 'dismissed' | 'unavailable';

export interface PwaInstallState {
  /** A deferred `beforeinstallprompt` event is available (Chrome / Edge on desktop and Android). */
  canPrompt: boolean;
  /** The app runs as an installed app (standalone display mode, iOS home screen, or just installed). */
  installed: boolean;
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedByEvent = false;
let listening = false;
let snapshot: PwaInstallState = { canPrompt: false, installed: false };
const listeners = new Set<Listener>();
let standaloneQuery: MediaQueryList | null = null;

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

/** True when the page runs in standalone display mode or as an iOS home-screen app. */
export function isRunningStandalone(): boolean {
  if (!hasWindow()) {
    return false;
  }
  let standaloneMedia = false;
  try {
    standaloneMedia = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    standaloneMedia = false;
  }
  const iosStandalone = typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standaloneMedia || iosStandalone;
}

function computeState(): PwaInstallState {
  const installed = installedByEvent || isRunningStandalone();
  return { canPrompt: !installed && deferredPrompt !== null, installed };
}

function refresh(): void {
  const next = computeState();
  if (next.canPrompt === snapshot.canPrompt && next.installed === snapshot.installed) {
    return;
  }
  snapshot = next;
  for (const listener of listeners) {
    listener();
  }
}

function onBeforeInstallPrompt(event: Event): void {
  // Keep the browser's own mini-infobar from showing; the menu item triggers the prompt instead.
  event.preventDefault();
  deferredPrompt = event as BeforeInstallPromptEvent;
  refresh();
}

function onAppInstalled(): void {
  installedByEvent = true;
  deferredPrompt = null;
  refresh();
}

function onDisplayModeChange(): void {
  refresh();
}

/**
 * Starts listening for install events once per page load. Called at module load so a
 * `beforeinstallprompt` fired before React mounts is not lost.
 */
export function initPwaInstall(): void {
  if (listening || !hasWindow()) {
    return;
  }
  listening = true;
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.addEventListener('appinstalled', onAppInstalled);
  try {
    if (typeof window.matchMedia === 'function') {
      standaloneQuery = window.matchMedia('(display-mode: standalone)');
      if (typeof standaloneQuery.addEventListener === 'function') {
        standaloneQuery.addEventListener('change', onDisplayModeChange);
      } else if (typeof standaloneQuery.addListener === 'function') {
        standaloneQuery.addListener(onDisplayModeChange);
      }
    }
  } catch {
    standaloneQuery = null;
  }
  snapshot = computeState();
}

/**
 * Shows the browser install dialog when a deferred prompt is available.
 * The deferred event can only be used once, so it is cleared afterwards.
 */
export async function promptPwaInstall(): Promise<InstallPromptOutcome> {
  const event = deferredPrompt;
  if (!event) {
    return 'unavailable';
  }
  deferredPrompt = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice?.outcome === 'accepted') {
      installedByEvent = true;
      refresh();
      return 'accepted';
    }
    refresh();
    return 'dismissed';
  } catch {
    refresh();
    return 'unavailable';
  }
}

/** True for iPhone, iPad and iPod, including iPadOS that reports itself as a Mac with touch. */
export function isIosDevice(
  nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> | undefined = typeof navigator === 'undefined' ? undefined : navigator,
): boolean {
  if (!nav) {
    return false;
  }
  const ua = nav.userAgent ?? '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return true;
  }
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PwaInstallState {
  return snapshot;
}

/** React hook exposing whether the install prompt is available and whether the app is installed. */
export function usePwaInstall(): PwaInstallState {
  const [state, setState] = useState<PwaInstallState>(() => {
    initPwaInstall();
    snapshot = computeState();
    return snapshot;
  });
  useEffect(() => {
    initPwaInstall();
    const update = () => setState(getSnapshot());
    const unsubscribe = subscribe(update);
    update();
    return unsubscribe;
  }, []);
  return state;
}

/** Test helper: resets the module state and removes listeners. */
export function resetPwaInstallForTests(): void {
  if (listening && hasWindow()) {
    window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.removeEventListener('appinstalled', onAppInstalled);
    if (standaloneQuery) {
      if (typeof standaloneQuery.removeEventListener === 'function') {
        standaloneQuery.removeEventListener('change', onDisplayModeChange);
      } else if (typeof standaloneQuery.removeListener === 'function') {
        standaloneQuery.removeListener(onDisplayModeChange);
      }
    }
  }
  standaloneQuery = null;
  listening = false;
  deferredPrompt = null;
  installedByEvent = false;
  snapshot = { canPrompt: false, installed: false };
  listeners.clear();
}

initPwaInstall();
