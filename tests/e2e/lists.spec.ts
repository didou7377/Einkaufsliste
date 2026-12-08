import { expect, test } from '@playwright/test';
import { createList, goBack, openApp } from './helpers';

test.describe('Listenverwaltung', () => {
  test('Leerzustand wird angezeigt', async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole('heading', { name: 'Meine Listen' })).toBeVisible();
    await expect(page.getByTestId('overview-empty')).toContainText('Noch keine Liste.');
    await expect(page.getByTestId('overview-empty')).toContainText('Lege deine erste Einkaufsliste an.');
  });

  test('Anlegen, Umbenennen und Löschen überdauern ein Neuladen', async ({ page }) => {
    await openApp(page);

    // Anlegen mit Vorbelegung
    await page.getByRole('button', { name: 'Neue Liste' }).click();
    const nameField = page.getByTestId('name-sheet').getByLabel('Name der Liste');
    await expect(nameField).toBeFocused();
    await expect(nameField).toHaveValue('Einkaufsliste');
    await nameField.fill('Wocheneinkauf');
    await nameField.press('Enter');

    await expect(page.getByTestId('list-detail')).toBeVisible();
    await expect(page.getByTestId('list-title')).toHaveText('Wocheneinkauf');
    await expect(page).toHaveURL(/#\/liste\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId('detail-empty')).toContainText('Diese Liste ist leer.');

    await page.reload();
    await expect(page.getByTestId('list-title')).toHaveText('Wocheneinkauf');

    // Umbenennen
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Liste umbenennen' }).click();
    const renameField = page.getByTestId('name-sheet').getByLabel('Name der Liste');
    await expect(renameField).toHaveValue('Wocheneinkauf');
    await renameField.fill('Großeinkauf');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByTestId('name-sheet')).toBeHidden();
    await expect(page.getByTestId('list-title')).toHaveText('Großeinkauf');

    await page.reload();
    await expect(page.getByTestId('list-title')).toHaveText('Großeinkauf');

    // Löschen abbrechen
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Liste löschen' }).click();
    const confirm = page.getByTestId('confirm-sheet');
    await expect(confirm).toContainText('„Großeinkauf“ und alle Produkte darin werden dauerhaft gelöscht.');
    await confirm.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByTestId('list-title')).toHaveText('Großeinkauf');

    // Löschen bestätigen
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Liste löschen' }).click();
    await page.getByTestId('confirm-sheet').getByRole('button', { name: 'Liste löschen' }).click();
    await expect(page.getByTestId('overview')).toBeVisible();
    await expect(page.getByTestId('overview-empty')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('overview-empty')).toBeVisible();
    await expect(page.getByTestId('list-card')).toHaveCount(0);
  });

  test('Neue Listen erscheinen oben, Umbenennen ändert die Reihenfolge nicht', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Drogerie');
    await goBack(page);
    await createList(page, 'Grillabend');
    await goBack(page);
    await expect(page.getByTestId('list-card')).toHaveText([/Grillabend/, /Drogerie/]);

    await page.getByTestId('list-card').filter({ hasText: 'Drogerie' }).click();
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Liste umbenennen' }).click();
    await page.getByTestId('name-sheet').getByLabel('Name der Liste').fill('Drogerie & Apotheke');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await goBack(page);
    await expect(page.getByTestId('list-card')).toHaveText([/Grillabend/, /Drogerie & Apotheke/]);

    await page.reload();
    await expect(page.getByTestId('list-card')).toHaveText([/Grillabend/, /Drogerie & Apotheke/]);
  });

  test('Leere und zu lange Namen werden abgelehnt', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Neue Liste' }).click();
    const sheet = page.getByTestId('name-sheet');
    const field = sheet.getByLabel('Name der Liste');

    for (const value of ['', '    ']) {
      await field.fill(value);
      await sheet.getByRole('button', { name: 'Anlegen' }).click();
      await expect(sheet.getByRole('alert')).toHaveText('Bitte gib einen Namen ein.');
      await expect(sheet).toBeVisible();
    }

    await expect(field).toHaveAttribute('maxlength', '60');
    await field.fill('');
    await field.pressSequentially('x'.repeat(70));
    await expect(field).toHaveValue('x'.repeat(60));

    await field.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId('overview-empty')).toBeVisible();
  });

  test('Umbenennen in einen leeren Namen wird abgelehnt', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Bleibt');
    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Liste umbenennen' }).click();
    const sheet = page.getByTestId('name-sheet');
    await sheet.getByLabel('Name der Liste').fill('   ');
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('Bitte gib einen Namen ein.');
    await sheet.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.getByTestId('list-title')).toHaveText('Bleibt');
  });

  test('Neue Liste öffnet sich direkt, Zurück führt zur Übersicht', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Wochenmarkt');
    await expect(page.getByTestId('list-title')).toHaveText('Wochenmarkt');
    await goBack(page);
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByTestId('list-card')).toHaveText([/Wochenmarkt/]);

    await page.getByTestId('list-card').click();
    await expect(page.getByTestId('list-title')).toHaveText('Wochenmarkt');
  });

  test('Zurück nutzt den Browser-Verlauf, statt ihn wachsen zu lassen', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Verlauf');
    await goBack(page);
    const length = await page.evaluate(() => history.length);

    for (let i = 0; i < 3; i++) {
      await page.getByTestId('list-card').click();
      await expect(page.getByTestId('list-title')).toHaveText('Verlauf');
      await goBack(page);
      await expect(page).toHaveURL(/#\/$/);
    }
    expect(await page.evaluate(() => history.length)).toBe(length);

    await page.goForward();
    await expect(page.getByTestId('list-title')).toHaveText('Verlauf');
    await page.goBack();
    await expect(page.getByTestId('overview')).toBeVisible();
  });

  test('Zurück aus einer direkt geöffneten Liste führt zur Übersicht', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Direkt');
    const url = page.url();
    await page.goto('about:blank');
    await page.goto(url);
    await expect(page.getByTestId('list-title')).toHaveText('Direkt');
    await goBack(page);
    await expect(page).toHaveURL(/#\/$/);
  });

  test('Unbekannte Listen-ID führt ohne Fehler zur Übersicht', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto('./#/liste/gibt-es-nicht');
    await expect(page.getByTestId('overview')).toBeVisible();
    await expect(page).toHaveURL(/#\/$/);

    await page.goto('./#/liste/%E0%A4%A');
    await expect(page.getByTestId('overview')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Hinweis, wenn IndexedDB nicht verfügbar ist', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
    });
    await page.goto('./');
    await expect(page.getByTestId('storage-notice')).toContainText('Speichern nicht möglich');
  });

  test('Antwortet IndexedDB nie, erscheinen erst ein Ladehinweis und dann ein Hinweis statt einer leeren Seite', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest;
    });
    await page.goto('./');
    await expect(page.getByTestId('loading')).toBeVisible();
    await expect(page.getByTestId('storage-notice')).toContainText('Speichern nicht möglich', { timeout: 10_000 });
  });
});
