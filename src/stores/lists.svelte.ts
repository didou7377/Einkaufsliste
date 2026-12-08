import { SvelteMap } from 'svelte/reactivity';
import type { BackupFile, ImportMode } from '../lib/backup';
import { StorageUnavailableError } from '../lib/db';
import { EMPTY_COUNTS, moveIndex, reorderLists, type ItemCounts } from '../lib/order';
import { createPersistRequester } from '../lib/platform';
import { createRepository, type Repository } from '../lib/repository';
import type { Id, ShoppingList } from '../lib/types';
import { toastStore } from './toast.svelte';

export type LoadStatus = 'loading' | 'ready' | 'unavailable' | 'error';

export const REORDER_ERROR = 'Die neue Reihenfolge konnte nicht gespeichert werden. Die Listen wurden neu geladen.';

export interface ListsStoreOptions {
  requestPersistence?: () => Promise<unknown>;
  onerror?: (message: string) => void;
  now?: () => number;
}

export class ListsStore {
  lists = $state<ShoppingList[]>([]);
  counts = $state(new SvelteMap<Id, ItemCounts>());
  status = $state<LoadStatus>('loading');

  private queue: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;

  // Persistent storage is requested only once there is data worth keeping,
  // so a first visit never triggers a browser permission prompt.
  constructor(
    readonly repository: Repository,
    private readonly options: ListsStoreOptions = {},
  ) {
    this.now = options.now ?? Date.now;
  }

  private requestPersistence(): void {
    void (this.options.requestPersistence ?? (() => Promise.resolve(false)))();
  }

  byId(id: Id): ShoppingList | undefined {
    return this.lists.find((list) => list.id === id);
  }

  countsFor(id: Id): ItemCounts {
    return this.counts.get(id) ?? EMPTY_COUNTS;
  }

  async load(): Promise<void> {
    try {
      const [lists, counts] = await Promise.all([this.repository.getLists(), this.repository.getItemCounts()]);
      this.lists = lists;
      this.counts = new SvelteMap(counts);
      this.status = 'ready';
      if (lists.length > 0) this.requestPersistence();
    } catch (error) {
      this.status = error instanceof StorageUnavailableError ? 'unavailable' : 'error';
    }
  }

  // New lists appear on top of the overview.
  async create(name: string): Promise<ShoppingList> {
    await this.queue;
    const list = await this.repository.createList(name);
    this.lists = [list, ...this.lists];
    this.requestPersistence();
    return list;
  }

  async rename(id: Id, name: string): Promise<void> {
    const updated = await this.repository.renameList(id, name);
    this.lists = this.lists.map((list) => (list.id === id ? updated : list));
  }

  // Destructive changes are shown only after the transaction has committed,
  // so a reload right after "Löschen" can never bring the list back.
  async remove(id: Id): Promise<void> {
    await this.queue;
    await this.repository.deleteList(id);
    this.lists = this.lists.filter((list) => list.id !== id);
    this.counts.delete(id);
  }

  /** Moves the list at index `from` to index `to`; shown immediately, saved in call order. */
  reorder(from: number, to: number): void {
    const current = this.lists.map((list) => list.id);
    const ordered = moveIndex(current, from, to);
    if (ordered.every((id, index) => id === current[index])) return;
    this.lists = reorderLists(this.lists, ordered, this.now());
    this.queue = this.queue
      .then(() => this.repository.reorderLists(ordered))
      .catch(async () => {
        this.options.onerror?.(REORDER_ERROR);
        await this.load();
      });
  }

  /** Resolves once all writes issued so far are finished. */
  settled(): Promise<void> {
    return this.queue.then(() => undefined);
  }

  /** Increases whenever products of a list were written outside its open detail view (undo, import). */
  readonly restoreVersion = new SvelteMap<Id, number>();

  itemsRestored(id: Id): void {
    this.restoreVersion.set(id, (this.restoreVersion.get(id) ?? 0) + 1);
  }

  async importBackup(file: BackupFile, mode: ImportMode): Promise<void> {
    await this.queue;
    await this.repository.importAll(file, mode);
    await this.load();
    for (const list of this.lists) this.itemsRestored(list.id);
  }

  // Mirrors item changes of the open list, so the overview is correct without reloading.
  // The manual order of the overview stays as it is.
  itemsChanged(id: Id, counts: ItemCounts, timestamp: number): void {
    this.counts.set(id, counts);
    this.lists = this.lists.map((list) =>
      list.id === id ? { ...list, updatedAt: Math.max(list.updatedAt, timestamp) } : list,
    );
  }
}

export const listsStore = new ListsStore(createRepository(), {
  requestPersistence: createPersistRequester(globalThis.navigator?.storage),
  onerror: (message) => toastStore.show(message, 'error'),
});
