import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, INDEX_ITEMS_BY_LIST, STORE_ITEMS, STORE_LISTS, STORE_META, StorageUnavailableError, openDatabase } from '../../src/lib/db';
import { NotFoundError, ValidationError, createRepository, type Repository } from '../../src/lib/repository';
import type { Item } from '../../src/lib/types';

let factory: IDBFactory;
let clock: number;
let repo: Repository;

beforeEach(() => {
  factory = new IDBFactory();
  clock = 1_000;
  repo = createRepository({ factory, now: () => clock++ });
});

describe('database', () => {
  it('creates the stores and the byList index', async () => {
    const db = await openDatabase(factory);
    expect(db.name).toBe(DB_NAME);
    expect([...db.objectStoreNames].sort()).toEqual([STORE_ITEMS, STORE_LISTS, STORE_META].sort());
    const tx = db.transaction(STORE_ITEMS, 'readonly');
    expect([...tx.objectStore(STORE_ITEMS).indexNames]).toEqual([INDEX_ITEMS_BY_LIST]);
    db.close();
  });

  it('reports a missing IndexedDB as StorageUnavailableError', async () => {
    await expect(openDatabase(undefined)).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it('gives up with StorageUnavailableError if open never answers', async () => {
    const silent = { open: () => ({}) } as unknown as IDBFactory;
    await expect(openDatabase(silent, 20)).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it('closes a connection that arrives after the timeout', async () => {
    let request: { onsuccess?: () => void; result?: unknown } = {};
    let closed = false;
    const late = {
      open: () => {
        request = { result: { close: () => (closed = true) } };
        return request;
      },
    } as unknown as IDBFactory;
    await expect(openDatabase(late, 10)).rejects.toBeInstanceOf(StorageUnavailableError);
    request.onsuccess?.();
    expect(closed).toBe(true);
  });

  it('surfaces the error through the repository', async () => {
    const broken = createRepository({
      factory: {
        open() {
          throw new Error('SecurityError');
        },
      } as unknown as IDBFactory,
    });
    await expect(broken.getLists()).rejects.toBeInstanceOf(StorageUnavailableError);
  });
});

describe('lists', () => {
  it('starts empty', async () => {
    expect(await repo.getLists()).toEqual([]);
  });

  it('creates a list with a trimmed name and timestamps', async () => {
    const list = await repo.createList('  Wocheneinkauf  ');
    expect(list).toMatchObject({ name: 'Wocheneinkauf', createdAt: 1_000, updatedAt: 1_000 });
    expect(list.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await repo.getList(list.id)).toEqual(list);
  });

  it('rejects invalid names without writing', async () => {
    await expect(repo.createList('   ')).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.createList('x'.repeat(61))).rejects.toBeInstanceOf(ValidationError);
    expect(await repo.getLists()).toEqual([]);
  });

  it('puts a new list on top and keeps the order when a list is renamed', async () => {
    const a = await repo.createList('A');
    const b = await repo.createList('B');
    const c = await repo.createList('C');
    expect((await repo.getLists()).map((l) => l.id)).toEqual([c.id, b.id, a.id]);

    await repo.renameList(a.id, 'A2');
    expect((await repo.getLists()).map((l) => l.name)).toEqual(['C', 'B', 'A2']);
  });

  it('saves a manual order of the lists with gap-free positions', async () => {
    const a = await repo.createList('A');
    const b = await repo.createList('B');
    const c = await repo.createList('C');
    const result = await repo.reorderLists([a.id, c.id, b.id]);
    expect(result.map((l) => [l.name, l.position])).toEqual([
      ['A', 0],
      ['C', 1],
      ['B', 2],
    ]);
    const other = createRepository({ factory });
    expect((await other.getLists()).map((l) => l.name)).toEqual(['A', 'C', 'B']);

    await repo.createList('D');
    expect((await repo.getLists()).map((l) => l.name)).toEqual(['D', 'A', 'C', 'B']);
  });

  it('rejects a list order that does not match without writing', async () => {
    const a = await repo.createList('A');
    const b = await repo.createList('B');
    const before = await repo.getLists();
    await expect(repo.reorderLists([a.id])).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.reorderLists([a.id, a.id])).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.reorderLists([a.id, b.id, 'fehlt'])).rejects.toBeInstanceOf(ValidationError);
    expect(await repo.getLists()).toEqual(before);
  });

  it('gives lists saved before manual ordering positions in the former order, once', async () => {
    const db = await openDatabase(factory);
    const seed = db.transaction(STORE_LISTS, 'readwrite');
    seed.objectStore(STORE_LISTS).put({ id: 'alt', name: 'Alt', createdAt: 1, updatedAt: 1 });
    seed.objectStore(STORE_LISTS).put({ id: 'neu', name: 'Neu', createdAt: 2, updatedAt: 50 });
    seed.objectStore(STORE_LISTS).put({ id: 'mitte', name: 'Mitte', createdAt: 3, updatedAt: 20 });
    await new Promise((resolve) => (seed.oncomplete = resolve));
    db.close();

    const lists = await repo.getLists();
    expect(lists.map((l) => `${l.id}:${l.position}`)).toEqual(['neu:0', 'mitte:1', 'alt:2']);
    expect(await repo.getList('alt')).toMatchObject({ position: 2, updatedAt: 1 });

    const created = await repo.createList('Ganz neu');
    expect((await repo.getLists()).map((l) => l.id)).toEqual([created.id, 'neu', 'mitte', 'alt']);
  });

  it('renames a list and updates updatedAt', async () => {
    const list = await repo.createList('Alt');
    const renamed = await repo.renameList(list.id, ' Neu ');
    expect(renamed).toMatchObject({ id: list.id, name: 'Neu', createdAt: list.createdAt });
    expect(renamed.updatedAt).toBeGreaterThan(list.updatedAt);
    expect(await repo.getList(list.id)).toEqual(renamed);
  });

  it('rejects renaming to an invalid name and keeps the old one', async () => {
    const list = await repo.createList('Bleibt');
    await expect(repo.renameList(list.id, '')).rejects.toBeInstanceOf(ValidationError);
    expect((await repo.getList(list.id))?.name).toBe('Bleibt');
  });

  it('reports renaming an unknown list', async () => {
    await expect(repo.renameList('fehlt', 'Name')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deletes a list together with its items in one transaction', async () => {
    const keep = await repo.createList('Behalten');
    const drop = await repo.createList('Löschen');

    const db = await openDatabase(factory);
    const item = (listId: string, id: string): Item => ({
      id,
      listId,
      name: id,
      quantity: '',
      checked: false,
      position: 0,
      checkedAt: null,
      createdAt: 0,
      updatedAt: 0,
    });
    const seed = db.transaction(STORE_ITEMS, 'readwrite');
    seed.objectStore(STORE_ITEMS).put(item(drop.id, 'i1'));
    seed.objectStore(STORE_ITEMS).put(item(drop.id, 'i2'));
    seed.objectStore(STORE_ITEMS).put(item(keep.id, 'i3'));
    await new Promise((resolve) => (seed.oncomplete = resolve));

    await repo.deleteList(drop.id);

    expect((await repo.getLists()).map((l) => l.id)).toEqual([keep.id]);
    const remaining = await new Promise<Item[]>((resolve) => {
      const request = db.transaction(STORE_ITEMS).objectStore(STORE_ITEMS).getAll();
      request.onsuccess = () => resolve(request.result as Item[]);
    });
    expect(remaining.map((i) => i.id)).toEqual(['i3']);
    db.close();
  });

  it('persists across repository instances', async () => {
    const list = await repo.createList('Dauerhaft');
    const other = createRepository({ factory });
    expect(await other.getLists()).toEqual([list]);
  });
});

describe('items', () => {
  it('adds items at the end with a trimmed name and touches the list', async () => {
    const list = await repo.createList('Wocheneinkauf');
    const milch = await repo.addItem(list.id, '  Milch ');
    const brot = await repo.addItem(list.id, 'Brot');
    expect(milch).toMatchObject({ listId: list.id, name: 'Milch', checked: false, checkedAt: null, position: 0 });
    expect(brot.position).toBe(1);
    expect((await repo.getList(list.id))?.updatedAt).toBe(brot.updatedAt);
    expect((await repo.getItems(list.id)).map((i) => i.name).sort()).toEqual(['Brot', 'Milch']);
  });

  it('uses a given id', async () => {
    const list = await repo.createList('L');
    const item = await repo.addItem(list.id, 'Käse', { id: 'fixed-id' });
    expect(item.id).toBe('fixed-id');
  });

  it('saves an optional, trimmed quantity with the item', async () => {
    const list = await repo.createList('L');
    const eier = await repo.addItem(list.id, 'Eier', { quantity: ' 10  Stück ' });
    const brot = await repo.addItem(list.id, 'Brot');
    expect(eier.quantity).toBe('10 Stück');
    expect(brot.quantity).toBe('');
    await expect(repo.addItem(list.id, 'Milch', { quantity: 'x'.repeat(21) })).rejects.toBeInstanceOf(ValidationError);
    const saved = await repo.getItems(list.id);
    expect(saved.map((i) => [i.name, i.quantity]).sort()).toEqual([
      ['Brot', ''],
      ['Eier', '10 Stück'],
    ]);
  });

  it('edits name and quantity of an item', async () => {
    const list = await repo.createList('L');
    const item = await repo.addItem(list.id, 'Milch');
    const edited = await repo.editItem(item.id, { name: ' Hafermilch ', quantity: ' 2 l ' });
    expect(edited).toMatchObject({ id: item.id, name: 'Hafermilch', quantity: '2 l', position: item.position });
    expect(edited.updatedAt).toBeGreaterThan(item.updatedAt);
    expect((await repo.getItems(list.id))[0]).toEqual(edited);
    expect((await repo.editItem(item.id, { name: 'Hafermilch', quantity: '' })).quantity).toBe('');
    await expect(repo.editItem(item.id, { name: '', quantity: '1' })).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.editItem(item.id, { name: 'X', quantity: 'x'.repeat(21) })).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.editItem('fehlt', { name: 'X', quantity: '' })).rejects.toBeInstanceOf(NotFoundError);
    expect((await repo.getItems(list.id))[0]).toMatchObject({ name: 'Hafermilch', quantity: '' });
  });

  it('reads items saved before quantities existed with an empty quantity', async () => {
    const list = await repo.createList('L');
    const db = await openDatabase(factory);
    const legacy = { id: 'alt', listId: list.id, name: 'Salz', checked: false, position: 0, checkedAt: null, createdAt: 1, updatedAt: 1 };
    const seed = db.transaction(STORE_ITEMS, 'readwrite');
    seed.objectStore(STORE_ITEMS).put(legacy);
    await new Promise((resolve) => (seed.oncomplete = resolve));
    db.close();

    expect((await repo.getItems(list.id))[0]).toEqual({ ...legacy, quantity: '' });
    expect((await repo.exportAll()).items[0].quantity).toBe('');
    expect((await repo.editItem('alt', { name: 'Salz', quantity: '1 Packung' })).quantity).toBe('1 Packung');
    const deleted = await repo.deleteItems(['alt']);
    expect(deleted[0].quantity).toBe('1 Packung');
  });

  it('rejects empty and too long names and unknown lists without writing', async () => {
    const list = await repo.createList('L');
    await expect(repo.addItem(list.id, '   ')).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.addItem(list.id, 'x'.repeat(81))).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.addItem('fehlt', 'Milch')).rejects.toBeInstanceOf(NotFoundError);
    expect(await repo.getItems(list.id)).toEqual([]);
    expect(await repo.getItemCounts()).toEqual(new Map());
  });

  it('places new items behind checked ones as well', async () => {
    const list = await repo.createList('L');
    const a = await repo.addItem(list.id, 'A');
    await repo.addItem(list.id, 'B');
    await repo.setChecked(a.id, true);
    expect((await repo.addItem(list.id, 'C')).position).toBe(2);
  });

  it('checks and reactivates an item, keeping its position', async () => {
    const list = await repo.createList('L');
    const item = await repo.addItem(list.id, 'Brot');
    const checked = await repo.setChecked(item.id, true);
    expect(checked).toMatchObject({ checked: true, position: item.position });
    expect(checked.checkedAt).toBeGreaterThan(item.createdAt);
    expect((await repo.getList(list.id))?.updatedAt).toBe(checked.updatedAt);

    const reactivated = await repo.setChecked(item.id, false);
    expect(reactivated).toMatchObject({ checked: false, checkedAt: null, position: item.position });
    expect((await repo.getItems(list.id))[0]).toEqual(reactivated);
  });

  it('renames an item', async () => {
    const list = await repo.createList('L');
    const item = await repo.addItem(list.id, 'Milch');
    const renamed = await repo.renameItem(item.id, ' 2× Milch ');
    expect(renamed).toMatchObject({ id: item.id, name: '2× Milch', position: item.position });
    await expect(repo.renameItem(item.id, '')).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.renameItem('fehlt', 'X')).rejects.toBeInstanceOf(NotFoundError);
    expect((await repo.getItems(list.id))[0].name).toBe('2× Milch');
  });

  it('deletes items, returns them and touches their list', async () => {
    const list = await repo.createList('L');
    const a = await repo.addItem(list.id, 'A');
    const b = await repo.addItem(list.id, 'B');
    const c = await repo.addItem(list.id, 'C');
    const deleted = await repo.deleteItems([a.id, c.id, 'fehlt']);
    expect(deleted.map((i) => i.id)).toEqual([a.id, c.id]);
    expect((await repo.getItems(list.id)).map((i) => i.id)).toEqual([b.id]);
    expect((await repo.getList(list.id))!.updatedAt).toBeGreaterThan(c.updatedAt);
  });

  it('counts open and checked items per list', async () => {
    const one = await repo.createList('Eins');
    const two = await repo.createList('Zwei');
    await repo.createList('Leer');
    const a = await repo.addItem(one.id, 'A');
    await repo.addItem(one.id, 'B');
    await repo.addItem(one.id, 'C');
    const d = await repo.addItem(two.id, 'D');
    await repo.setChecked(a.id, true);
    await repo.setChecked(d.id, true);
    expect(await repo.getItemCounts()).toEqual(
      new Map([
        [one.id, { open: 2, checked: 1 }],
        [two.id, { open: 0, checked: 1 }],
      ]),
    );
  });

  it('counts items stored under reserved object keys without touching object prototypes', async () => {
    const db = await openDatabase(factory);
    const seed = db.transaction(STORE_ITEMS, 'readwrite');
    const stored = { name: 'X', quantity: '', position: 0, checkedAt: null, createdAt: 1, updatedAt: 1 };
    seed.objectStore(STORE_ITEMS).put({ ...stored, id: 'a', listId: '__proto__', checked: false });
    seed.objectStore(STORE_ITEMS).put({ ...stored, id: 'b', listId: 'constructor', checked: true, checkedAt: 1 });
    await new Promise((resolve) => (seed.oncomplete = resolve));
    db.close();

    const counts = await repo.getItemCounts();
    expect(counts.get('__proto__')).toEqual({ open: 1, checked: 0 });
    expect(counts.get('constructor')).toEqual({ open: 0, checked: 1 });
    expect(({} as Record<string, unknown>).open).toBeUndefined();
    expect(({} as Record<string, unknown>).checked).toBeUndefined();
  });

  it('an item change updates the list but keeps the manual order of the overview', async () => {
    const older = await repo.createList('Älter');
    const newer = await repo.createList('Neuer');
    const item = await repo.addItem(older.id, 'Milch');
    const lists = await repo.getLists();
    expect(lists.map((l) => l.id)).toEqual([newer.id, older.id]);
    expect(lists[1].updatedAt).toBe(item.updatedAt);
  });

  it('orders checks within the same millisecond by when they happened', async () => {
    const frozen = createRepository({ factory, now: () => 5_000 });
    const list = await frozen.createList('L');
    const a = await frozen.addItem(list.id, 'A');
    const b = await frozen.addItem(list.id, 'B');
    const checkedA = await frozen.setChecked(a.id, true);
    const checkedB = await frozen.setChecked(b.id, true);
    expect(checkedB.checkedAt).toBeGreaterThan(checkedA.checkedAt!);
  });
});

