import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepository, type Repository } from '../../src/lib/repository';
import { ItemsStore, SAVE_ERROR } from '../../src/stores/items.svelte';

let repo: Repository;
let listId: string;
let clock: number;

beforeEach(async () => {
  clock = 1_000;
  repo = createRepository({ factory: new IDBFactory(), now: () => clock++ });
  listId = (await repo.createList('Wocheneinkauf')).id;
});

async function loadedStore(onchange = vi.fn()) {
  const store = new ItemsStore(repo, listId, { onchange, now: () => clock++ });
  await store.load();
  return store;
}

const names = (items: { name: string }[]) => items.map((item) => item.name);

describe('ItemsStore', () => {
  it('shows added items immediately at the end of "Offen" and persists them in order', async () => {
    const onchange = vi.fn();
    const store = await loadedStore(onchange);
    expect(store.add('Milch')).toBe(true);
    expect(store.add('Brot')).toBe(true);
    expect(names(store.open)).toEqual(['Milch', 'Brot']);
    expect(onchange).toHaveBeenLastCalledWith({ open: 2, checked: 0 }, expect.any(Number));

    await store.settled();
    const fresh = await loadedStore();
    expect(names(fresh.open)).toEqual(['Milch', 'Brot']);
  });

  it('ignores empty input', async () => {
    const store = await loadedStore();
    expect(store.add('   ')).toBe(false);
    expect(store.items).toEqual([]);
  });

  it('toggles immediately and restores the former position after reactivation', async () => {
    const store = await loadedStore();
    for (const name of ['Milch', 'Brot', 'Tomaten']) store.add(name);
    const brot = store.open[1];

    store.toggle(brot.id);
    expect(names(store.open)).toEqual(['Milch', 'Tomaten']);
    expect(names(store.checked)).toEqual(['Brot']);

    store.toggle(store.open[0].id);
    expect(names(store.checked)).toEqual(['Milch', 'Brot']);

    store.toggle(brot.id);
    expect(names(store.open)).toEqual(['Brot', 'Tomaten']);

    await store.settled();
    const fresh = await loadedStore();
    expect(names(fresh.open)).toEqual(['Brot', 'Tomaten']);
    expect(names(fresh.checked)).toEqual(['Milch']);
  });

  it('keeps a toggle made while the item was still being saved', async () => {
    const store = await loadedStore();
    store.add('Käse');
    store.toggle(store.items[0].id);
    await store.settled();
    expect(store.items[0].checked).toBe(true);
    expect((await repo.getItems(listId))[0].checked).toBe(true);
  });

  it('renames and removes items after the write has committed', async () => {
    const onchange = vi.fn();
    const store = await loadedStore(onchange);
    store.add('Milch');
    store.add('Brot');
    store.add('Kaffee');
    store.toggle(store.open[1].id);
    store.toggle(store.open[1].id);

    await store.edit(store.open[0].id, { name: '2× Milch', quantity: '' });
    expect(names(store.open)).toEqual(['2× Milch']);

    await store.removeChecked();
    expect(store.checked).toEqual([]);
    expect(onchange).toHaveBeenLastCalledWith({ open: 1, checked: 0 }, expect.any(Number));

    await store.remove([store.open[0].id]);
    expect(store.items).toEqual([]);
    expect(await repo.getItems(listId)).toEqual([]);
  });

  it('rejects an invalid rename and keeps the old name', async () => {
    const store = await loadedStore();
    store.add('Milch');
    await expect(store.edit(store.items[0].id, { name: '   ', quantity: '' })).rejects.toThrow();
    expect(store.items[0].name).toBe('Milch');
  });

  it('adds an item with a quantity and saves it with the item', async () => {
    const store = await loadedStore();
    expect(store.add('Milch', '  2  Liter ')).toBe(true);
    expect(store.add('Brot')).toBe(true);
    expect(store.open.map((item) => item.quantity)).toEqual(['2 Liter', '']);
    await store.settled();
    expect((await repo.getItems(listId)).map((item) => [item.name, item.quantity]).sort()).toEqual([
      ['Brot', ''],
      ['Milch', '2 Liter'],
    ]);
  });

  it('ignores an item whose quantity is too long', async () => {
    const store = await loadedStore();
    expect(store.add('Milch', 'x'.repeat(21))).toBe(false);
    expect(store.items).toEqual([]);
  });

  it('edits name and quantity together and keeps status and position', async () => {
    const store = await loadedStore();
    store.add('Milch', '1');
    store.add('Brot');
    store.toggle(store.open[0].id);
    await store.settled();
    const id = store.checked[0].id;

    await store.edit(id, { name: 'Hafermilch', quantity: '3' });
    expect(store.checked[0]).toMatchObject({ id, name: 'Hafermilch', quantity: '3', checked: true, position: 0 });
    await store.edit(id, { name: 'Hafermilch', quantity: '' });
    expect(store.checked[0].quantity).toBe('');
    expect((await repo.getItems(listId)).find((item) => item.id === id)?.quantity).toBe('');
    await expect(store.edit(id, { name: 'Hafermilch', quantity: 'x'.repeat(21) })).rejects.toThrow();
    expect(store.checked[0].quantity).toBe('');
  });

  it('restores a deleted item together with its quantity', async () => {
    const store = await loadedStore();
    store.add('Eier', '10 Stück');
    await store.settled();
    const deleted = await store.remove([store.open[0].id]);
    await store.restore(deleted);
    expect(store.open[0]).toMatchObject({ name: 'Eier', quantity: '10 Stück' });
    expect((await repo.getItems(listId))[0].quantity).toBe('10 Stück');
  });

  it('reorders open items immediately and persists the order', async () => {
    const onchange = vi.fn();
    const store = await loadedStore(onchange);
    for (const name of ['Milch', 'Brot', 'Tomaten', 'Käse']) store.add(name);
    store.toggle(store.open[1].id);

    store.reorder(2, 0);
    expect(names(store.open)).toEqual(['Käse', 'Milch', 'Tomaten']);
    expect(onchange).toHaveBeenLastCalledWith({ open: 3, checked: 1 }, expect.any(Number));

    store.toggle(store.checked[0].id);
    expect(names(store.open)).toEqual(['Käse', 'Milch', 'Brot', 'Tomaten']);

    await store.settled();
    const fresh = await loadedStore();
    expect(names(fresh.open)).toEqual(['Käse', 'Milch', 'Brot', 'Tomaten']);
    expect(store.items.map((i) => i.position).sort()).toEqual(fresh.items.map((i) => i.position).sort());
  });

  it('ignores a move that changes nothing', async () => {
    const store = await loadedStore();
    store.add('Milch');
    await store.settled();
    const spy = vi.spyOn(repo, 'reorderOpenItems');
    store.reorder(0, 0);
    store.reorder(0, 5);
    expect(spy).not.toHaveBeenCalled();
  });

  it('keeps a move made while a new item was still being saved', async () => {
    const store = await loadedStore();
    store.add('Milch');
    store.add('Brot');
    store.reorder(1, 0);
    expect(names(store.open)).toEqual(['Brot', 'Milch']);
    await store.settled();
    expect(names(store.open)).toEqual(['Brot', 'Milch']);
    expect(names((await loadedStore()).open)).toEqual(['Brot', 'Milch']);
  });

  it('reloads from storage and reports when an optimistic write fails', async () => {
    const store = await loadedStore();
    store.add('Milch');
    await store.settled();
    vi.spyOn(repo, 'setChecked').mockRejectedValueOnce(new Error('quota'));

    store.toggle(store.items[0].id);
    expect(store.items[0].checked).toBe(true);
    await store.settled();
    await vi.waitFor(() => expect(store.error).toBe(SAVE_ERROR));
    expect(store.items[0].checked).toBe(false);

    store.dismissError();
    expect(store.error).toBeNull();
  });
});

