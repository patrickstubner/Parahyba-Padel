import '@testing-library/jest-dom';
import { afterEach, beforeEach } from '@rstest/core';
import { resetIdbRuntimeForTests } from '../src/state/idb.ts';
import { setStorageWritesEnabled } from '../src/state/storageGate.ts';

beforeEach(() => {
  setStorageWritesEnabled(true);
  resetIdbRuntimeForTests();
});

afterEach(() => {
  setStorageWritesEnabled(true);
  resetIdbRuntimeForTests();
});
