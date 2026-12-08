import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addField, checkedRows, createList, goBack, openApp, openMenuAction, openRows } from './helpers';

function quantityField(page: Page) {
  return page.getByTestId('add-item-bar').getByLabel('Menge (optional)');
}

async function addWithQuantity(page: Page, name: string, quantity: string) {
  await addField(page).fill(name);
  await quantityField(page).fill(quantity);
  await addField(page).press('Enter');
  await expect(addField(page)).toHaveValue('');
}

function row(page: Page, name: string) {
  return page.getByTestId('item-row').filter({ hasText: name });
}

type SavedQuantity = { name: string; quantity: unknown };

function readQuantities(page: Page): Promise<SavedQuantity[]> {
  return page.evaluate(
    () =>
      new Promise<SavedQuantity[]>((resolve, reject) => {
        const request = indexedDB.open('einkauf');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const all = db.transaction('items').objectStore('items').getAll();
          all.onsuccess = () => {
            db.close();
            const items = all.result as { name: string; quantity: unknown; position: number }[];
            resolve(items.sort((a, b) => a.position - b.position).map(({ name, quantity }) => ({ name, quantity })));
          };
        };
      }),
  );
}

async function expectSavedQuantities(page: Page, expected: SavedQuantity[]) {
  await expect.poll(() => readQuantities(page)).toEqual(expected);
}

const BACKUP_V2 = JSON.stringify({
  format: 'einkauf-backup',
  version: 2,
  exportedAt: '2026-11-20T10:00:00.000Z',
  lists: [{ id: 'back', name: 'Backen', createdAt: 1, updatedAt: 2 }],
  items: [
    { id: 'm', listId: 'back', name: 'Mehl', quantity: '1 kg', checked: false, position: 0, checkedAt: null, createdAt: 1, updatedAt: 2 },
    { id: 'e', listId: 'back', name: 'Eier', quantity: '6', checked: true, position: 1, checkedAt: 2, createdAt: 1, updatedAt: 2 },
    { id: 'h', listId: 'back', name: 'Hefe', quantity: '', checked: false, position: 2, checkedAt: null, createdAt: 1, updatedAt: 2 },
  ],
});

const BACKUP_V1 = JSON.stringify({
  format: 'einkauf-backup',
  version: 1,
  exportedAt: '2026-11-01T10:00:00.000Z',
  lists: [{ id: 'alt', name: 'Alte Liste', createdAt: 1, updatedAt: 2 }],
  items: [{ id: 's', listId: 'alt', name: 'Salz', checked: false, position: 0, checkedAt: null, createdAt: 1, updatedAt: 2 }],
});

