let storageWritesEnabled = true;

export function setStorageWritesEnabled(enabled: boolean): void {
  storageWritesEnabled = enabled;
}

export function areStorageWritesEnabled(): boolean {
  return storageWritesEnabled;
}
