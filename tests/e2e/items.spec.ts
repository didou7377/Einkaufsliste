import { expect, test, type Page } from '@playwright/test';
import {
  addField,
  addItems,
  checkedRows,
  createList,
  expectSaved,
  goBack,
  openApp,
  openMenuAction,
  openRows,
} from './helpers';

function counts(page: Page, listName: string) {
  return page.getByTestId('list-card').filter({ hasText: listName }).getByTestId('list-counts');
}

test.describe('Produkte erfassen', () => {
  test('Ein Produkt erscheint am Ende von „Offen“, das Feld bleibt leer und fokussiert', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Wocheneinkauf');
    await expect(page.getByTestId('detail-empty')).toContainText('Diese Liste ist leer.');
    await expect(page.getByTestId('detail-empty')).toContainText('Füge unten dein erstes Produkt hinzu.');

    const field = addField(page);
    await field.click();
    await field.fill('Milch');
    await field.press('Enter');
    await expect(openRows(page)).toHaveText(['Milch']);
    await expect(field).toHaveValue('');
    await expect(field).toBeFocused();

    await field.fill('  Brot  ');
    await page.getByRole('button', { name: 'Hinzufügen' }).click();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot']);
    await expect(field).toHaveValue('');
    await expect(field).toBeFocused();

    await field.press('Enter');
    await field.fill('     ');
    await field.press('Enter');
    await expect(openRows(page)).toHaveCount(2);
    await expect(field).toBeFocused();

    await expect(field).toHaveAttribute('maxlength', '80');
    await field.pressSequentially('k'.repeat(85));
    await expect(field).toHaveValue('k'.repeat(80));
    await field.press('Enter');
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'k'.repeat(80)]);

    await expectSaved(page, 'Wocheneinkauf', { open: ['Milch', 'Brot', 'k'.repeat(80)], checked: [] });
    await page.reload();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'k'.repeat(80)]);
  });
});

test.describe('Abhaken und wieder aktivieren', () => {
  test('Abhaken verschiebt nach „Erledigt“, Aktivieren stellt die frühere Position wieder her', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Wocheneinkauf');
    await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);

    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await expect(openRows(page)).toHaveText(['Milch', 'Tomaten', 'Käse']);
    await expect(checkedRows(page)).toHaveText(['Brot']);
    await expect(page.getByRole('checkbox', { name: 'Brot' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('checked-section').getByRole('heading')).toHaveText('Erledigt · 1');

    await page.getByRole('checkbox', { name: 'Käse' }).click();
    await expect(checkedRows(page)).toHaveText(['Käse', 'Brot']);
    const doneName = checkedRows(page).first().locator('.name');
    await expect(doneName).toHaveCSS('text-decoration-line', 'line-through');

    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Tomaten']);
    await expect(checkedRows(page)).toHaveText(['Käse']);

    await expectSaved(page, 'Wocheneinkauf', { open: ['Milch', 'Brot', 'Tomaten'], checked: ['Käse'] });
    await page.reload();
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Tomaten']);
    await expect(checkedRows(page)).toHaveText(['Käse']);
  });

  test('Per Tastatur (Space/Enter) bleibt der Fokus auf dem verschobenen Produkt', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Tastatur');
    await addItems(page, ['Milch', 'Brot', 'Käse']);
    const brot = page.getByRole('checkbox', { name: 'Brot' });

    await brot.focus();
    await page.keyboard.press('Space');
    await expect(checkedRows(page)).toHaveText(['Brot']);
    await expect(checkedRows(page).first()).toBeFocused();
    await expect(brot).toHaveAttribute('aria-checked', 'true');

    await page.keyboard.press('Space');
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Käse']);
    await expect(openRows(page).nth(1)).toBeFocused();
    await expect(brot).toHaveAttribute('aria-checked', 'false');

    await page.keyboard.press('Enter');
    await expect(checkedRows(page)).toHaveText(['Brot']);
    await expect(checkedRows(page).first()).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(openRows(page).nth(1)).toBeFocused();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);

    await page.getByRole('checkbox', { name: 'Käse' }).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Space');
    await expect(openRows(page).nth(2)).toBeFocused();
    await expect(openRows(page).nth(2)).toHaveText('Käse');

    await expectSaved(page, 'Tastatur', { open: ['Milch', 'Brot', 'Käse'], checked: [] });
  });

  test('Sind alle Produkte erledigt, zeigt „Offen“ einen Hinweis', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Kurz');
    await addItems(page, ['Eier']);
    await page.getByRole('checkbox', { name: 'Eier' }).click();
    await expect(page.getByTestId('all-done')).toHaveText('Alles erledigt ✓');
  });

  test('Abhaken und Hinzufügen werden in unter 100 ms sichtbar', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Tempo');
    await addItems(page, ['Milch']);

    const addMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const input = document.querySelector<HTMLInputElement>('[data-testid="add-item-bar"] input')!;
          input.value = 'Brot';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          const start = performance.now();
          input.form!.requestSubmit();
          const check = () => {
            const rows = [...document.querySelectorAll('[data-testid="open-section"] [data-testid="item-row"]')];
            if (rows.some((row) => row.textContent?.trim() === 'Brot')) resolve(performance.now() - start);
            else requestAnimationFrame(check);
          };
          check();
        }),
    );

    const toggleMs = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const row = document.querySelector<HTMLElement>('[data-testid="open-section"] [data-testid="item-row"]')!;
          const start = performance.now();
          row.click();
          const check = () => {
            if (document.querySelector('[data-testid="checked-section"] [data-testid="item-row"]')) {
              resolve(performance.now() - start);
            } else {
              requestAnimationFrame(check);
            }
          };
          check();
        }),
    );

    expect(addMs).toBeLessThan(100);
    expect(toggleMs).toBeLessThan(100);
  });

  test('Mit reduzierter Bewegung ist die Animation abgeschaltet', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await openApp(page);
    await createList(page, 'Ruhig');
    await addItems(page, ['Milch']);
    await page.getByRole('checkbox', { name: 'Milch' }).click();
    const animation = await checkedRows(page).first().locator('.mark').evaluate((el) => getComputedStyle(el).animationDuration);
    expect(animation).toBe('0s');
    await context.close();
  });
});

