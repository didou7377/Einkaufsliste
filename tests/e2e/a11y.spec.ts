import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addItems, createList, goBack, openApp, openMenuAction } from './helpers';

/** Every finding is listed in the error message; serious and critical ones fail the test. */
async function expectAccessible(page: Page, screen: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const blocking = results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      screen,
      rule: violation.id,
      impact: violation.impact,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  return results.violations;
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`Barrierefreiheit (${colorScheme === 'light' ? 'hell' : 'dunkel'})`, () => {
    // Without animations axe never measures contrast on half-faded elements.
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    });

    test('Übersicht, Anlegen und Sicherung', async ({ page }) => {
      await openApp(page);
      await expectAccessible(page, 'Übersicht leer');

      await page.getByRole('button', { name: 'Neue Liste' }).click();
      await expect(page.getByTestId('name-sheet')).toBeVisible();
      await expectAccessible(page, 'Neue Liste');
      await page.getByTestId('name-sheet').getByRole('button', { name: 'Anlegen' }).click();
      await addItems(page, ['Milch']);
      await goBack(page);
      await expectAccessible(page, 'Übersicht mit Listen');

      await page.getByTestId('list-open').first().focus();
      await page.keyboard.press('Shift+F10');
      await expect(page.getByTestId('list-sheet')).toBeVisible();
      await expectAccessible(page, 'Liste bearbeiten');
      await page.getByTestId('list-sheet').getByRole('button', { name: 'Abbrechen' }).click();

      await page.getByRole('button', { name: 'Sicherung' }).click();
      await expect(page.getByTestId('backup-current')).toBeVisible();
      await expectAccessible(page, 'Sicherung');
      await page.getByTestId('backup-file').setInputFiles({
        name: 'kaputt.json',
        mimeType: 'application/json',
        buffer: Buffer.from('kein json'),
      });
      await expect(page.getByTestId('backup-sheet').getByRole('alert')).toBeVisible();
      await expectAccessible(page, 'Sicherung mit Fehler');

      const backup = await page.evaluate(() =>
        JSON.stringify({ format: 'einkauf-backup', version: 1, exportedAt: new Date().toISOString(), lists: [], items: [] }),
      );
      await page.getByTestId('backup-file').setInputFiles({
        name: 'leer.json',
        mimeType: 'application/json',
        buffer: Buffer.from(backup),
      });
      await expect(page.getByTestId('backup-summary')).toBeVisible();
      await expectAccessible(page, 'Import bestätigen');
    });

    test('Listendetail mit allen Modi, Dialogen und Rückgängig-Hinweis', async ({ page }) => {
      await openApp(page);
      await createList(page, 'Prüfliste');
      await expectAccessible(page, 'Leere Liste');
      await addItems(page, ['Milch', 'Brot', 'Kaffee', 'Butter']);
      const bar = page.getByTestId('add-item-bar');
      await bar.getByLabel('Produkt hinzufügen').fill('Eier');
      await bar.getByLabel('Menge (optional)').fill('10');
      await bar.getByLabel('Produkt hinzufügen').press('Enter');
      await expect(page.getByTestId('item-quantity')).toBeVisible();
      await page.getByRole('checkbox', { name: 'Brot' }).click();
      await page.getByRole('checkbox', { name: /^Eier/ }).click();
      await expectAccessible(page, 'Liste mit offenen und erledigten Produkten');

      await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
      await expect(page.getByTestId('action-menu')).toBeVisible();
      await expectAccessible(page, 'Menü');
      await page.getByRole('menuitem', { name: 'Liste löschen' }).click();
      await expectAccessible(page, 'Liste löschen');
      await page.getByTestId('confirm-sheet').getByRole('button', { name: 'Abbrechen' }).click();

      await openMenuAction(page, 'Bearbeiten');
      await expectAccessible(page, 'Bearbeiten-Modus');
      await page.getByRole('button', { name: 'Milch bearbeiten' }).click();
      await expectAccessible(page, 'Produkt bearbeiten');
      await page.getByTestId('item-sheet').getByRole('button', { name: 'Abbrechen' }).click();
      await page.getByRole('button', { name: 'Fertig' }).click();

      await openMenuAction(page, 'Sortieren');
      await expectAccessible(page, 'Sortiermodus');
      await page.getByRole('button', { name: 'Fertig' }).click();

      await page.getByRole('button', { name: 'Alle entfernen' }).click();
      await expect(page.getByTestId('undo-toast')).toBeVisible();
      await expectAccessible(page, 'Rückgängig-Hinweis');
    });
  });
}

test('Textkontrast der Design-Tokens beträgt mindestens 4,5 : 1', async ({ page }) => {
  await openApp(page);
  const pairs = [
    ['--color-text', '--color-bg'],
    ['--color-text', '--color-surface'],
    ['--color-text-muted', '--color-bg'],
    ['--color-text-muted', '--color-surface'],
    ['--color-text', '--color-surface-pressed'],
    ['--color-text-muted', '--color-surface-pressed'],
    ['--color-accent', '--color-bg'],
    ['--color-accent', '--color-surface'],
    ['--color-danger', '--color-surface'],
    ['--color-on-accent', '--color-accent'],
    ['--color-on-danger', '--color-danger'],
    ['--color-on-toast', '--color-toast'],
    ['--color-toast-action', '--color-toast'],
  ];
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const ratios = await page.evaluate((pairs) => {
      const probe = document.createElement('div');
      document.body.append(probe);
      const luminance = (token: string) => {
        probe.style.color = `var(${token})`;
        const [r, g, b] = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((c) => Number(c) / 255);
        const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      return pairs.map(([fg, bg]) => {
        const [a, b] = [luminance(fg), luminance(bg)];
        return { pair: `${fg} / ${bg}`, ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 };
      });
    }, pairs);
    for (const { pair, ratio } of ratios) expect(ratio, `${colorScheme}: ${pair}`).toBeGreaterThanOrEqual(4.5);
  }
});