describe('ItemsStore undo', () => {
  it('restores removed items with their status and position', async () => {
    const onchange = vi.fn();
    const store = await loadedStore(onchange);
    for (const name of ['Milch', 'Brot', 'Käse', 'Kaffee']) store.add(name);
    store.toggle(store.open[1].id);
    store.toggle(store.open[2].id);
    await store.settled();
    const open = names(store.open);
    const checked = names(store.checked);

    const removed = await store.removeChecked();
    expect(names(removed).sort()).toEqual(['Brot', 'Kaffee']);
    expect(store.checked).toEqual([]);

    await store.restore(removed);
    expect(names(store.open)).toEqual(open);
    expect(names(store.checked)).toEqual(checked);
    expect(onchange).toHaveBeenLastCalledWith({ open: 2, checked: 2 }, expect.any(Number));

    const fresh = await loadedStore();
    expect(names(fresh.open)).toEqual(open);
    expect(names(fresh.checked)).toEqual(checked);
  });

  it('puts a single deleted item back at its place', async () => {
    const store = await loadedStore();
    for (const name of ['Milch', 'Brot', 'Käse']) store.add(name);
    await store.settled();
    const removed = await store.remove([store.open[1].id]);
    store.add('Tee');
    await store.restore(removed);
    expect(names(store.open)).toEqual(['Milch', 'Brot', 'Käse', 'Tee']);
  });
});
