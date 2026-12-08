import { describe, expect, it } from 'vitest';
import {
  BACKUP_ERRORS,
  BACKUP_MAX_BYTES,
  backupFileName,
  createBackup,
  mergeBackup,
  parseBackup,
  readBackupFile,
  serializeBackup,
  validateBackup,
  type BackupFile,
} from '../../src/lib/backup';
import type { Item, ShoppingList } from '../../src/lib/types';

const list = (id: string, name = id, updatedAt = 10, position = 0): ShoppingList => ({
  id,
  name,
  position,
  createdAt: 1,
  updatedAt,
});

const item = (id: string, listId: string, position: number, extra: Partial<Item> = {}): Item => ({
  id,
  listId,
  name: id,
  quantity: '',
  checked: false,
  position,
  checkedAt: null,
  createdAt: position,
  updatedAt: 10,
  ...extra,
});

function backup(lists: ShoppingList[], items: Item[]): BackupFile {
  return createBackup(lists, items, new Date('2026-11-20T12:00:00.000Z'));
}

const sample = () =>
  backup(
    [list('a', 'Wocheneinkauf', 10, 0), list('b', 'Drogerie', 10, 1)],
    [item('1', 'a', 0), item('2', 'a', 1, { checked: true, checkedAt: 50 }), item('3', 'b', 0)],
  );

type Raw = Record<string, unknown> & { lists: Record<string, unknown>[]; items: Record<string, unknown>[] };

function withChange(change: (data: Raw) => unknown): string {
  const data = JSON.parse(serializeBackup(sample()));
  change(data);
  return JSON.stringify(data);
}

describe('createBackup / serializeBackup', () => {
  it('writes format, version and export date and round-trips through parseBackup', () => {
    const file = sample();
    expect(file.format).toBe('einkauf-backup');
    expect(file.version).toBe(3);
    expect(file.exportedAt).toBe('2026-11-20T12:00:00.000Z');
    const parsed = parseBackup(serializeBackup(file));
    expect(parsed).toEqual({ ok: true, value: file });
  });

  it('keeps only known fields', () => {
    const extra = { ...list('a'), secret: 1 } as ShoppingList;
    expect(Object.keys(backup([extra], []).lists[0])).toEqual(['id', 'name', 'position', 'createdAt', 'updatedAt']);
  });

  it('names the file after the local date', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('einkauf-sicherung-2026-01-05.json');
  });
});