describe('reorderOpenItems', () => {
  async function listWith(names: string[]) {
    const list = await repo.createList('L');
    const items: Item[] = [];
    for (const name of names) items.push(await repo.addItem(list.id, name));
    return { list, items };
  }

  const openNames = async (listId: string) =>
    (await repo.getItems(listId))
      .filter((i) => !i.checked)
      .sort((a, b) => a.position - b.position)
      .map((i) => i.name);

  it('saves the new order with gap-free positions and touches the list', async () => {
    const { list, items } = await listWith(['Milch', 'Brot', 'Tomaten']);
    const [milch, brot, tomaten] = items;
    const result = await repo.reorderOpenItems(list.id, [tomaten.id, milch.id, brot.id]);
    expect(result.map((i) => [i.name, i.position])).toEqual([
      ['Tomaten', 0],
      ['Milch', 1],
      ['Brot', 2],
    ]);
    expect(await openNames(list.id)).toEqual(['Tomaten', 'Milch', 'Brot']);
    expect((await repo.getList(list.id))!.updatedAt).toBeGreaterThan(tomaten.updatedAt);

    const other = createRepository({ factory });
    expect((await other.getItems(list.id)).sort((a, b) => a.position - b.position).map((i) => i.name)).toEqual([
      'Tomaten',
      'Milch',
      'Brot',
    ]);
  });

  it('keeps checked items next to their neighbour so reactivation stays consistent', async () => {
    const { list, items } = await listWith(['Milch', 'Brot', 'Tomaten', 'Käse']);
    const [milch, brot, tomaten, kaese] = items;
    await repo.setChecked(brot.id, true);
    await repo.reorderOpenItems(list.id, [kaese.id, milch.id, tomaten.id]);
    await repo.setChecked(brot.id, false);
    expect(await openNames(list.id)).toEqual(['Käse', 'Milch', 'Brot', 'Tomaten']);
    const positions = (await repo.getItems(list.id)).map((i) => i.position).sort();
    expect(positions).toEqual([0, 1, 2, 3]);
  });

  it('rejects an order that does not match and unknown lists without writing', async () => {
    const { list, items } = await listWith(['A', 'B']);
    await repo.setChecked(items[1].id, true);
    const before = await repo.getItems(list.id);
    await expect(repo.reorderOpenItems(list.id, [items[1].id, items[0].id])).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.reorderOpenItems(list.id, [])).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.reorderOpenItems('fehlt', [])).rejects.toBeInstanceOf(NotFoundError);
    expect(await repo.getItems(list.id)).toEqual(before);
  });
});