async function importFile(page: Page, name: string, content: string, mode: 'Alles ersetzen' | 'Zusammenführen') {
  await page.getByRole('button', { name: 'Sicherung' }).click();
  const sheet = page.getByTestId('backup-sheet');
  await sheet.getByTestId('backup-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
  await sheet.getByRole('button', { name: mode }).click();
  await expect(sheet).toHaveCount(0);
}

test.describe('Menge', () => {
  test('Produkt mit Menge hinzufügen: Menge wird angezeigt und überdauert ein Neuladen', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Wocheneinkauf');

    await expect(quantityField(page)).toHaveAttribute('maxlength', '20');
    await expect(quantityField(page)).toHaveAttribute('placeholder', 'Menge');
    await addWithQuantity(page, 'Eier', '10');
    await expect(quantityField(page)).toHaveValue('');
    await expect(addField(page)).toBeFocused();

    await addField(page).fill('Brot');
    await addField(page).press('Enter');
    await expect(openRows(page)).toHaveCount(2);

    await addField(page).fill('Mehl');
    await quantityField(page).fill('  1   kg ');
    await quantityField(page).press('Enter');
    await expect(openRows(page)).toHaveCount(3);
    await expect(addField(page)).toBeFocused();

    await expect(row(page, 'Eier').getByTestId('item-quantity')).toHaveText(', Menge: 10');
    await expect(row(page, 'Eier').getByTestId('item-quantity')).toBeVisible();
    await expect(row(page, 'Brot').getByTestId('item-quantity')).toHaveCount(0);
    await expect(row(page, 'Mehl').getByTestId('item-quantity')).toContainText('1 kg');
    await expect(page.getByRole('checkbox', { name: /^Eier\s*, Menge: 10$/ })).toBeVisible();

    await expectSavedQuantities(page, [
      { name: 'Eier', quantity: '10' },
      { name: 'Brot', quantity: '' },
      { name: 'Mehl', quantity: '1 kg' },
    ]);
    await page.reload();
    await expect(row(page, 'Eier').getByTestId('item-quantity')).toContainText('10');
    await expect(row(page, 'Mehl').getByTestId('item-quantity')).toContainText('1 kg');
  });

  test('Eine Menge ohne Produktnamen wird nicht gespeichert und bleibt im Feld stehen', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Leer');
    await quantityField(page).fill('3');
    await quantityField(page).press('Enter');
    await expect(page.getByTestId('item-row')).toHaveCount(0);
    await expect(quantityField(page)).toHaveValue('3');
    await expect(addField(page)).toBeFocused();
    await addField(page).fill('Äpfel');
    await addField(page).press('Enter');
    await expect(row(page, 'Äpfel').getByTestId('item-quantity')).toContainText('3');
  });

  test('Menge bearbeiten, entfernen und dabei Status und Position behalten', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Bearbeiten');
    await addWithQuantity(page, 'Milch', '1');
    await addWithQuantity(page, 'Brot', '');
    await addWithQuantity(page, 'Käse', '200 g');
    await page.getByRole('checkbox', { name: 'Käse' }).click();
    await expect(checkedRows(page)).toHaveCount(1);

    await openMenuAction(page, 'Bearbeiten');
    await page.getByRole('button', { name: 'Milch 1 bearbeiten' }).click();
    const sheet = page.getByTestId('item-sheet');
    await expect(sheet.getByLabel('Name des Produkts')).toHaveValue('Milch');
    const quantity = sheet.getByLabel('Menge (optional)');
    await expect(quantity).toHaveValue('1');
    await expect(quantity).toHaveAttribute('maxlength', '20');
    await quantity.fill('2 Liter');
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    await expect(sheet).toBeHidden();
    await expect(row(page, 'Milch').getByTestId('item-quantity')).toContainText('2 Liter');

    await page.getByRole('button', { name: 'Brot bearbeiten' }).click();
    await expect(quantity).toHaveValue('');
    await quantity.fill('1');
    await quantity.press('Enter');
    await expect(sheet).toBeHidden();

    await page.getByRole('button', { name: 'Käse 200 g bearbeiten' }).click();
    await expect(quantity).toHaveValue('200 g');
    await quantity.fill('');
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    await expect(sheet).toBeHidden();
    await expect(row(page, 'Käse').getByTestId('item-quantity')).toHaveCount(0);
    await page.getByRole('button', { name: 'Fertig' }).click();

    await expect(openRows(page)).toHaveText([/Milch , Menge: 2 Liter$/, /Brot , Menge: 1$/]);
    await expect(checkedRows(page)).toHaveText(['Käse']);
    await expectSavedQuantities(page, [
      { name: 'Milch', quantity: '2 Liter' },
      { name: 'Brot', quantity: '1' },
      { name: 'Käse', quantity: '' },
    ]);
    await page.reload();
    await expect(row(page, 'Milch').getByTestId('item-quantity')).toContainText('2 Liter');
    await expect(row(page, 'Brot').getByTestId('item-quantity')).toContainText('1');
  });

  test('Menge bleibt beim Abhaken, im Sortiermodus und nach Rückgängig sichtbar', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Zustände');
    await addWithQuantity(page, 'Eier', '10');
    await addWithQuantity(page, 'Butter', '250 g');

    await page.getByRole('checkbox', { name: 'Eier' }).click();
    await expect(checkedRows(page).getByTestId('item-quantity')).toContainText('10');

    await openMenuAction(page, 'Sortieren');
    await expect(page.getByTestId('sort-row')).toHaveText([/Butter.*250 g/]);
    await page.getByRole('button', { name: 'Fertig' }).click();

    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    await expect(checkedRows(page)).toHaveCount(0);
    await page.getByTestId('undo-toast').getByRole('button', { name: 'Rückgängig' }).click();
    await expect(checkedRows(page).getByTestId('item-quantity')).toContainText('10');
    await expectSavedQuantities(page, [
      { name: 'Eier', quantity: '10' },
      { name: 'Butter', quantity: '250 g' },
    ]);
  });

  test('Lange Mengen brechen das Layout bei 320 px Breite nicht', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openApp(page);
    await createList(page, 'Schmal');
    await addWithQuantity(page, 'Sehr langer Produktname für den Wocheneinkauf', '12345678901234567890');
    const bar = await page.getByTestId('add-item-bar').boundingBox();
    expect(bar!.x + bar!.width).toBeLessThanOrEqual(320);
    for (const field of [addField(page), quantityField(page)]) {
      const box = await field.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('Import einer Sicherung übernimmt die Mengen; ältere Sicherungen ohne Menge bleiben importierbar', async ({
    page,
  }) => {
    await openApp(page);
    await importFile(page, 'backen.json', BACKUP_V2, 'Alles ersetzen');
    await page.getByTestId('list-card').filter({ hasText: 'Backen' }).click();
    await expect(row(page, 'Mehl').getByTestId('item-quantity')).toContainText('1 kg');
    await expect(checkedRows(page).getByTestId('item-quantity')).toContainText('6');
    await expect(row(page, 'Hefe').getByTestId('item-quantity')).toHaveCount(0);
    await goBack(page);

    await importFile(page, 'alt.json', BACKUP_V1, 'Zusammenführen');
    await expect(page.getByTestId('list-card')).toHaveCount(2);
    await page.getByTestId('list-card').filter({ hasText: 'Alte Liste' }).click();
    await expect(openRows(page)).toHaveText(['Salz']);
    await expect(page.getByTestId('item-quantity')).toHaveCount(0);
    await expect.poll(() => readQuantities(page)).toContainEqual({ name: 'Salz', quantity: '' });
  });

  test('Export enthält die Mengen und stellt sie in einem leeren Profil wieder her', async ({
    page,
    browser,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, 'Der Download-Weg wird auf dem Desktop geprüft; der iOS-Teilen-Weg in backup.spec.ts.');
    await openApp(page);
    await createList(page, 'Export');
    await addWithQuantity(page, 'Tomaten', '6 Stück');
    await addWithQuantity(page, 'Gurke', '');
    await expect(openRows(page)).toHaveCount(2);
    await goBack(page);

    await page.getByRole('button', { name: 'Sicherung' }).click();
    const button = page.getByTestId('backup-sheet').getByRole('button', { name: 'Sicherung exportieren' });
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    const text = await readFile(await download.path(), 'utf8');
    const data = JSON.parse(text);
    expect(data.version).toBe(3);
    expect(data.items.map((item: { name: string; quantity: string }) => [item.name, item.quantity]).sort()).toEqual([
      ['Gurke', ''],
      ['Tomaten', '6 Stück'],
    ]);

    const fresh = await browser.newContext({ baseURL });
    const other = await fresh.newPage();
    await openApp(other);
    await importFile(other, download.suggestedFilename(), text, 'Alles ersetzen');
    await other.getByTestId('list-card').filter({ hasText: 'Export' }).click();
    await expect(row(other, 'Tomaten').getByTestId('item-quantity')).toContainText('6 Stück');
    await expect(row(other, 'Gurke').getByTestId('item-quantity')).toHaveCount(0);
    await fresh.close();
  });
});
