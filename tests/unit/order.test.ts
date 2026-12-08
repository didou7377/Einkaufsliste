import { describe, expect, it } from 'vitest';
import {
  ReorderError,
  checkedItems,
  countItems,
  moveIndex,
  nextCheckedAt,
  nextPosition,
  openItems,
  orderLists,
  reorderLists,
  reorderOpen,
  topListPosition,
  withChecked,
} from '../../src/lib/order';
import type { Item, ShoppingList } from '../../src/lib/types';

function item(id: string, position: number, checked = false, checkedAt: number | null = null): Item {
  return { id, listId: 'l', name: id, quantity: '', checked, position, checkedAt, createdAt: 0, updatedAt: 0 };
}

describe('openItems / checkedItems', () => {
  const items = [item('c', 2), item('a', 0), item('x', 1, true, 50), item('y', 3, true, 90), item('b', 4)];

  it('lists open items by position', () => {
    expect(openItems(items).map((i) => i.id)).toEqual(['a', 'c', 'b']);
  });

  it('lists checked items with the most recently checked first', () => {
    expect(checkedItems(items).map((i) => i.id)).toEqual(['y', 'x']);
  });

  it('does not mutate the input', () => {
    const copy = [...items];
    openItems(items);
    checkedItems(items);
    expect(items).toEqual(copy);
  });
});

describe('nextPosition', () => {
  it('starts at 0 for an empty list', () => {
    expect(nextPosition([])).toBe(0);
  });

  it('goes behind open and checked items alike', () => {
    expect(nextPosition([item('a', 0), item('b', 7, true, 1), item('c', 3)])).toBe(8);
  });
});

describe('withChecked', () => {
  it('checks an item without touching its position', () => {
    expect(withChecked(item('a', 4), true, 123)).toMatchObject({ checked: true, checkedAt: 123, position: 4, updatedAt: 123 });
  });

  it('returns a reactivated item to its former place among the open items', () => {
    const items = [item('milch', 0), item('brot', 1), item('tomaten', 2)];
    const checked = items.map((i) => (i.id === 'brot' ? withChecked(i, true, 10) : i));
    expect(openItems(checked).map((i) => i.id)).toEqual(['milch', 'tomaten']);
    expect(checkedItems(checked).map((i) => i.id)).toEqual(['brot']);

    const reactivated = checked.map((i) => (i.id === 'brot' ? withChecked(i, false, 20) : i));
    expect(openItems(reactivated).map((i) => i.id)).toEqual(['milch', 'brot', 'tomaten']);
    expect(reactivated.find((i) => i.id === 'brot')).toMatchObject({ checked: false, checkedAt: null });
  });
});

describe('nextCheckedAt', () => {
  it('uses the current time when it is later than every earlier check', () => {
    expect(nextCheckedAt([item('a', 0, true, 50), item('b', 1)], 100)).toBe(100);
  });

  it('puts the most recent check on top even within the same millisecond', () => {
    let items = [item('a', 0), item('b', 1)];
    for (const id of ['a', 'b']) {
      items = items.map((i) => (i.id === id ? withChecked(i, true, nextCheckedAt(items, 1000)) : i));
    }
    expect(checkedItems(items).map((i) => i.id)).toEqual(['b', 'a']);
  });
});

