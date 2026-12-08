import type { Id, Item, ShoppingList } from './types';

export interface ItemCounts {
  open: number;
  checked: number;
}

export const EMPTY_COUNTS: ItemCounts = { open: 0, checked: 0 };

function byPosition(a: Item, b: Item): number {
  return a.position - b.position || a.createdAt - b.createdAt;
}

export function openItems(items: readonly Item[]): Item[] {
  return items.filter((item) => !item.checked).sort(byPosition);
}

export function checkedItems(items: readonly Item[]): Item[] {
  return items
    .filter((item) => item.checked)
    .sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0) || a.position - b.position);
}

// Open and checked items share one position scale, so a new item goes behind all of them.
export function nextPosition(items: readonly Item[]): number {
  return items.reduce((max, item) => Math.max(max, item.position + 1), 0);
}

// Two checks within the same millisecond must still put the later one on top of "Erledigt".
export function nextCheckedAt(items: readonly Item[], now: number): number {
  return items.reduce((latest, item) => (item.checkedAt === null ? latest : Math.max(latest, item.checkedAt + 1)), now);
}

// Only checked/checkedAt change: the untouched position is what brings a reactivated item back to its old place.
export function withChecked(item: Item, checked: boolean, timestamp: number): Item {
  return { ...item, checked, checkedAt: checked ? timestamp : null, updatedAt: timestamp };
}

export function moveIndex<T>(list: readonly T[], from: number, to: number): T[] {
  const result = [...list];
  if (from < 0 || from >= result.length) return result;
  const target = Math.min(Math.max(to, 0), result.length - 1);
  const [moved] = result.splice(from, 1);
  result.splice(target, 0, moved);
  return result;
}

export class ReorderError extends Error {
  constructor(message = 'Die neue Reihenfolge passt nicht zu den offenen Produkten.') {
    super(message);
    this.name = 'ReorderError';
  }
}

/**
 * Applies a new order of the open items and renumbers all positions without gaps (0, 1, 2, …).
 * Checked items travel with the open item they followed, so a reactivated item returns next to
 * its former neighbour. Unchanged items are returned as the same objects.
 */
export function reorderOpen(items: readonly Item[], orderedOpenIds: readonly Id[], timestamp?: number): Item[] {
  const sorted = [...items].sort(byPosition);
  const open = new Map(sorted.filter((item) => !item.checked).map((item) => [item.id, item]));
  if (
    orderedOpenIds.length !== open.size ||
    new Set(orderedOpenIds).size !== open.size ||
    !orderedOpenIds.every((id) => open.has(id))
  ) {
    throw new ReorderError();
  }

  const leading: Item[] = [];
  const followers = new Map<Id, Item[]>();
  let group = leading;
  for (const item of sorted) {
    if (item.checked) {
      group.push(item);
    } else {
      group = [];
      followers.set(item.id, group);
    }
  }

  const sequence = [...leading, ...orderedOpenIds.flatMap((id) => [open.get(id)!, ...followers.get(id)!])];
  return sequence.map((item, position) =>
    item.position === position ? item : { ...item, position, updatedAt: timestamp ?? item.updatedAt },
  );
}

export function withoutItems(items: readonly Item[], removed: readonly Item[]): Item[] {
  const ids = new Set(removed.map((item) => item.id));
  return items.filter((item) => !ids.has(item.id));
}

function hasPosition(list: ShoppingList): boolean {
  return typeof list.position === 'number' && Number.isFinite(list.position);
}

function byListPosition(a: ShoppingList, b: ShoppingList): number {
  return a.position - b.position || b.createdAt - a.createdAt;
}

/**
 * Returns the lists in overview order. Lists saved before manual ordering existed have no position;
 * they follow in the former "recently changed first" order and all positions are renumbered.
 */
export function orderLists(lists: readonly ShoppingList[]): ShoppingList[] {
  const positioned = lists.filter(hasPosition).sort(byListPosition);
  const legacy = lists
    .filter((list) => !hasPosition(list))
    .sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
  if (legacy.length === 0) return positioned;
  return [...positioned, ...legacy].map((list, position) => (list.position === position ? list : { ...list, position }));
}

/** Position that puts a new list on top of the overview. */
export function topListPosition(lists: readonly ShoppingList[]): number {
  const positions = lists.filter(hasPosition).map((list) => list.position);
  return positions.length === 0 ? 0 : Math.min(...positions) - 1;
}

/**
 * Applies a new overview order and renumbers all positions without gaps (0, 1, 2, …).
 * Unchanged lists are returned as the same objects.
 */
export function reorderLists(lists: readonly ShoppingList[], orderedIds: readonly Id[], timestamp?: number): ShoppingList[] {
  const byId = new Map(lists.map((list) => [list.id, list]));
  if (orderedIds.length !== byId.size || new Set(orderedIds).size !== byId.size || !orderedIds.every((id) => byId.has(id))) {
    throw new ReorderError('Die neue Reihenfolge passt nicht zu den Listen.');
  }
  return orderedIds.map((id, position) => {
    const list = byId.get(id)!;
    return list.position === position ? list : { ...list, position, updatedAt: timestamp ?? list.updatedAt };
  });
}

export function countItems(items: readonly Item[]): ItemCounts {
  let checked = 0;
  for (const item of items) if (item.checked) checked++;
  return { open: items.length - checked, checked };
}