describe('parseBackup', () => {
  it('rejects empty, non-JSON and foreign files with a clear message', () => {
    expect(parseBackup('')).toEqual({ ok: false, error: BACKUP_ERRORS.empty });
    expect(parseBackup('{kaputt')).toEqual({ ok: false, error: BACKUP_ERRORS.notJson });
    expect(parseBackup('[1,2]')).toEqual({ ok: false, error: BACKUP_ERRORS.foreign });
    expect(parseBackup('{"name":"package"}')).toEqual({ ok: false, error: BACKUP_ERRORS.foreign });
    expect(parseBackup(withChange((d) => (d.version = 4)))).toEqual({ ok: false, error: BACKUP_ERRORS.version });
  });

  it('rejects files larger than 5 MB', async () => {
    const big = 'x'.repeat(BACKUP_MAX_BYTES + 1);
    expect(parseBackup(big)).toEqual({ ok: false, error: BACKUP_ERRORS.tooLarge });
    expect(await readBackupFile(new Blob([big]))).toEqual({ ok: false, error: BACKUP_ERRORS.tooLarge });
  });

  it.each([
    ['missing lists', (d: Raw) => Reflect.deleteProperty(d, 'lists'), 'Listen oder Produkte fehlen'],
    ['missing export date', (d: Raw) => (d.exportedAt = 5), 'Exportdatum'],
    ['list without id', (d: Raw) => (d.lists[0].id = ''), 'Liste 1 hat keine gültige Kennung'],
    ['list name too long', (d: Raw) => (d.lists[1].name = 'x'.repeat(61)), 'Liste 2 hat einen ungültigen Namen'],
    ['blank list name', (d: Raw) => (d.lists[0].name = '   '), 'Liste 1 hat einen ungültigen Namen'],
    ['list timestamp as text', (d: Raw) => (d.lists[0].updatedAt = '10'), 'Liste 1 hat ungültige Zeitangaben'],
    ['duplicate list', (d: Raw) => (d.lists[1].id = 'a'), 'Eine Liste kommt doppelt vor'],
    ['version 3 list without position', (d: Raw) => delete d.lists[1].position, 'Liste 2 hat keine gültige Position'],
    ['list position as text', (d: Raw) => (d.lists[0].position = '1'), 'Liste 1 hat keine gültige Position'],
    ['item of unknown list', (d: Raw) => (d.items[2].listId = 'zzz'), 'Produkt 3 gehört zu keiner Liste'],
    ['item name too long', (d: Raw) => (d.items[0].name = 'x'.repeat(81)), 'Produkt 1 hat einen ungültigen Namen'],
    ['item status as text', (d: Raw) => (d.items[0].checked = 'ja'), 'Produkt 1 hat keinen gültigen Status'],
    ['item position missing', (d: Raw) => delete d.items[0].position, 'Produkt 1 hat keine gültige Position'],
    ['checked item without time', (d: Raw) => (d.items[1].checkedAt = null), 'Produkt 2 hat einen ungültigen Abhak'],
    ['open item with time', (d: Raw) => (d.items[0].checkedAt = 5), 'Produkt 1 hat einen ungültigen Abhak'],
    ['quantity too long', (d: Raw) => (d.items[0].quantity = 'x'.repeat(21)), 'Produkt 1 hat eine ungültige Menge'],
    ['quantity as number', (d: Raw) => (d.items[1].quantity = 2), 'Produkt 2 hat eine ungültige Menge'],
    ['quantity as null', (d: Raw) => (d.items[2].quantity = null), 'Produkt 3 hat eine ungültige Menge'],
    ['version 3 item without quantity', (d: Raw) => delete d.items[1].quantity, 'Produkt 2 hat keine Menge'],
    [
      'version 2 item without quantity',
      (d: Raw) => {
        d.version = 2;
        delete d.items[1].quantity;
      },
      'Produkt 2 hat keine Menge',
    ],
    ['duplicate item', (d: Raw) => (d.items[1].id = '1'), 'Ein Produkt kommt doppelt vor'],
    ['item is no object', (d: Raw) => ((d.items as unknown[])[0] = 'Milch'), 'Produkt 1 ist kein gültiger Eintrag'],
  ])('rejects a backup with %s', (_name, change, message) => {
    const result = parseBackup(withChange(change));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Die Sicherung ist beschädigt');
      expect(result.error).toContain(message);
    }
  });

  it.each(['__proto__', 'prototype', 'constructor', 'toString', 'hasOwnProperty', 'a b', 'ä', 'x'.repeat(101)])(
    'rejects the id %j for lists and products without touching object prototypes',
    (id) => {
      const asList = parseBackup(
        withChange((d) => {
          d.lists[0].id = id;
          d.items[0].listId = id;
          d.items[1].listId = id;
        }),
      );
      expect(asList).toEqual({ ok: false, error: expect.stringContaining('Liste 1 hat keine gültige Kennung') });

      expect(parseBackup(withChange((d) => (d.items[0].id = id)))).toEqual({
        ok: false,
        error: expect.stringContaining('Produkt 1 hat keine gültige Kennung'),
      });
      expect(parseBackup(withChange((d) => (d.items[0].listId = id)))).toEqual({
        ok: false,
        error: expect.stringContaining('Produkt 1 gehört zu keiner Liste'),
      });
      expect(({} as Record<string, unknown>).open).toBeUndefined();
    },
  );

  it('accepts locally created UUIDs and short ids of older files', () => {
    const uuid = '3f2b8c1e-9d4a-4e6b-8f1c-2a7d5e9b0c34';
    const result = parseBackup(serializeBackup(backup([list(uuid), list('Liste-2', 'B', 10, 1)], [item('x1', uuid, 0)])));
    expect(result.ok && result.value.items[0].listId).toBe(uuid);
  });

  it('normalises names and drops unknown fields', () => {
    const text = withChange((d: Raw) => {
      d.lists[0].name = '  Wochen   einkauf ';
      d.items[0].extra = 'x';
    }).replace('"listId"', '"__proto__":{"polluted":true},"listId"');
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.lists[0].name).toBe('Wochen einkauf');
    expect(Object.keys(result.value.items[0])).not.toContain('extra');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes and reads quantities', () => {
    const file = backup([list('a')], [item('1', 'a', 0, { quantity: '500 g' }), item('2', 'a', 1)]);
    expect(file.items.map((i) => i.quantity)).toEqual(['500 g', '']);
    const text = serializeBackup(file).replace('"500 g"', '"  500   g "');
    const result = parseBackup(text);
    expect(result.ok && result.value.items.map((i) => i.quantity)).toEqual(['500 g', '']);
  });

  it('reads version 1 backups without quantities and converts them to the current version', () => {
    const text = withChange((d) => {
      d.version = 1;
      for (const entry of d.items) delete entry.quantity;
      for (const entry of d.lists) delete entry.position;
    });
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.version).toBe(3);
    expect(result.value.items.map((i) => i.quantity)).toEqual(['', '', '']);
    expect(result.value.lists.map((l) => l.position)).toEqual([0, 1]);
  });

  it('reads version 2 backups without list positions in file order', () => {
    const text = withChange((d) => {
      d.version = 2;
      d.lists.reverse();
      for (const entry of d.lists) delete entry.position;
    });
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.lists.map((l) => `${l.id}:${l.position}`)).toEqual(['b:0', 'a:1']);
  });

  it('keeps the list order of version 3 backups', () => {
    const file = backup([list('a', 'A', 10, 1), list('b', 'B', 10, 0)], []);
    const result = parseBackup(serializeBackup(file));
    expect(result.ok && result.value.lists.map((l) => `${l.id}:${l.position}`)).toEqual(['a:1', 'b:0']);
  });

  it('accepts an empty backup', () => {
    expect(validateBackup(backup([], []))).toMatchObject({ ok: true });
  });
});

