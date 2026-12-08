import { expect, type Page } from '@playwright/test';

export async function openApp(page: Page, hash = '#/') {
  await page.goto(`./${hash}`);
  await expect(page.locator('[data-testid="overview"], [data-testid="list-detail"]')).toBeVisible();
}

export async function createList(page: Page, name: string) {
  await page.getByRole('button', { name: 'Neue Liste' }).click();
  const sheet = page.getByTestId('name-sheet');
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('Name der Liste').fill(name);
  await sheet.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByTestId('list-detail')).toBeVisible();
}

export async function goBack(page: Page) {
  await page.getByRole('button', { name: 'Listen' }).click();
  await expect(page.getByTestId('overview')).toBeVisible();
}

export function addField(page: Page) {
  return page.getByTestId('add-item-bar').getByLabel('Produkt hinzufügen');
}

export async function addItems(page: Page, names: string[]) {
  const field = addField(page);
  for (const name of names) {
    await field.fill(name);
    await field.press('Enter');
    await expect(field).toHaveValue('');
  }
  await expect(openRows(page).last()).toHaveText(names[names.length - 1]);
}

export function openRows(page: Page) {
  return page.getByTestId('open-section').getByTestId('item-row');
}

export function checkedRows(page: Page) {
  return page.getByTestId('checked-section').getByTestId('item-row');
}

export async function openMenuAction(page: Page, label: string) {
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
  await page.getByRole('menuitem', { name: label }).click();
}

export interface SavedItems {
  open: string[];
  checked: string[];
}

function readSavedItems(page: Page, listName: string): Promise<SavedItems> {
  return page.evaluate(
    (listName) =>
      new Promise<SavedItems>((resolve, reject) => {
        const request = indexedDB.open('einkauf');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(['lists', 'items']);
          const lists = tx.objectStore('lists').getAll();
          const items = tx.objectStore('items').getAll();
          tx.oncomplete = () => {
            db.close();
            type Row = { listId: string; name: string; checked: boolean; position: number; checkedAt: number | null };
            const list = (lists.result as { id: string; name: string }[]).find((l) => l.name === listName);
            const rows = (items.result as Row[]).filter((i) => i.listId === list?.id);
            resolve({
              open: rows
                .filter((i) => !i.checked)
                .sort((a, b) => a.position - b.position)
                .map((i) => i.name),
              checked: rows
                .filter((i) => i.checked)
                .sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0))
                .map((i) => i.name),
            });
          };
        };
      }),
    listName,
  );
}

function readSavedListOrder(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const request = indexedDB.open('einkauf');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const lists = db.transaction('lists').objectStore('lists').getAll();
          lists.onsuccess = () => {
            db.close();
            const rows = lists.result as { name: string; position: number }[];
            resolve(rows.sort((a, b) => a.position - b.position).map((l) => l.name));
          };
        };
      }),
  );
}

/** Waits until IndexedDB holds the expected overview order, so a following reload is deterministic. */
export async function expectSavedListOrder(page: Page, names: string[]) {
  await expect.poll(() => readSavedListOrder(page)).toEqual(names);
}

/** Waits until IndexedDB holds the expected state, so a following reload is deterministic. */
export async function expectSaved(page: Page, listName: string, expected: SavedItems) {
  await expect.poll(() => readSavedItems(page, listName)).toEqual(expected);
}
