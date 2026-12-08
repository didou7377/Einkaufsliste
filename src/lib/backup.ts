import type { Id, Item, ShoppingList } from './types';
import { ITEM_QUANTITY_MAX_LENGTH, validateItemName, validateItemQuantity, validateListName } from './validation';

export const BACKUP_FORMAT = 'einkauf-backup';
export const BACKUP_VERSION = 3;
/**
 * Version 1 files have no quantities and are read with empty ones; from version 2 on quantity is required.
 * Versions 1 and 2 have no list positions; their lists are stored in overview order. From version 3 on
 * every list needs a position.
 */
const READABLE_VERSIONS: readonly unknown[] = [1, 2, BACKUP_VERSION];
export const BACKUP_MAX_BYTES = 5 * 1024 * 1024;
/**
 * Local ids are UUIDs. Imported ids are limited to letters, digits and hyphens, so names such as
 * `__proto__` are impossible; words that exist on every object (`constructor`, `toString`, …) are
 * rejected as well, because ids end up as keys in lookups.
 */
const ID_PATTERN = /^[A-Za-z0-9-]{1,100}$/;
const RESERVED_IDS: ReadonlySet<string> = new Set(['prototype', ...Object.getOwnPropertyNames(Object.prototype)]);

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  lists: ShoppingList[];
  items: Item[];
}

export type ImportMode = 'replace' | 'merge';

export type BackupResult = { ok: true; value: BackupFile } | { ok: false; error: string };

export const BACKUP_ERRORS = {
  tooLarge: 'Die Datei ist größer als 5 MB und kann nicht importiert werden.',
  empty: 'Die Datei ist leer.',
  notJson: 'Die Datei ist keine Einkauf-Sicherung (kein gültiges JSON).',
  foreign: 'Die Datei ist keine Einkauf-Sicherung.',
  version: 'Diese Sicherung stammt aus einer neueren oder unbekannten Version von Einkauf.',
} as const;

export function createBackup(lists: ShoppingList[], items: Item[], now: Date = new Date()): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    lists: lists.map(cleanList),
    items: items.map(cleanItem),
  };
}

