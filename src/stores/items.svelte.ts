import { createId } from '../lib/id';
import {
  checkedItems,
  countItems,
  moveIndex,
  nextCheckedAt,
  nextPosition,
  openItems,
  reorderOpen,
  withChecked,
  withoutItems,
  type ItemCounts,
} from '../lib/order';
import type { ItemChanges, Repository } from '../lib/repository';
import type { Id, Item } from '../lib/types';
import { validateItemName, validateItemQuantity } from '../lib/validation';

export type ItemsStatus = 'loading' | 'ready' | 'error';

export interface ItemsStoreOptions {
  onchange?: (counts: ItemCounts, timestamp: number) => void;
  now?: () => number;
}

export const SAVE_ERROR = 'Die Änderung konnte nicht gespeichert werden. Die Liste wurde neu geladen.';

export class ItemsStore {
  items = $state<Item[]>([]);
  status = $state<ItemsStatus>('loading');
  error = $state<string | null>(null);

  open = $derived(openItems(this.items));
  checked = $derived(checkedItems(this.items));

  private queue: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;

  constructor(
    private readonly repository: Repository,
    readonly listId: Id,
    private readonly options: ItemsStoreOptions = {},
  ) {
    this.now = options.now ?? Date.now;
  }

  async load(): Promise<void> {
    try {
      this.items = await this.repository.getItems(this.listId);
      this.status = 'ready';
    } catch {
      this.status = 'error';
    }
  }

  // Adding and toggling are shown immediately; the writes run strictly in call order.
  add(name: string, quantity = ''): boolean {
    const result = validateItemName(name);
    const quantityResult = validateItemQuantity(quantity);
    if (!result.ok || !quantityResult.ok) return false;
    const timestamp = this.now();
    const item: Item = {
      id: createId(),
      listId: this.listId,
      name: result.value,
      quantity: quantityResult.value,
      checked: false,
      position: nextPosition(this.items),
      checkedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.items = [...this.items, item];
    this.changed(timestamp);
    this.persist(async () => {
      const saved = await this.repository.addItem(this.listId, item.name, {
        id: item.id,
        quantity: item.quantity,
      });
      this.replace(saved, (current) => ({
        ...saved,
        checked: current.checked,
        checkedAt: current.checkedAt,
        position: current.position,
      }));
    });
    return true;
  }

  toggle(id: Id): void {
    const item = this.items.find((entry) => entry.id === id);
    if (!item) return;
    const timestamp = this.now();
    const checked = !item.checked;
    const stamp = checked ? nextCheckedAt(this.items, timestamp) : timestamp;
    this.items = this.items.map((entry) => (entry.id === id ? withChecked(entry, checked, stamp) : entry));
    this.changed(timestamp);
    this.persist(() => this.repository.setChecked(id, checked));
  }

  /** Moves the open item at index `from` to index `to` of "Offen"; shown immediately, saved in call order. */
  reorder(from: number, to: number): void {
    const current = this.open.map((item) => item.id);
    const ordered = moveIndex(current, from, to);
    if (ordered.every((id, index) => id === current[index])) return;
    const timestamp = this.now();
    this.items = reorderOpen(this.items, ordered, timestamp);
    this.changed(timestamp);
    this.persist(() => this.repository.reorderOpenItems(this.listId, ordered));
  }

  // Editing and deleting are confirmed in a sheet, so they wait for the commit and may throw.
  async edit(id: Id, changes: ItemChanges): Promise<void> {
    const saved = await this.persistOrThrow(() => this.repository.editItem(id, changes));
    this.replace(saved, (current) => ({
      ...current,
      name: saved.name,
      quantity: saved.quantity,
      updatedAt: saved.updatedAt,
    }));
    this.changed(saved.updatedAt);
  }

  /** Resolves with the deleted items exactly as they were saved, ready for `restore`. */
  async remove(ids: Id[]): Promise<Item[]> {
    const deleted = await this.persistOrThrow(() => this.repository.deleteItems(ids));
    this.items = withoutItems(this.items, deleted);
    this.changed(this.now());
    return deleted;
  }

  removeChecked(): Promise<Item[]> {
    return this.remove(this.checked.map((item) => item.id));
  }

  async restore(restored: Item[]): Promise<void> {
    if (restored.length === 0) return;
    await this.persistOrThrow(() => this.repository.restoreItems(restored));
    this.items = [...withoutItems(this.items, restored), ...restored];
    this.changed(this.now());
  }

  dismissError(): void {
    this.error = null;
  }

  /** Resolves once all writes issued so far are finished. */
  settled(): Promise<void> {
    return this.queue.then(() => undefined);
  }

  private replace(saved: Item, merge: (current: Item) => Item): void {
    this.items = this.items.map((item) => (item.id === saved.id ? merge(item) : item));
  }

  private changed(timestamp: number): void {
    this.options.onchange?.(countItems(this.items), timestamp);
  }

  private persist(write: () => Promise<unknown>): void {
    this.queue = this.queue.then(write).catch(() => this.recover());
  }

  private persistOrThrow<T>(write: () => Promise<T>): Promise<T> {
    const result = this.queue.then(write);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async recover(): Promise<void> {
    this.error = SAVE_ERROR;
    try {
      this.items = await this.repository.getItems(this.listId);
      this.changed(this.now());
    } catch {
      this.status = 'error';
    }
  }
}