describe('undo of deletions', () => {
  it('restores deleted items exactly, including status and order', async () => {
    const list = await repo.createList('L');
    const milch = await repo.addItem(list.id, 'Milch');
    const brot = await repo.addItem(list.id, 'Brot');
    await repo.addItem(list.id, 'Käse');
    await repo.setChecked(brot.id, true);
    const before = await repo.getItems(list.id);

    const deleted = await repo.deleteItems([milch.id, brot.id]);
    await repo.restoreItems(deleted);
    expect(await repo.getItems(list.id)).toEqual(before);
  });

  it('refuses to restore into a deleted list', async () => {
    const list = await repo.createList('L');
    const deleted = await repo.deleteItems([(await repo.addItem(list.id, 'Milch')).id]);
    await repo.deleteList(list.id);
    await expect(repo.restoreItems(deleted)).rejects.toBeInstanceOf(NotFoundError);
    expect(await repo.getItemCounts()).toEqual(new Map());
  });
});

describe('backup', () => {
  async function seed(target: Repository) {
    const list = await target.createList('Wocheneinkauf');
    for (const name of ['Milch', 'Brot', 'Tomaten']) await target.addItem(list.id, name);
    const items = await target.getItems(list.id);
    await target.setChecked(items[1].id, true);
    await target.reorderOpenItems(list.id, [items[2].id, items[0].id]);
    await target.createList('Drogerie');
    return list;
  }

  it('export and import keep a manual list order', async () => {
    const a = await repo.createList('A');
    const b = await repo.createList('B');
    const c = await repo.createList('C');
    await repo.reorderLists([b.id, a.id, c.id]);
    const file = await repo.exportAll();
    expect(file.lists.map((l) => [l.name, l.position])).toEqual([
      ['B', 0],
      ['A', 1],
      ['C', 2],
    ]);

    const empty = createRepository({ factory: new IDBFactory() });
    await empty.importAll(file, 'replace');
    expect((await empty.getLists()).map((l) => l.name)).toEqual(['B', 'A', 'C']);
  });

  it('export and "replace" import on an empty profile restore everything', async () => {
    const list = await seed(repo);
    const file = await repo.exportAll();
    expect(file.lists.map((l) => l.name)).toEqual(['Drogerie', 'Wocheneinkauf']);

    const empty = createRepository({ factory: new IDBFactory() });
    await empty.importAll(file, 'replace');
    expect(await empty.getLists()).toEqual(await repo.getLists());
    expect(await empty.getItems(list.id)).toEqual(await repo.getItems(list.id));
  });

  it('export and import keep the quantities', async () => {
    const list = await repo.createList('Wocheneinkauf');
    await repo.addItem(list.id, 'Eier', { quantity: '10' });
    await repo.addItem(list.id, 'Mehl', { quantity: '1 kg' });
    await repo.addItem(list.id, 'Salz');
    const file = await repo.exportAll();
    expect(file.items.map((i) => i.quantity).sort()).toEqual(['', '1 kg', '10']);

    const empty = createRepository({ factory: new IDBFactory() });
    await empty.importAll(file, 'replace');
    expect(await empty.getItems(list.id)).toEqual(await repo.getItems(list.id));
  });

  it('"replace" removes the current lists but keeps settings', async () => {
    const file = await repo.exportAll();
    await seed(repo);
    await repo.setMeta('installHintDismissed', true);
    await repo.importAll(file, 'replace');
    expect(await repo.getLists()).toEqual([]);
    expect(await repo.getItemCounts()).toEqual(new Map());
    expect(await repo.getMeta('installHintDismissed')).toBe(true);
  });

  it('"merge" keeps current lists and adds the backup', async () => {
    const other = createRepository({ factory: new IDBFactory() });
    const foreign = await other.createList('Grillabend');
    await other.addItem(foreign.id, 'Kohle');
    const file = await other.exportAll();

    await seed(repo);
    await repo.importAll(file, 'merge');
    expect((await repo.getLists()).map((l) => l.name)).toEqual(['Drogerie', 'Wocheneinkauf', 'Grillabend']);
    expect((await repo.getItems(foreign.id)).map((i) => i.name)).toEqual(['Kohle']);
  });

  it('a failing import leaves the existing data untouched', async () => {
    const list = await seed(repo);
    const before = { lists: await repo.getLists(), items: await repo.getItems(list.id) };
    const file = await repo.exportAll();
    // An id IndexedDB cannot store makes the write fail after the stores were cleared.
    const broken = { ...file, items: [...file.items, { ...file.items[0], id: null as unknown as string }] };
    await expect(repo.importAll(broken, 'replace')).rejects.toBeDefined();
    expect(await repo.getLists()).toEqual(before.lists);
    expect(await repo.getItems(list.id)).toEqual(before.items);
  });
});