describe('mergeBackup', () => {
  it('adds unknown records and keeps the newer version of known ones', () => {
    const current = { lists: [list('a', 'Lokal', 20)], items: [item('1', 'a', 0, { name: 'Lokal', updatedAt: 20 })] };
    const incoming = backup(
      [list('a', 'Alt', 5), list('b', 'Neu')],
      [item('1', 'a', 0, { name: 'Alt', updatedAt: 5 }), item('2', 'a', 1), item('3', 'b', 0)],
    );
    const merged = mergeBackup(current, incoming);
    expect(merged.lists.map((l) => l.name).sort()).toEqual(['Lokal', 'Neu']);
    const byId = Object.fromEntries(merged.items.map((i) => [i.id, i]));
    expect(byId['1'].name).toBe('Lokal');
    expect(Object.keys(byId).sort()).toEqual(['1', '2', '3']);
  });

  it('renumbers positions of lists that received items without gaps', () => {
    const current = { lists: [list('a')], items: [item('x', 'a', 0), item('y', 'a', 1)] };
    const incoming = backup([list('a', 'a', 1)], [item('n', 'a', 1, { createdAt: 99 })]);
    const merged = mergeBackup(current, incoming);
    const order = merged.items.sort((p, q) => p.position - q.position).map((i) => `${i.id}:${i.position}`);
    expect(order).toEqual(['x:0', 'y:1', 'n:2']);
  });

  it('keeps the current list order and appends lists that exist only in the backup', () => {
    const current = { lists: [list('b', 'B', 10, 0), list('a', 'A', 10, 1)], items: [] };
    const incoming = backup([list('n2', 'N2', 10, 1), list('a', 'A neu', 99, 0), list('n1', 'N1', 10, 0)], []);
    const merged = mergeBackup(current, incoming);
    expect(merged.lists.map((l) => `${l.name}:${l.position}`)).toEqual(['B:0', 'A neu:1', 'N1:2', 'N2:3']);
  });

  it('is idempotent', () => {
    const file = sample();
    const once = mergeBackup({ lists: [], items: [] }, file);
    const twice = mergeBackup(once, file);
    expect(twice).toEqual(once);
  });
});
