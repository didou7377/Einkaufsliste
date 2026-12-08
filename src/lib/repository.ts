import { createBackup, mergeBackup, type BackupFile, type ImportMode } from './backup';
import {
  INDEX_ITEMS_BY_LIST,
  STORE_ITEMS,
  STORE_LISTS,
  STORE_META,
  openDatabase,
  requestToPromise,
  transactionDone,
} from './db';
import { createId } from './id';
import {
  ReorderError,
  nextCheckedAt,
  nextPosition,
  orderLists,
  reorderLists,
  reorderOpen,
  topListPosition,
  withChecked,
  type ItemCounts,
} from './order';
import type { Id, Item, MetaEntry, ShoppingList } from './types';
import { validateItemName, validateItemQuantity, validateListName, type NameResult } from './validation';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Die Liste wurde nicht gefunden.') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export interface Repository {
  getLists(): Promise<ShoppingList[]>;
  getList(id: Id): Promise<ShoppingList | undefined>;
  createList(name: string): Promise<ShoppingList>;
  renameList(id: Id, name: string): Promise<ShoppingList>;
  deleteList(id: Id): Promise<void>;
  reorderLists(orderedIds: Id[]): Promise<ShoppingList[]>;

  getItems(listId: Id): Promise<Item[]>;
  getItemCounts(): Promise<Map<Id, ItemCounts>>;
  addItem(listId: Id, name: string, options?: { id?: Id; quantity?: string }): Promise<Item>;
  setChecked(id: Id, checked: boolean): Promise<Item>;
  renameItem(id: Id, name: string): Promise<Item>;
  editItem(id: Id, changes: ItemChanges): Promise<Item>;
  deleteItems(ids: Id[]): Promise<Item[]>;
  restoreItems(items: Item[]): Promise<void>;
  reorderOpenItems(listId: Id, orderedIds: Id[]): Promise<Item[]>;

  exportAll(): Promise<BackupFile>;
  importAll(file: BackupFile, mode: ImportMode): Promise<void>;

  getMeta(key: string): Promise<unknown>;
  setMeta(key: string, value: unknown): Promise<void>;
}

export interface ItemChanges {
  name: string;
  quantity: string;
}

export interface RepositoryOptions {
  factory?: IDBFactory;
  now?: () => number;
}

function requireValid(result: NameResult): string {
  if (!result.ok) throw new ValidationError(result.error);
  return result.value;
}

// Items saved before quantities existed have no `quantity` field.
export function normalizeItem(item: Item): Item {
  return typeof item.quantity === 'string' ? item : { ...item, quantity: '' };
}

async function abortWith(tx: IDBTransaction, done: Promise<void>, error: Error): Promise<never> {
  done.catch(() => undefined);
  tx.abort();
  throw error;
}

async function touchList(tx: IDBTransaction, listId: Id, timestamp: number): Promise<void> {
  const lists = tx.objectStore(STORE_LISTS);
  const list = await requestToPromise(lists.get(listId) as IDBRequest<ShoppingList | undefined>);
  if (list) lists.put({ ...list, updatedAt: timestamp });
}

