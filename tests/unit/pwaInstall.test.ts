import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import {
  initPwaInstall,
  isIosDevice,
  isRunningStandalone,
  promptPwaInstall,
  resetPwaInstallForTests,
  type BeforeInstallPromptEvent,
} from '../../src/lib/usePwaInstall.ts';

const originalMatchMedia = window.matchMedia;

function stubStandalone(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === '(display-mode: standalone)' ? matches : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
}

function setIosStandalone(value: boolean | undefined) {
  Object.defineProperty(window.navigator, 'standalone', { configurable: true, value });
}

function makePromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
  let prompted = 0;
  Object.defineProperty(event, 'prompt', {
    value: async () => {
      prompted += 1;
    },
  });
  Object.defineProperty(event, 'userChoice', { value: Promise.resolve({ outcome, platform: 'web' }) });
  return { event, prompted: () => prompted };
}

beforeEach(() => {
  resetPwaInstallForTests();
  stubStandalone(false);
  setIosStandalone(undefined);
});

afterEach(() => {
  resetPwaInstallForTests();
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  setIosStandalone(undefined);
});

describe('PWA install helper', () => {
  it('captures beforeinstallprompt, prevents the default mini-infobar and prompts once', async () => {
    initPwaInstall();
    const { event, prompted } = makePromptEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    await expect(promptPwaInstall()).resolves.toBe('accepted');
    expect(prompted()).toBe(1);
    // The deferred event is single-use and acceptance marks the app as installed.
    await expect(promptPwaInstall()).resolves.toBe('unavailable');
    expect(isRunningStandalone()).toBe(false);
  });

  it('returns dismissed when the user cancels the browser dialog', async () => {
    initPwaInstall();
    const { event } = makePromptEvent('dismissed');
    window.dispatchEvent(event);
    await expect(promptPwaInstall()).resolves.toBe('dismissed');
  });

  it('returns unavailable when no beforeinstallprompt was captured', async () => {
    initPwaInstall();
    await expect(promptPwaInstall()).resolves.toBe('unavailable');
  });

  it('detects standalone display mode and iOS home-screen mode', () => {
    expect(isRunningStandalone()).toBe(false);
    stubStandalone(true);
    expect(isRunningStandalone()).toBe(true);
    stubStandalone(false);
    setIosStandalone(true);
    expect(isRunningStandalone()).toBe(true);
  });

  it('detects iPhone, iPad and iPadOS desktop-mode devices without flagging desktop browsers', () => {
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 })).toBe(true);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)', platform: 'iPad', maxTouchPoints: 5 })).toBe(true);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', platform: 'Win32', maxTouchPoints: 0 })).toBe(false);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
    expect(isIosDevice(undefined)).toBe(false);
  });
});
