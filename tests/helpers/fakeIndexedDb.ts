type StoreMap = Map<string, Map<IDBValidKey, unknown>>;

interface FakeDbState {
  version: number;
  stores: StoreMap;
  keyPaths: Map<string, string | null>;
}

class FakeRequest<T> {
  result!: T;
  error: DOMException | null = null;
  onsuccess: ((event: { target: FakeRequest<T> }) => void) | null = null;
  onerror: ((event: { target: FakeRequest<T> }) => void) | null = null;
  onupgradeneeded: ((event: { target: FakeRequest<T>; oldVersion: number }) => void) | null = null;

  succeed(value: T): void {
    this.result = value;
    queueMicrotask(() => this.onsuccess?.({ target: this }));
  }

  fail(message: string): void {
    this.error = new DOMException(message);
    queueMicrotask(() => this.onerror?.({ target: this }));
  }
}

class FakeObjectStore {
  constructor(
    private readonly data: Map<IDBValidKey, unknown>,
    private readonly keyPath: string | null,
  ) {}

  get(key: IDBValidKey): FakeRequest<unknown> {
    const request = new FakeRequest<unknown>();
    request.succeed(this.data.get(key));
    return request;
  }

  getAll(): FakeRequest<unknown[]> {
    const request = new FakeRequest<unknown[]>();
    request.succeed([...this.data.values()]);
    return request;
  }

  put(value: unknown, key?: IDBValidKey): FakeRequest<IDBValidKey> {
    const request = new FakeRequest<IDBValidKey>();
    const resolved = this.keyPath ? ((value as Record<string, IDBValidKey>)[this.keyPath] ?? key) : key;
    if (resolved === undefined) {
      request.fail('Missing key');
      return request;
    }
    this.data.set(resolved, value);
    request.succeed(resolved);
    return request;
  }

  delete(key: IDBValidKey): FakeRequest<undefined> {
    const request = new FakeRequest<undefined>();
    this.data.delete(key);
    request.succeed(undefined);
    return request;
  }

  clear(): FakeRequest<undefined> {
    const request = new FakeRequest<undefined>();
    this.data.clear();
    request.succeed(undefined);
    return request;
  }
}

class FakeTransaction {
  constructor(private readonly db: FakeDatabase) {}

  objectStore(name: string): FakeObjectStore {
    const data = this.db.state.stores.get(name);
    if (!data) {
      throw new DOMException(`Missing store ${name}`);
    }
    return new FakeObjectStore(data, this.db.state.keyPaths.get(name) ?? null);
  }
}

class FakeDatabase {
  objectStoreNames: { contains: (name: string) => boolean };

  constructor(readonly state: FakeDbState) {
    this.objectStoreNames = {
      contains: (name: string) => state.stores.has(name),
    };
  }

  createObjectStore(name: string, options?: { keyPath?: string }): FakeObjectStore {
    if (!this.state.stores.has(name)) {
      this.state.stores.set(name, new Map());
      this.state.keyPaths.set(name, options?.keyPath ?? null);
    }
    return new FakeObjectStore(this.state.stores.get(name)!, this.state.keyPaths.get(name) ?? null);
  }

  transaction(storeName: string): FakeTransaction {
    if (!this.state.stores.has(storeName)) {
      throw new DOMException(`Missing store ${storeName}`);
    }
    return new FakeTransaction(this);
  }

  close(): void {
    // Fake connections do not hold resources.
  }
}

export function installFakeIndexedDb(): { reset: () => void } {
  const databases = new Map<string, FakeDbState>();

  const indexedDB = {
    open(name: string, version = 1): FakeRequest<FakeDatabase> {
      const request = new FakeRequest<FakeDatabase>();
      queueMicrotask(() => {
        const existing = databases.get(name);
        const oldVersion = existing?.version ?? 0;
        const state: FakeDbState = existing ?? { version, stores: new Map(), keyPaths: new Map() };
        const db = new FakeDatabase(state);
        if (!existing || version > oldVersion) {
          state.version = version;
          databases.set(name, state);
          request.result = db;
          request.onupgradeneeded?.({ target: request, oldVersion });
        }
        request.succeed(db);
      });
      return request;
    },
  };

  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    writable: true,
    value: indexedDB,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      writable: true,
      value: indexedDB,
    });
  }

  return {
    reset() {
      databases.clear();
    },
  };
}

export function uninstallFakeIndexedDb(): void {
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    writable: true,
    value: undefined,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      writable: true,
      value: undefined,
    });
  }
}