test.describe('Einkaufs- und Bearbeiten-Modus', () => {
  test('Im Einkaufsmodus hakt Tippen nur ab; Bearbeiten ist nur über „⋯ → Bearbeiten“ erreichbar', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Modus');
    await addItems(page, ['Milch', 'Brot']);

    await expect(page.getByRole('button', { name: /bearbeiten$/ })).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Milch' }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(checkedRows(page)).toHaveText(['Milch']);

    await openMenuAction(page, 'Bearbeiten');
    await expect(page.getByTestId('edit-hint')).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByTestId('add-item-bar')).toHaveCount(0);

    await page.getByRole('button', { name: 'Brot bearbeiten' }).click();
    const sheet = page.getByTestId('item-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel('Name des Produkts')).toHaveValue('Brot');
    await sheet.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(sheet).toBeHidden();
    await expect(openRows(page)).toHaveText(['Brot']);
    await expect(checkedRows(page)).toHaveText(['Milch']);

    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByRole('checkbox')).toHaveCount(2);
    await expect(page.getByTestId('add-item-bar')).toBeVisible();
  });

  test('Produkt umbenennen und löschen überdauert ein Neuladen', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Bearbeiten');
    await addItems(page, ['Milch', 'Brot', 'Kaffee']);

    await openMenuAction(page, 'Bearbeiten');
    await page.getByRole('button', { name: 'Milch bearbeiten' }).click();
    const sheet = page.getByTestId('item-sheet');
    const field = sheet.getByLabel('Name des Produkts');
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('maxlength', '80');

    await field.fill('   ');
    await sheet.getByRole('button', { name: 'Speichern' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('Bitte gib einen Namen ein.');

    await field.fill('2× Milch');
    await field.press('Enter');
    await expect(sheet).toBeHidden();
    await expect(openRows(page)).toHaveText(['2× Milch', 'Brot', 'Kaffee']);

    await page.getByRole('button', { name: 'Brot bearbeiten' }).click();
    await sheet.getByRole('button', { name: 'Produkt löschen' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId('confirm-sheet')).toHaveCount(0);
    await expect(page.getByTestId('undo-toast')).toContainText('„Brot“ gelöscht.');
    await expect(openRows(page)).toHaveText(['2× Milch', 'Kaffee']);
    await expectSaved(page, 'Bearbeiten', { open: ['2× Milch', 'Kaffee'], checked: [] });

    await page.reload();
    await expect(openRows(page)).toHaveText(['2× Milch', 'Kaffee']);
    await expect(page.getByRole('checkbox', { name: '2× Milch' })).toBeVisible();
  });

  test('„Alle entfernen“ entfernt alle erledigten Produkte', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Aufräumen');
    await addItems(page, ['Milch', 'Brot', 'Kaffee', 'Butter']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await page.getByRole('checkbox', { name: 'Butter' }).click();
    await expect(checkedRows(page)).toHaveCount(2);

    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    await expect(page.getByTestId('confirm-sheet')).toHaveCount(0);
    await expect(page.getByTestId('undo-toast')).toContainText('2 erledigte Produkte entfernt.');
    await expect(page.getByTestId('checked-section')).toHaveCount(0);
    await expect(openRows(page)).toHaveText(['Milch', 'Kaffee']);
    await expectSaved(page, 'Aufräumen', { open: ['Milch', 'Kaffee'], checked: [] });

    await page.reload();
    await expect(openRows(page)).toHaveText(['Milch', 'Kaffee']);
    await expect(page.getByTestId('checked-section')).toHaveCount(0);
  });
});