describe('moveIndex', () => {
  const list = ['a', 'b', 'c', 'd'];

  it('moves up, down, to the start and to the end', () => {
    expect(moveIndex(list, 2, 1)).toEqual(['a', 'c', 'b', 'd']);
    expect(moveIndex(list, 1, 2)).toEqual(['a', 'c', 'b', 'd']);
    expect(moveIndex(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveIndex(list, 0, 3)).toEqual(['b', 'c', 'd', 'a']);
  });

  it('clamps the target and ignores an unknown source', () => {
    expect(moveIndex(list, 1, 99)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveIndex(list, 2, -5)).toEqual(['c', 'a', 'b', 'd']);
    expect(moveIndex(list, 7, 0)).toEqual(list);
  });

  it('does not mutate the input', () => {
    moveIndex(list, 0, 3);
    expect(list).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('reorderOpen', () => {
  const ids = (items: Item[]) => openItems(items).map((i) => i.id);
  const positions = (items: Item[]) => [...items].sort((a, b) => a.position - b.position).map((i) => `${i.id}${i.position}`);

  it('renumbers all positions without gaps', () => {
    const items = [item('a', 0), item('b', 4), item('c', 9), item('d', 12)];
    const result = reorderOpen(items, ['c', 'a', 'b', 'd'], 77);
    expect(positions(result)).toEqual(['c0', 'a1', 'b2', 'd3']);
    expect(result.find((i) => i.id === 'c')).toMatchObject({ updatedAt: 77 });
  });

  it.each([
    ['nach oben', ['a', 'c', 'b', 'd']],
    ['nach unten', ['b', 'a', 'c', 'd']],
    ['an den Anfang', ['d', 'a', 'b', 'c']],
    ['an das Ende', ['b', 'c', 'd', 'a']],
  ])('moves an item %s', (_, order) => {
    const items = [item('a', 0), item('b', 1), item('c', 2), item('d', 3)];
    expect(ids(reorderOpen(items, order))).toEqual(order);
  });

  it('keeps unchanged items as the same objects', () => {
    const items = [item('a', 0), item('b', 1), item('c', 2)];
    const result = reorderOpen(items, ['a', 'c', 'b']);
    expect(result.find((i) => i.id === 'a')).toBe(items[0]);
    expect(result.find((i) => i.id === 'b')).not.toBe(items[1]);
  });

  it('keeps checked items with the open item they followed', () => {
    // Milch, (Brot ✓), Tomaten, Käse, (Butter ✓) – checked items at the start stay at the start.
    const items = [
      item('salz', 0, true, 5),
      item('milch', 1),
      item('brot', 2, true, 10),
      item('tomaten', 3),
      item('kaese', 4),
      item('butter', 5, true, 20),
    ];
    const result = reorderOpen(items, ['kaese', 'milch', 'tomaten']);
    expect(positions(result)).toEqual(['salz0', 'kaese1', 'butter2', 'milch3', 'brot4', 'tomaten5']);
    expect(checkedItems(result).map((i) => i.id)).toEqual(['butter', 'brot', 'salz']);

    const reactivated = result.map((i) => (i.id === 'brot' ? withChecked(i, false, 30) : i));
    expect(ids(reactivated)).toEqual(['kaese', 'milch', 'brot', 'tomaten']);
    const butterBack = result.map((i) => (i.id === 'butter' ? withChecked(i, false, 30) : i));
    expect(ids(butterBack)).toEqual(['kaese', 'butter', 'milch', 'tomaten']);
  });

  it('rejects an order that does not match the open items', () => {
    const items = [item('a', 0), item('b', 1), item('x', 2, true, 1)];
    expect(() => reorderOpen(items, ['a'])).toThrow(ReorderError);
    expect(() => reorderOpen(items, ['a', 'a'])).toThrow(ReorderError);
    expect(() => reorderOpen(items, ['a', 'x'])).toThrow(ReorderError);
    expect(() => reorderOpen(items, ['a', 'b', 'x'])).toThrow(ReorderError);
  });

  it('handles an empty list', () => {
    expect(reorderOpen([], [])).toEqual([]);
  });
});

describe('countItems', () => {
  it('counts open and checked items', () => {
    expect(countItems([item('a', 0), item('b', 1, true, 1), item('c', 2)])).toEqual({ open: 2, checked: 1 });
    expect(countItems([])).toEqual({ open: 0, checked: 0 });
  });
});

describe('list order', () => {
  const list = (id: string, position: number | undefined, updatedAt = 0, createdAt = 0) =>
    ({ id, name: id, position, createdAt, updatedAt }) as ShoppingList;

  it('sorts lists by position', () => {
    expect(orderLists([list('b', 1), list('c', 2), list('a', -1)]).map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });

  it('puts lists without position behind, most recently changed first, and renumbers', () => {
    const result = orderLists([list('alt', undefined, 1), list('p', 5), list('neu', undefined, 9)]);
    expect(result.map((l) => `${l.id}:${l.position}`)).toEqual(['p:0', 'neu:1', 'alt:2']);
  });

  it('returns lists that already have positions unchanged', () => {
    const a = list('a', 0);
    expect(orderLists([a])[0]).toBe(a);
  });

  it('places a new list above all others', () => {
    expect(topListPosition([])).toBe(0);
    expect(topListPosition([list('a', 0), list('b', 3)])).toBe(-1);
    expect(topListPosition([list('a', -4), list('b', undefined)])).toBe(-5);
  });

  it('applies a new order with gap-free positions and keeps unchanged lists', () => {
    const a = list('a', 0);
    const b = list('b', 1);
    const c = list('c', 2);
    const result = reorderLists([a, b, c], ['b', 'a', 'c'], 77);
    expect(result.map((l) => `${l.id}:${l.position}`)).toEqual(['b:0', 'a:1', 'c:2']);
    expect(result[0]).toMatchObject({ updatedAt: 77 });
    expect(result[2]).toBe(c);
  });

  it('rejects an order with missing, unknown or duplicate lists', () => {
    const lists = [list('a', 0), list('b', 1)];
    expect(() => reorderLists(lists, ['a'])).toThrow(ReorderError);
    expect(() => reorderLists(lists, ['a', 'a'])).toThrow(ReorderError);
    expect(() => reorderLists(lists, ['a', 'x'])).toThrow(ReorderError);
  });
});
