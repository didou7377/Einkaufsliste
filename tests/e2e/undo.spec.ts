import { expect, test } from '@playwright/test';
import { addItems, checkedRows, createList, expectSaved, goBack, openApp, openMenuAction, openRows } from './helpers';

test.describe('Rückgängig', () => {
  test('„Alle entfernen“ lässt sich rückgängig machen: Status und Reihenfolge sind exakt wie vorher', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Aufräumen');
    await addItems(page, ['Milch', 'Brot', 'Kaffee', 'Butter', 'Käse']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await page.getByRole('checkbox', { name: 'Butter' }).click();
    await expect(checkedRows(page)).toHaveText(['Butter', 'Brot']);

    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    const toast = page.getByTestId('undo-toast');
    await expect(toast).toContainText('2 erledigte Produkte entfernt.');
    await expect(page.getByTestId('checked-section')).toHaveCount(0);
    await expectSaved(page, 'Aufräumen', { open: ['Milch', 'Kaffee', 'Käse'], checked: [] });

    await toast.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(toast).toHaveCount(0);
    await expect(openRows(page)).toHaveText(['Milch', 'Kaffee', 'Käse']);
    await expect(checkedRows(page)).toHaveText(['Butter', 'Brot']);
    await expectSaved(page, 'Aufräumen', { open: ['Milch', 'Kaffee', 'Käse'], checked: ['Butter', 'Brot'] });

    // Reaktivierte Produkte kehren an ihre alte Stelle zurück, also ist auch die Position wiederhergestellt.
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await page.getByRole('checkbox', { name: 'Butter' }).click();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Kaffee', 'Butter', 'Käse']);
    await expectSaved(page, 'Aufräumen', { open: ['Milch', 'Brot', 'Kaffee', 'Butter', 'Käse'], checked: [] });

    await page.reload();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Kaffee', 'Butter', 'Käse']);
  });

  test('Ein gelöschtes Produkt kehrt an seine Position zurück', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Einzeln');
    await addItems(page, ['Milch', 'Brot', 'Kaffee']);
    await openMenuAction(page, 'Bearbeiten');
    await page.getByRole('button', { name: 'Brot bearbeiten' }).click();
    await page.getByTestId('item-sheet').getByRole('button', { name: 'Produkt löschen' }).click();

    const toast = page.getByTestId('undo-toast');
    await expect(toast).toContainText('„Brot“ gelöscht.');
    await expect(openRows(page)).toHaveText(['Milch', 'Kaffee']);
    await toast.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Kaffee']);
    await expectSaved(page, 'Einzeln', { open: ['Milch', 'Brot', 'Kaffee'], checked: [] });
  });

  test('Der Hinweis verschwindet nach 5 Sekunden und das Löschen bleibt bestehen', async ({ page }) => {
    await page.clock.install();
    await openApp(page);
    await createList(page, 'Zeit');
    await addItems(page, ['Milch', 'Brot']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    const toast = page.getByTestId('undo-toast');
    await expect(toast).toBeVisible();

    await page.clock.runFor(4_500);
    await expect(toast).toBeVisible();
    await page.clock.runFor(600);
    await expect(toast).toHaveCount(0);
    await page.reload();
    await expect(openRows(page)).toHaveText(['Milch']);
    await expect(page.getByTestId('checked-section')).toHaveCount(0);
  });

  test('Per Tastatur: Fokus springt auf „Rückgängig“ und danach auf das wiederhergestellte Produkt', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Tastatur');
    await addItems(page, ['Milch', 'Brot']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await page.getByRole('button', { name: 'Alle entfernen' }).focus();
    await page.keyboard.press('Enter');

    const undo = page.getByTestId('undo-toast').getByRole('button', { name: 'Rückgängig' });
    await expect(undo).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('checkbox', { name: 'Brot' })).toBeFocused();
  });

  test('Rückgängig wirkt auch nach dem Wechsel in die Übersicht', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Unterwegs');
    await addItems(page, ['Milch', 'Brot']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    await goBack(page);
    const card = page.getByTestId('list-card').filter({ hasText: 'Unterwegs' });
    await expect(card).toContainText('1 offen');

    await page.getByTestId('undo-toast').getByRole('button', { name: 'Rückgängig' }).click();
    await expectSaved(page, 'Unterwegs', { open: ['Milch'], checked: ['Brot'] });
    await expect(card).toContainText('1 offen · 1 erledigt');
    await card.click();
    await expect(checkedRows(page)).toHaveText(['Brot']);
  });
});