test.describe('Zähler in der Übersicht', () => {
  test('Die Zähler stimmen nach jeder Aktion mit der Liste überein', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Drogerie');
    await goBack(page);
    await expect(counts(page, 'Drogerie')).toHaveText('Noch keine Produkte');

    await page.getByTestId('list-card').filter({ hasText: 'Drogerie' }).click();
    await addItems(page, ['Seife', 'Zahnpasta', 'Shampoo']);
    await goBack(page);
    await expect(counts(page, 'Drogerie')).toHaveText('3 offen');

    await page.getByTestId('list-card').filter({ hasText: 'Drogerie' }).click();
    await page.getByRole('checkbox', { name: 'Seife' }).click();
    await goBack(page);
    await expect(counts(page, 'Drogerie')).toHaveText('2 offen · 1 erledigt');

    await page.getByTestId('list-card').filter({ hasText: 'Drogerie' }).click();
    await page.getByRole('checkbox', { name: 'Zahnpasta' }).click();
    await page.getByRole('checkbox', { name: 'Shampoo' }).click();
    await goBack(page);
    await expect(counts(page, 'Drogerie')).toHaveText('Alles erledigt ✓');

    await page.getByTestId('list-card').filter({ hasText: 'Drogerie' }).click();
    await page.getByRole('checkbox', { name: 'Seife' }).click();
    await openMenuAction(page, 'Bearbeiten');
    await page.getByRole('button', { name: 'Seife bearbeiten' }).click();
    await page.getByTestId('item-sheet').getByRole('button', { name: 'Produkt löschen' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await goBack(page);
    await expect(counts(page, 'Drogerie')).toHaveText('Alles erledigt ✓');

    await page.getByTestId('list-card').filter({ hasText: 'Drogerie' }).click();
    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    await goBack(page);
    await expect(counts(page, 'Drogerie')).toHaveText('Noch keine Produkte');

    await page.reload();
    await expect(counts(page, 'Drogerie')).toHaveText('Noch keine Produkte');
  });

  test('Zähler werden nach dem Neuladen aus den gespeicherten Produkten berechnet', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Grillabend');
    await addItems(page, ['Würstchen', 'Kohle', 'Senf']);
    await page.getByRole('checkbox', { name: 'Kohle' }).click();
    await expectSaved(page, 'Grillabend', { open: ['Würstchen', 'Senf'], checked: ['Kohle'] });
    await goBack(page);
    await page.reload();
    await expect(counts(page, 'Grillabend')).toHaveText('2 offen · 1 erledigt');
  });

  test('Eine Produktänderung lässt die manuelle Reihenfolge der Übersicht unverändert', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Erste');
    await goBack(page);
    await createList(page, 'Zweite');
    await goBack(page);
    await expect(page.getByTestId('list-card')).toHaveText([/Zweite/, /Erste/]);
    await page.getByTestId('list-card').filter({ hasText: 'Erste' }).click();
    await addItems(page, ['Milch']);
    await goBack(page);
    await expect(page.getByTestId('list-card')).toHaveText([/Zweite/, /Erste/]);
    await expect(counts(page, 'Erste')).toHaveText('1 offen');
  });
});

