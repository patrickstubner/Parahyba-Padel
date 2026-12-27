import { afterEach, beforeEach, describe, expect, it } from '@rstest/core';
import { loadFlyerBackground } from './lib/flyerGenerator.ts';

const originalImage = globalThis.Image;

/** Image stub whose outcome is decided by `outcome` at construction time. */
let outcome: 'fail' | 'load' = 'fail';
let created = 0;

class StubImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    created++;
  }
  set src(_value: string) {
    const result = outcome;
    queueMicrotask(() => {
      if (result === 'load') {
        this.onload?.();
      } else {
        this.onerror?.();
      }
    });
  }
}

beforeEach(() => {
  created = 0;
  outcome = 'fail';
  globalThis.Image = StubImage as unknown as typeof Image;
});

afterEach(() => {
  globalThis.Image = originalImage;
});

describe('loadFlyerBackground', () => {
  it('does not permanently cache a failed load and caches a later success', async () => {
    expect(await loadFlyerBackground('court')).toBeNull();
    expect(created).toBe(1);

    // The network recovers: the next call tries again instead of reusing the cached failure.
    outcome = 'load';
    const loaded = await loadFlyerBackground('court');
    expect(loaded).not.toBeNull();
    expect(created).toBe(2);

    // Successful loads stay cached.
    expect(await loadFlyerBackground('court')).toBe(loaded);
    expect(created).toBe(2);
  });

  it('shares one in-flight load between concurrent callers', async () => {
    outcome = 'load';
    const [a, b] = await Promise.all([loadFlyerBackground('coastal'), loadFlyerBackground('coastal')]);
    expect(a).not.toBeNull();
    expect(a).toBe(b);
    expect(created).toBe(1);
  });
});
