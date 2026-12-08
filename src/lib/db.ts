export const DB_NAME = 'einkauf';
export const DB_VERSION = 1;

export const STORE_LISTS = 'lists';
export const STORE_ITEMS = 'items';
export const STORE_META = 'meta';
export const INDEX_ITEMS_BY_LIST = 'byList';

export class StorageUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('Der lokale Speicher (IndexedDB) ist in diesem Browser nicht verfügbar.');
    this.name = 'StorageUnavailableError';
    this.cause = cause;
  }
}

type Migration = (db: IDBDatabase) => void;

// Index i upgrades the database from version i to version i + 1. Only ever append.
const migrations: Migration[] = [
  (db) => {
    db.createObjectStore(STORE_LISTS, { keyPath: 'id' });
    const items = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
    items.createIndex(INDEX_ITEMS_BY_LIST, 'listId', { unique: false });
    db.createObjectStore(STORE_META, { keyPath: 'key' });
  },
];

export const OPEN_TIMEOUT_MS = 5000;

// Some embedded or restricted browser contexts never answer `open`; the timeout
// turns that into a visible notice instead of an empty page.
export function openDatabase(
  factory: IDBFactory | undefined = globalThis.indexedDB,
  timeoutMs = OPEN_TIMEOUT_MS,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new StorageUnavailableError());
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(new StorageUnavailableError(error));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => fail(new Error('timeout')), timeoutMs);
    function fail(cause: unknown): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new StorageUnavailableError(cause));
    }
    request.onupgradeneeded = (event) => {
      const db = request.result;
      for (let version = event.oldVersion; version < DB_VERSION; version++) {
        migrations[version](db);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      clearTimeout(timer);
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => fail(request.error);
    request.onblocked = () => fail(new Error('blocked'));
  });
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaktion abgebrochen'));
  });
}