test.describe('Lange Listen', () => {
  const fifty = Array.from({ length: 50 }, (_, i) => `Produkt ${String(i + 1).padStart(2, '0')}`);

  test('Scrollen durch 50 Produkte hakt kein Produkt ab', async ({ page, browserName }) => {
    await openApp(page);
    await createList(page, 'Groß');
    await addItems(page, fifty);
    await page.evaluate(() => window.scrollTo(0, 0));

    // Touch gestures across rows, scrolling the page while the finger moves.
    const moved = await page.evaluate(async () => {
      const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="open-section"] [data-testid="item-row"]')];
      const start = window.scrollY;
      // WebKit only offers the legacy factories and expects TouchList objects.
      const legacy = document as Document & {
        createTouch?: (view: Window, target: EventTarget, id: number, pageX: number, pageY: number, screenX: number, screenY: number) => Touch;
        createTouchList?: (...touches: Touch[]) => TouchList;
      };
      const touchEvent = (type: string, target: HTMLElement, x: number, y: number): TouchEvent | null => {
        const ended = type === 'touchend';
        try {
          const point = new Touch({ identifier: 1, target, clientX: x, clientY: y });
          const list = ended ? [] : [point];
          return new TouchEvent(type, { bubbles: true, cancelable: true, touches: list, targetTouches: list, changedTouches: [point] });
        } catch {
          if (!legacy.createTouch || !legacy.createTouchList) return null;
          const point = legacy.createTouch(window, target, 1, x, y + window.scrollY, x, y);
          const list = ended ? legacy.createTouchList() : legacy.createTouchList(point);
          const init = { bubbles: true, cancelable: true, touches: list, targetTouches: list, changedTouches: legacy.createTouchList(point) };
          return new TouchEvent(type, init as unknown as TouchEventInit);
        }
      };
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      let touches = 0;
      for (const row of rows.filter((_, i) => i % 5 === 0)) {
        const box = row.getBoundingClientRect();
        const x = box.left + box.width / 2;
        let y = box.top + box.height / 2;
        const touch = (type: string) => {
          const event = touchEvent(type, row, x, y);
          if (!event) return;
          touches++;
          row.dispatchEvent(event);
        };
        const pointer = (type: string) =>
          row.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
        pointer('pointerdown');
        touch('touchstart');
        for (let step = 0; step < 6; step++) {
          y -= 30;
          window.scrollBy(0, 30);
          pointer('pointermove');
          touch('touchmove');
          await frame();
        }
        pointer('pointerup');
        touch('touchend');
      }
      return { scrolled: window.scrollY - start, touches };
    });
    expect(moved.scrolled).toBeGreaterThan(0);
    expect(moved.touches).toBeGreaterThan(0);

    if (browserName === 'chromium') {
      // A real touch swipe through the browser's input pipeline.
      const cdp = await page.context().newCDPSession(page);
      const before = await page.evaluate(() => window.scrollY);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
      await send('touchStart', 500);
      for (let y = 480; y >= 150; y -= 30) await send('touchMove', y);
      await send('touchEnd', 150);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    } else {
      await page.mouse.move(200, 300);
      await page.mouse.wheel(0, 1500).catch(() => undefined);
    }

    await page.waitForTimeout(300);
    await expect(page.getByTestId('checked-section')).toHaveCount(0);
    await expect(openRows(page)).toHaveCount(50);
    await expectSaved(page, 'Groß', { open: fifty, checked: [] });

    if (browserName === 'webkit') {
      await page.getByRole('checkbox', { name: 'Produkt 50' }).tap();
      await expect(checkedRows(page)).toHaveText(['Produkt 50']);
    }
  });
});
