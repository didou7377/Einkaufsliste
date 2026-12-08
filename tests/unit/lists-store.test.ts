import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepository, type Repository } from '../../src/lib/repository';
import { ListsStore, REORDER_ERROR } from '../../src/stores/lists.svelte';

let factory: IDBFactory;
let repo: Repository;

beforeEach(() => {
  factory = new IDBFactory();
  repo = createRepository({ factory });
});

async function storeWith(names: string[], options: ConstructorParameters<typeof ListsStore>[1] = {}) {
  const store = new ListsStore(repo, options);
  await store.load();
  for (const name of [...names].reverse()) await store.create(name);
  return store;
}

const names = (store: ListsStore) => store.lists.map((list) => list.name);

describe('ListsStore order', () => {
  it('shows a new list on top', async () => {
    const store = await storeWith(['B', 'C']);
    await store.create('A');
    expect(names(store)).toEqual(['A', 'B', 'C']);
  });

  it('reorders immediately and saves the order permanently', async () => {
    const store = await storeWith(['A', 'B', 'C']);
    store.reorder(2, 0);
    expect(names(store)).toEqual(['C', 'A', 'B']);
    expect(store.lists.map((list) => list.position)).toEqual([0, 1, 2]);
    await store.settled();

    const reopened = new ListsStore(createRepository({ factory }));
    await reopened.load();
    expect(names(reopened)).toEqual(['C', 'A', 'B']);
  });

  it('ignores moves that change nothing', async () => {
    const store = await storeWith(['A', 'B']);
    const spy = vi.spyOn(repo, 'reorderLists');
    store.reorder(1, 1);
    await store.settled();
    expect(spy).not.toHaveBeenCalled();
  });

  it('keeps the manual order when products or names change', async () => {
    const store = await storeWith(['A', 'B']);
    store.itemsChanged(store.lists[1].id, { open: 1, checked: 0 }, Date.now() + 1000);
    await store.rename(store.lists[1].id, 'B2');
    expect(names(store)).toEqual(['A', 'B2']);
  });

  it('keeps counts per list without inheriting values from object prototypes', async () => {
    const store = await storeWith(['A']);
    expect(store.countsFor('__proto__')).toEqual({ open: 0, checked: 0 });
    expect(store.countsFor('toString')).toEqual({ open: 0, checked: 0 });
    store.itemsChanged('__proto__', { open: 3, checked: 0 }, 0);
    expect(store.countsFor('__proto__')).toEqual({ open: 3, checked: 0 });
    expect(({} as Record<string, unknown>).open).toBeUndefined();
  });

  it('reports a failed save and reloads the stored order', async () => {
    const onerror = vi.fn();
    const store = await storeWith(['A', 'B'], { onerror });
    vi.spyOn(repo, 'reorderLists').mockRejectedValueOnce(new Error('kaputt'));
    store.reorder(0, 1);
    expect(names(store)).toEqual(['B', 'A']);
    await store.settled();
    await vi.waitFor(() => expect(names(store)).toEqual(['A', 'B']));
    expect(onerror).toHaveBeenCalledWith(REORDER_ERROR);
  });
});