export function backupFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `einkauf-sicherung-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export function serializeBackup(backup: BackupFile): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

class BackupError extends Error {}

function fail(message: string): never {
  throw new BackupError(`Die Sicherung ist beschädigt: ${message}`);
}

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isId(value: unknown): value is Id {
  return typeof value === 'string' && ID_PATTERN.test(value) && !RESERVED_IDS.has(value);
}

function isPosition(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readList(raw: unknown, label: string, index: number, version: number): ShoppingList {
  if (!isRecord(raw)) fail(`${label} ist kein gültiger Eintrag.`);
  if (!isId(raw.id)) fail(`${label} hat keine gültige Kennung.`);
  if (typeof raw.name !== 'string') fail(`${label} hat keinen Namen.`);
  const name = validateListName(raw.name);
  if (!name.ok) fail(`${label} hat einen ungültigen Namen (1–60 Zeichen).`);
  if (version >= 3 && !isPosition(raw.position)) fail(`${label} hat keine gültige Position.`);
  if (!isTimestamp(raw.createdAt) || !isTimestamp(raw.updatedAt)) fail(`${label} hat ungültige Zeitangaben.`);
  const position = version >= 3 ? (raw.position as number) : index;
  return { id: raw.id, name: name.value, position, createdAt: raw.createdAt, updatedAt: raw.updatedAt };
}

function readQuantity(raw: unknown, label: string): string {
  const quantity = typeof raw === 'string' ? validateItemQuantity(raw) : undefined;
  if (!quantity?.ok) fail(`${label} hat eine ungültige Menge (höchstens ${ITEM_QUANTITY_MAX_LENGTH} Zeichen).`);
  return quantity.value;
}

function readItem(raw: unknown, label: string, listIds: ReadonlySet<Id>, version: number): Item {
  if (!isRecord(raw)) fail(`${label} ist kein gültiger Eintrag.`);
  if (!isId(raw.id)) fail(`${label} hat keine gültige Kennung.`);
  if (!isId(raw.listId) || !listIds.has(raw.listId)) fail(`${label} gehört zu keiner Liste in der Sicherung.`);
  if (typeof raw.name !== 'string') fail(`${label} hat keinen Namen.`);
  const name = validateItemName(raw.name);
  if (!name.ok) fail(`${label} hat einen ungültigen Namen (1–80 Zeichen).`);
  if (raw.quantity === undefined && version !== 1) fail(`${label} hat keine Menge.`);
  const quantity = raw.quantity === undefined ? '' : readQuantity(raw.quantity, label);
  if (typeof raw.checked !== 'boolean') fail(`${label} hat keinen gültigen Status.`);
  if (!isPosition(raw.position)) fail(`${label} hat keine gültige Position.`);
  if (raw.checked ? !isTimestamp(raw.checkedAt) : raw.checkedAt !== null) {
    fail(`${label} hat einen ungültigen Abhak-Zeitpunkt.`);
  }
  if (!isTimestamp(raw.createdAt) || !isTimestamp(raw.updatedAt)) fail(`${label} hat ungültige Zeitangaben.`);
  return {
    id: raw.id,
    listId: raw.listId,
    name: name.value,
    quantity,
    checked: raw.checked,
    position: raw.position,
    checkedAt: raw.checked ? (raw.checkedAt as number) : null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

/** Checks a parsed backup completely and returns clean copies that contain only known fields. */
export function validateBackup(data: unknown): BackupResult {
  try {
    if (!isRecord(data) || data.format !== BACKUP_FORMAT) return { ok: false, error: BACKUP_ERRORS.foreign };
    if (!READABLE_VERSIONS.includes(data.version)) return { ok: false, error: BACKUP_ERRORS.version };
    if (typeof data.exportedAt !== 'string' || Number.isNaN(Date.parse(data.exportedAt))) {
      fail('Das Exportdatum fehlt.');
    }
    if (!Array.isArray(data.lists) || !Array.isArray(data.items)) fail('Listen oder Produkte fehlen.');

    const version = data.version as number;
    const lists = data.lists.map((raw, index) => readList(raw, `Liste ${index + 1}`, index, version));
    const listIds = new Set(lists.map((list) => list.id));
    if (listIds.size !== lists.length) fail('Eine Liste kommt doppelt vor.');

    const items = data.items.map((raw, index) => readItem(raw, `Produkt ${index + 1}`, listIds, version));
    if (new Set(items.map((item) => item.id)).size !== items.length) fail('Ein Produkt kommt doppelt vor.');

    return {
      ok: true,
      value: { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: data.exportedAt, lists, items },
    };
  } catch (error) {
    if (error instanceof BackupError) return { ok: false, error: error.message };
    throw error;
  }
}

export function parseBackup(text: string): BackupResult {
  if (new TextEncoder().encode(text).length > BACKUP_MAX_BYTES) return { ok: false, error: BACKUP_ERRORS.tooLarge };
  if (text.trim() === '') return { ok: false, error: BACKUP_ERRORS.empty };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: BACKUP_ERRORS.notJson };
  }
  return validateBackup(data);
}

export async function readBackupFile(file: Blob): Promise<BackupResult> {
  if (file.size > BACKUP_MAX_BYTES) return { ok: false, error: BACKUP_ERRORS.tooLarge };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: 'Die Datei konnte nicht gelesen werden.' };
  }
  return parseBackup(text);
}

function cleanList(list: ShoppingList): ShoppingList {
  return { id: list.id, name: list.name, position: list.position, createdAt: list.createdAt, updatedAt: list.updatedAt };
}

function cleanItem(item: Item): Item {
  return {
    id: item.id,
    listId: item.listId,
    name: item.name,
    quantity: item.quantity,
    checked: item.checked,
    position: item.position,
    checkedAt: item.checkedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function newer<T extends { updatedAt: number }>(current: T | undefined, incoming: T): boolean {
  return !current || incoming.updatedAt > current.updatedAt;
}

export interface MergeResult {
  lists: ShoppingList[];
  items: Item[];
}

/**
 * Merges a backup into the current data: records are matched by id and the more recently changed
 * version wins, so merging the same backup twice changes nothing. Positions of every list that
 * received items are renumbered without gaps, keeping the combined order.
 *
 * The overview keeps the current order (`current.lists` must be in overview order); lists that exist
 * only in the backup follow at the end in the backup's order. List positions are renumbered without gaps.
 */
export function mergeBackup(current: MergeResult, backup: BackupFile): MergeResult {
  const lists = new Map(current.lists.map((list) => [list.id, list]));
  const incoming = [...backup.lists].sort((a, b) => a.position - b.position);
  for (const list of incoming) if (newer(lists.get(list.id), list)) lists.set(list.id, list);
  const mergedLists = [...lists.values()].map((list, position) =>
    list.position === position ? list : { ...list, position },
  );

  const items = new Map(current.items.map((item) => [item.id, item]));
  const touched = new Set<Id>();
  for (const item of backup.items) {
    const existing = items.get(item.id);
    if (!newer(existing, item)) continue;
    items.set(item.id, item);
    touched.add(item.listId);
    if (existing) touched.add(existing.listId);
  }

  const merged = [...items.values()].filter((item) => lists.has(item.listId));
  const result: Item[] = merged.filter((item) => !touched.has(item.listId));
  for (const listId of touched) {
    const ordered = merged
      .filter((item) => item.listId === listId)
      .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
    ordered.forEach((item, position) => result.push(item.position === position ? item : { ...item, position }));
  }
  return { lists: mergedLists, items: result };
}
