import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addItems, checkedRows, createList, expectSaved, expectSavedListOrder, goBack, openApp, openRows } from './helpers';

async function openBackup(page: Page) {
  await page.getByRole('button', { name: 'Sicherung' }).click();
  const sheet = page.getByTestId('backup-sheet');
  await expect(sheet.getByTestId('backup-current')).toBeVisible();
  return sheet;
}

/** Records what iOS would hand to its share sheet ("In Dateien sichern"); headless WebKit never answers share(). */
async function stubShareSheet(page: Page) {
  await page.addInitScript(() => {
    const shared: { name: string; text: string }[] = [];
    Object.assign(window, { __shared: shared });
    Object.defineProperty(navigator, 'canShare', { value: (data: { files?: File[] }) => !!data.files?.length });
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }: { files: File[] }) => {
        shared.push({ name: files[0].name, text: await files[0].text() });
      },
    });
  });
}

async function exportBackup(page: Page, isMobile: boolean): Promise<{ name: string; text: string }> {
  const sheet = await openBackup(page);
  const button = sheet.getByRole('button', { name: 'Sicherung exportieren' });
  if (isMobile) {
    await button.click();
    await expect(page.getByTestId('notice-toast')).toContainText('Sicherung wurde geteilt.');
    const shared = await page.evaluate(() => (window as unknown as { __shared: { name: string; text: string }[] }).__shared);
    expect(shared).toHaveLength(1);
    return shared[0];
  }
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const path = await download.path();
  await expect(page.getByTestId('notice-toast')).toContainText('wurde erstellt');
  return { name: download.suggestedFilename(), text: await readFile(path, 'utf8') };
}

async function chooseFile(page: Page, name: string, content: string | Buffer, mimeType = 'application/json') {
  const sheet = await openBackup(page);
  await sheet.getByTestId('backup-file').setInputFiles({ name, mimeType, buffer: Buffer.from(content) });
  return sheet;
}

async function seed(page: Page) {
  await openApp(page);
  await createList(page, 'Drogerie');
  await addItems(page, ['Seife']);
  await goBack(page);
  await createList(page, 'Wocheneinkauf');
  await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);
  await page.getByRole('checkbox', { name: 'Brot' }).click();
  await page.getByTestId('open-section').getByRole('button', { name: 'Käse verschieben' }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Tomaten']);
  await expectSaved(page, 'Wocheneinkauf', { open: ['Käse', 'Milch', 'Tomaten'], checked: ['Brot'] });
  await goBack(page);
}

const OTHER_BACKUP = JSON.stringify({
  format: 'einkauf-backup',
  version: 1,
  exportedAt: '2026-11-01T10:00:00.000Z',
  lists: [{ id: 'grill', name: 'Grillabend', createdAt: 1, updatedAt: 2 }],
  items: [
    { id: 'k', listId: 'grill', name: 'Kohle', checked: false, position: 0, checkedAt: null, createdAt: 1, updatedAt: 2 },
    { id: 's', listId: 'grill', name: 'Senf', checked: true, position: 1, checkedAt: 2, createdAt: 1, updatedAt: 2 },
  ],
});

