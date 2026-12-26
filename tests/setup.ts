import '@testing-library/jest-dom';
import { afterEach, beforeEach } from '@rstest/core';
import { resetIdbRuntimeForTests } from '../src/state/idb.ts';
import { setStorageWritesEnabled } from '../src/state/storageGate.ts';

/**
 * Most UI tests assert Portuguese labels without saving a language first.
 * jsdom reports `en-US`, and the app now follows the browser language, so the
 * suite pins the browser to Portuguese. Tests for language detection override
 * `navigator.languages` / `navigator.language` themselves.
 */
export function setBrowserLanguages(languages: readonly string[], language: string): void {
  Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => languages });
  Object.defineProperty(window.navigator, 'language', { configurable: true, get: () => language });
}

beforeEach(() => {
  setStorageWritesEnabled(true);
  resetIdbRuntimeForTests();
  setBrowserLanguages(['pt-BR', 'pt'], 'pt-BR');
});

afterEach(() => {
  setStorageWritesEnabled(true);
  resetIdbRuntimeForTests();
});