export function createRepository(options: RepositoryOptions = {}): Repository {
  const now = options.now ?? Date.now;
  let dbPromise: Promise<IDBDatabase> | undefined;

  function db(): Promise<IDBDatabase> {
    dbPromise ??= openDatabase(options.factory ?? globalThis.indexedDB).catch((error) => {
      dbPromise = undefined;
      throw error;
    });
    return dbPromise;
  }

  async function updateItem(
    id: Id,
    change: (item: Item, timestamp: number, siblings: () => Promise<Item[]>) => Item | Promise<Item>,
  ): Promise<Item> {
    const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
    const done = transactionDone(tx);
    const items = tx.objectStore(STORE_ITEMS);
    const stored = await requestToPromise(items.get(id) as IDBRequest<Item | undefined>);
    if (!stored) return abortWith(tx, done, new NotFoundError('Das Produkt wurde nicht gefunden.'));
    const existing = normalizeItem(stored);
    const timestamp = now();
    const siblings = () =>
      requestToPromise(items.index(INDEX_ITEMS_BY_LIST).getAll(existing.listId) as IDBRequest<Item[]>);
    const updated = await change(existing, timestamp, siblings);
    items.put(updated);
    await touchList(tx, existing.listId, timestamp);
    await done;
    return updated;
  }

  return {
    // Lists from before manual ordering get their positions written once, on first read.
    async getLists() {
      const tx = (await db()).transaction(STORE_LISTS, 'readonly');
      const stored = await requestToPromise(tx.objectStore(STORE_LISTS).getAll() as IDBRequest<ShoppingList[]>);
      const ordered = orderLists(stored);
      const original = new Set(stored);
      const migrated = ordered.filter((list) => !original.has(list));
      if (migrated.length > 0) {
        const write = (await db()).transaction(STORE_LISTS, 'readwrite');
        const done = transactionDone(write);
        for (const list of migrated) write.objectStore(STORE_LISTS).put(list);
        await done;
      }
      return ordered;
    },

    async getList(id) {
      const tx = (await db()).transaction(STORE_LISTS, 'readonly');
      return requestToPromise(tx.objectStore(STORE_LISTS).get(id) as IDBRequest<ShoppingList | undefined>);
    },

    async createList(name) {
      const validName = requireValid(validateListName(name));
      const tx = (await db()).transaction(STORE_LISTS, 'readwrite');
      const done = transactionDone(tx);
      const store = tx.objectStore(STORE_LISTS);
      const existing = await requestToPromise(store.getAll() as IDBRequest<ShoppingList[]>);
      const timestamp = now();
      const list: ShoppingList = {
        id: createId(),
        name: validName,
        position: topListPosition(existing),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      store.add(list);
      await done;
      return list;
    },

    async renameList(id, name) {
      const validName = requireValid(validateListName(name));
      const tx = (await db()).transaction(STORE_LISTS, 'readwrite');
      const done = transactionDone(tx);
      const store = tx.objectStore(STORE_LISTS);
      const existing = await requestToPromise(store.get(id) as IDBRequest<ShoppingList | undefined>);
      if (!existing) return abortWith(tx, done, new NotFoundError());
      const updated: ShoppingList = { ...existing, name: validName, updatedAt: now() };
      store.put(updated);
      await done;
      return updated;
    },

    async deleteList(id) {
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
      const done = transactionDone(tx);
      const items = tx.objectStore(STORE_ITEMS);
      tx.objectStore(STORE_LISTS).delete(id);
      const itemKeys = await requestToPromise(items.index(INDEX_ITEMS_BY_LIST).getAllKeys(id));
      for (const key of itemKeys) items.delete(key);
      await done;
    },

    async reorderLists(orderedIds) {
      const tx = (await db()).transaction(STORE_LISTS, 'readwrite');
      const done = transactionDone(tx);
      const store = tx.objectStore(STORE_LISTS);
      const stored = orderLists(await requestToPromise(store.getAll() as IDBRequest<ShoppingList[]>));
      let reordered: ShoppingList[];
      try {
        reordered = reorderLists(stored, orderedIds, now());
      } catch (error) {
        if (!(error instanceof ReorderError)) throw error;
        return abortWith(tx, done, new ValidationError(error.message));
      }
      const unchanged = new Set(stored);
      for (const list of reordered) if (!unchanged.has(list)) store.put(list);
      await done;
      return reordered;
    },

    async getItems(listId) {
      const tx = (await db()).transaction(STORE_ITEMS, 'readonly');
      const index = tx.objectStore(STORE_ITEMS).index(INDEX_ITEMS_BY_LIST);
      const items = await requestToPromise(index.getAll(listId) as IDBRequest<Item[]>);
      return items.map(normalizeItem);
    },

    async getItemCounts() {
      const tx = (await db()).transaction(STORE_ITEMS, 'readonly');
      const items = await requestToPromise(tx.objectStore(STORE_ITEMS).getAll() as IDBRequest<Item[]>);
      const counts = new Map<Id, ItemCounts>();
      for (const item of items) {
        let entry = counts.get(item.listId);
        if (!entry) counts.set(item.listId, (entry = { open: 0, checked: 0 }));
        if (item.checked) entry.checked++;
        else entry.open++;
      }
      return counts;
    },

    async addItem(listId, name, { id = createId(), quantity = '' } = {}) {
      const validName = requireValid(validateItemName(name));
      const validQuantity = requireValid(validateItemQuantity(quantity));
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
      const done = transactionDone(tx);
      const lists = tx.objectStore(STORE_LISTS);
      const items = tx.objectStore(STORE_ITEMS);
      const list = await requestToPromise(lists.get(listId) as IDBRequest<ShoppingList | undefined>);
      if (!list) return abortWith(tx, done, new NotFoundError());
      const siblings = await requestToPromise(items.index(INDEX_ITEMS_BY_LIST).getAll(listId) as IDBRequest<Item[]>);
      const timestamp = now();
      const item: Item = {
        id,
        listId,
        name: validName,
        quantity: validQuantity,
        checked: false,
        position: nextPosition(siblings),
        checkedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      items.add(item);
      lists.put({ ...list, updatedAt: timestamp });
      await done;
      return item;
    },

    setChecked(id, checked) {
      return updateItem(id, async (item, timestamp, siblings) => {
        if (item.checked === checked) return item;
        return withChecked(item, checked, checked ? nextCheckedAt(await siblings(), timestamp) : timestamp);
      });
    },

    async renameItem(id, name) {
      const validName = requireValid(validateItemName(name));
      return updateItem(id, (item, timestamp) => ({ ...item, name: validName, updatedAt: timestamp }));
    },

    async editItem(id, changes) {
      const name = requireValid(validateItemName(changes.name));
      const quantity = requireValid(validateItemQuantity(changes.quantity));
      return updateItem(id, (item, timestamp) =>
        item.name === name && item.quantity === quantity ? item : { ...item, name, quantity, updatedAt: timestamp },
      );
    },

    async deleteItems(ids) {
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
      const done = transactionDone(tx);
      const items = tx.objectStore(STORE_ITEMS);
      const deleted: Item[] = [];
      for (const id of ids) {
        const item = await requestToPromise(items.get(id) as IDBRequest<Item | undefined>);
        if (!item) continue;
        items.delete(id);
        deleted.push(normalizeItem(item));
      }
      const timestamp = now();
      for (const listId of new Set(deleted.map((item) => item.listId))) {
        await touchList(tx, listId, timestamp);
      }
      await done;
      return deleted;
    },

    // Puts deleted items back unchanged (status, position, timestamps), so the former state returns exactly.
    async restoreItems(restored) {
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
      const done = transactionDone(tx);
      const lists = tx.objectStore(STORE_LISTS);
      const items = tx.objectStore(STORE_ITEMS);
      const timestamp = now();
      for (const listId of new Set(restored.map((item) => item.listId))) {
        const list = await requestToPromise(lists.get(listId) as IDBRequest<ShoppingList | undefined>);
        if (!list) return abortWith(tx, done, new NotFoundError());
        lists.put({ ...list, updatedAt: timestamp });
      }
      for (const item of restored) items.put(item);
      await done;
    },

    async reorderOpenItems(listId, orderedIds) {
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
      const done = transactionDone(tx);
      const lists = tx.objectStore(STORE_LISTS);
      const items = tx.objectStore(STORE_ITEMS);
      const list = await requestToPromise(lists.get(listId) as IDBRequest<ShoppingList | undefined>);
      if (!list) return abortWith(tx, done, new NotFoundError());
      const siblings = await requestToPromise(items.index(INDEX_ITEMS_BY_LIST).getAll(listId) as IDBRequest<Item[]>);
      const timestamp = now();
      let reordered: Item[];
      try {
        reordered = reorderOpen(siblings, orderedIds, timestamp);
      } catch (error) {
        if (!(error instanceof ReorderError)) throw error;
        return abortWith(tx, done, new ValidationError(error.message));
      }
      const unchanged = new Set(siblings);
      for (const item of reordered) if (!unchanged.has(item)) items.put(item);
      lists.put({ ...list, updatedAt: timestamp });
      await done;
      return reordered;
    },

    async exportAll() {
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readonly');
      const [lists, items] = await Promise.all([
        requestToPromise(tx.objectStore(STORE_LISTS).getAll() as IDBRequest<ShoppingList[]>),
        requestToPromise(tx.objectStore(STORE_ITEMS).getAll() as IDBRequest<Item[]>),
      ]);
      return createBackup(orderLists(lists), items.map(normalizeItem), new Date(now()));
    },

    // The file is validated by the caller; reading, clearing and writing share one transaction,
    // so a failure leaves the existing data untouched.
    async importAll(file, mode) {
      const tx = (await db()).transaction([STORE_LISTS, STORE_ITEMS], 'readwrite');
      const done = transactionDone(tx);
      const lists = tx.objectStore(STORE_LISTS);
      const items = tx.objectStore(STORE_ITEMS);
      let data = { lists: file.lists, items: file.items };
      if (mode === 'merge') {
        const [currentLists, currentItems] = await Promise.all([
          requestToPromise(lists.getAll() as IDBRequest<ShoppingList[]>),
          requestToPromise(items.getAll() as IDBRequest<Item[]>),
        ]);
        data = mergeBackup({ lists: orderLists(currentLists), items: currentItems.map(normalizeItem) }, file);
      }
      lists.clear();
      items.clear();
      for (const list of data.lists) lists.put(list);
      for (const item of data.items) items.put(item);
      await done;
    },

    async getMeta(key) {
      const tx = (await db()).transaction(STORE_META, 'readonly');
      const entry = await requestToPromise(tx.objectStore(STORE_META).get(key) as IDBRequest<MetaEntry | undefined>);
      return entry?.value;
    },

    async setMeta(key, value) {
      const tx = (await db()).transaction(STORE_META, 'readwrite');
      const done = transactionDone(tx);
      const entry: MetaEntry = { key, value };
      tx.objectStore(STORE_META).put(entry);
      await done;
    },
  };
}