test.describe('Sicherung', () => {
  test('Export und Import „Ersetzen“ in einem leeren Browserprofil stellen alles wieder her', async ({
    page,
    browser,
    baseURL,
    isMobile,
  }) => {
    if (isMobile) await stubShareSheet(page);
    await seed(page);
    // Manual list order: "Drogerie" moves above the newer "Wocheneinkauf".
    await page.getByRole('button', { name: 'Drogerie verschieben' }).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('list-card')).toHaveText([/Drogerie/, /Wocheneinkauf/]);
    await expectSavedListOrder(page, ['Drogerie', 'Wocheneinkauf']);
    const { name, text } = await exportBackup(page, isMobile);
    expect(name).toMatch(/^einkauf-sicherung-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(text);
    expect(data).toMatchObject({ format: 'einkauf-backup', version: 3 });
    expect(data.lists.map((l: { name: string; position: number }) => [l.name, l.position])).toEqual([
      ['Drogerie', 0],
      ['Wocheneinkauf', 1],
    ]);
    expect(data.lists).toHaveLength(2);
    expect(data.items).toHaveLength(5);

    const fresh = await browser.newContext({ baseURL });
    const other = await fresh.newPage();
    await openApp(other);
    await expect(other.getByTestId('overview-empty')).toBeVisible();
    const sheet = await chooseFile(other, name, text);
    await expect(sheet.getByTestId('backup-summary')).toContainText('2 Listen · 5 Produkte');
    await sheet.getByRole('button', { name: 'Alles ersetzen' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(other.getByTestId('notice-toast')).toContainText('Sicherung importiert: 2 Listen · 5 Produkte.');

    await expect(other.getByTestId('list-card')).toHaveText([/Drogerie/, /Wocheneinkauf/]);
    await other.reload();
    await expect(other.getByTestId('list-card')).toHaveText([/Drogerie/, /Wocheneinkauf/]);
    await other.getByTestId('list-card').filter({ hasText: 'Wocheneinkauf' }).click();
    await expect(openRows(other)).toHaveText(['Käse', 'Milch', 'Tomaten']);
    await expect(checkedRows(other)).toHaveText(['Brot']);
    await other.getByRole('checkbox', { name: 'Brot' }).click();
    await expect(openRows(other)).toHaveText(['Käse', 'Milch', 'Brot', 'Tomaten']);
    await fresh.close();
  });

  test('„Zusammenführen“ behält vorhandene Listen und ergänzt die Sicherung', async ({ page }) => {
    await seed(page);
    const sheet = await chooseFile(page, 'grill.json', OTHER_BACKUP);
    await expect(sheet.getByTestId('backup-summary')).toContainText('1 Liste · 2 Produkte');
    await expect(sheet.getByRole('button', { name: 'Zusammenführen' })).toBeFocused();
    await sheet.getByRole('button', { name: 'Zusammenführen' }).click();
    await expect(page.getByTestId('list-card')).toHaveText([/Wocheneinkauf/, /Drogerie/, /Grillabend/]);
    await expect(page.getByTestId('list-card').filter({ hasText: 'Grillabend' })).toContainText('1 offen · 1 erledigt');
    await expectSaved(page, 'Wocheneinkauf', { open: ['Käse', 'Milch', 'Tomaten'], checked: ['Brot'] });
    await expectSaved(page, 'Grillabend', { open: ['Kohle'], checked: ['Senf'] });
  });

  test('„Alles ersetzen“ entfernt die bisherigen Listen', async ({ page }) => {
    await seed(page);
    const sheet = await chooseFile(page, 'grill.json', OTHER_BACKUP);
    await sheet.getByRole('button', { name: 'Alles ersetzen' }).click();
    await expect(page.getByTestId('list-card')).toHaveText([/Grillabend/]);
  });

  const invalidFiles: { title: string; name: string; content: string | Buffer; message: string }[] = [
    { title: 'kein JSON', name: 'liste.json', content: 'Milch, Brot', message: 'kein gültiges JSON' },
    { title: 'fremde Datei', name: 'package.json', content: '{"name":"x","version":"1.0.0"}', message: 'keine Einkauf-Sicherung' },
    {
      title: 'beschädigte Referenz',
      name: 'kaputt.json',
      content: OTHER_BACKUP.replace('"listId":"grill","name":"Kohle"', '"listId":"fehlt","name":"Kohle"'),
      message: 'Produkt 1 gehört zu keiner Liste',
    },
    {
      title: 'Version 2 ohne Menge',
      name: 'ohne-menge.json',
      content: OTHER_BACKUP.replace('"version":1', '"version":2').replace(
        '"name":"Kohle",',
        '"name":"Kohle","quantity":"2 Säcke",',
      ),
      message: 'Produkt 2 hat keine Menge',
    },
    {
      title: 'reservierte Kennung',
      name: 'proto.json',
      content: OTHER_BACKUP.replaceAll('"grill"', '"__proto__"'),
      message: 'Liste 1 hat keine gültige Kennung',
    },
    {
      title: 'zu große Datei',
      name: 'gross.json',
      content: Buffer.alloc(5 * 1024 * 1024 + 1, 0x20),
      message: 'größer als 5 MB',
    },
  ];

  for (const file of invalidFiles) {
    test(`Ungültige Datei (${file.title}) wird abgelehnt, die Daten bleiben unverändert`, async ({ page }) => {
      await seed(page);
      const sheet = await chooseFile(page, file.name, file.content);
      await expect(sheet.getByRole('alert')).toContainText(file.message);
      await expect(sheet.getByRole('button', { name: 'Zusammenführen' })).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Sicherung importieren …' })).toBeFocused();
      await sheet.getByRole('button', { name: 'Schließen' }).click();
      await expect(page.getByTestId('list-card')).toHaveCount(2);
      await expectSaved(page, 'Wocheneinkauf', { open: ['Käse', 'Milch', 'Tomaten'], checked: ['Brot'] });
      await expectSaved(page, 'Drogerie', { open: ['Seife'], checked: [] });
    });
  }
});
