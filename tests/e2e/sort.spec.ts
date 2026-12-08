import { expect, test, type Page } from '@playwright/test';
import { addItems, checkedRows, createList, expectSaved, openApp, openMenuAction, openRows } from './helpers';

function handle(page: Page, name: string) {
  return page.getByRole('button', { name: `${name} verschieben`, exact: true });
}

async function center(page: Page, name: string) {
  const box = await handle(page, name).boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

async function rowTop(page: Page, index: number) {
  const box = await openRows(page).nth(index).boundingBox();
  return box!.y;
}

async function dragWithMouse(page: Page, name: string, toY: number) {
  const start = await center(page, name);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, toY, { steps: 12 });
  await page.mouse.up();
}

/** A touch drag: real touch input in Chromium, touch pointer events in WebKit. */
async function dragWithTouch(page: Page, browserName: string, name: string, toY: number) {
  const start = await center(page, name);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: start.x, y }] });
    await send('touchStart', start.y);
    const steps = 12;
    for (let i = 1; i <= steps; i++) await send('touchMove', start.y + ((toY - start.y) * i) / steps);
    await send('touchEnd', toY);
    await cdp.detach();
    return;
  }
  await handle(page, name).evaluate(
    async (el, { x, from, to }) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const fire = (type: string, y: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 7,
            pointerType: 'touch',
            isPrimary: true,
            clientX: x,
            clientY: y,
          }),
        );
      fire('pointerdown', from);
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        fire('pointermove', from + ((to - from) * i) / steps);
        await frame();
      }
      fire('pointerup', to);
    },
    { x: start.x, from: start.y, to: toY },
  );
}

test.describe('Drag-and-drop am Griff', () => {
  test('Offene Produkte haben einen Griff, erledigte und der Bearbeiten-Modus nicht', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Griff');
    await addItems(page, ['Milch', 'Brot', 'Käse']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();

    await expect(page.getByTestId('open-section').getByTestId('drag-handle')).toHaveCount(2);
    await expect(page.getByTestId('checked-section').getByTestId('drag-handle')).toHaveCount(0);
    await expect(handle(page, 'Milch')).toHaveCSS('touch-action', 'none');
    await expect(handle(page, 'Milch')).toHaveAttribute('aria-describedby', 'drag-help');
    const box = await handle(page, 'Milch').boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await openMenuAction(page, 'Bearbeiten');
    await expect(page.getByTestId('drag-handle')).toHaveCount(0);
  });

  test('Per Maus ändert Ziehen am Griff die Reihenfolge dauerhaft', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Maus');
    await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);

    await dragWithMouse(page, 'Tomaten', (await rowTop(page, 0)) + 5);
    await expect(openRows(page)).toHaveText(['Tomaten', 'Milch', 'Brot', 'Käse']);

    const lastBox = await openRows(page).nth(3).boundingBox();
    await dragWithMouse(page, 'Milch', lastBox!.y + lastBox!.height - 5);
    await expect(openRows(page)).toHaveText(['Tomaten', 'Brot', 'Käse', 'Milch']);
    await expect(page.locator('.sort-active')).toHaveCount(0);
    await expect(page.getByTestId('sort-status')).toHaveText('„Milch“ abgelegt auf Position 4 von 4.');

    await expectSaved(page, 'Maus', { open: ['Tomaten', 'Brot', 'Käse', 'Milch'], checked: [] });
    await page.reload();
    await expect(openRows(page)).toHaveText(['Tomaten', 'Brot', 'Käse', 'Milch']);
  });

  test('Per Touch ändert Ziehen am Griff die Reihenfolge dauerhaft', async ({ page, browserName }) => {
    await openApp(page);
    await createList(page, 'Touch');
    await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);

    await dragWithTouch(page, browserName, 'Tomaten', (await rowTop(page, 0)) + 5);
    await expect(openRows(page)).toHaveText(['Tomaten', 'Milch', 'Brot', 'Käse']);
    await expect(checkedRows(page)).toHaveCount(0);

    await expectSaved(page, 'Touch', { open: ['Tomaten', 'Milch', 'Brot', 'Käse'], checked: [] });
    await page.reload();
    await expect(openRows(page)).toHaveText(['Tomaten', 'Milch', 'Brot', 'Käse']);
  });

  test('Ziehen auf der Zeile statt am Griff verschiebt nichts', async ({ page, browserName }) => {
    await openApp(page);
    await createList(page, 'Nur Griff');
    await addItems(page, ['Milch', 'Brot', 'Tomaten']);

    const row = await openRows(page).nth(2).boundingBox();
    const x = row!.x + row!.width / 3;
    const fromY = row!.y + row!.height / 2;
    const toY = (await rowTop(page, 0)) + 5;

    await openRows(page).nth(2).evaluate(
      async (el, { x, from, to }) => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        const fire = (type: string, y: number) =>
          el.dispatchEvent(
            new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }),
          );
        fire('pointerdown', from);
        for (let i = 1; i <= 10; i++) {
          fire('pointermove', from + ((to - from) * i) / 10);
          await frame();
        }
        fire('pointerup', to);
      },
      { x, from: fromY, to: toY },
    );
    await expect(page.locator('.sort-active')).toHaveCount(0);
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Tomaten']);

    if (browserName === 'chromium') {
      await page.mouse.move(x, fromY);
      await page.mouse.down();
      await page.mouse.move(x, toY, { steps: 10 });
      await expect(page.locator('.sort-active')).toHaveCount(0);
      await page.mouse.up();
      await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Tomaten']);
    }
    await expectSaved(page, 'Nur Griff', { open: ['Milch', 'Brot', 'Tomaten'], checked: [] });
  });

  test('Am unteren Rand scrollt die Liste beim Ziehen automatisch', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Lang');
    const names = Array.from({ length: 30 }, (_, i) => `Produkt ${String(i + 1).padStart(2, '0')}`);
    await addItems(page, names);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    const start = await center(page, 'Produkt 01');
    const bar = await page.getByTestId('add-item-bar').boundingBox();
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, bar!.y - 8, { steps: 10 });
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBeGreaterThan(200);
    await page.mouse.up();

    const order = await openRows(page).allTextContents();
    const index = order.map((t) => t.trim()).indexOf('Produkt 01');
    expect(index).toBeGreaterThan(5);
    await expect.poll(async () => (await openRows(page).allTextContents()).length).toBe(30);
  });
});

test.describe('Tastaturbedienung des Griffs', () => {
  test('Leertaste nimmt auf, Pfeiltasten verschieben, Enter legt ab, Escape bricht ab', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Tastatur');
    await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);
    const status = page.getByTestId('sort-status');
    await expect(status).toHaveAttribute('aria-live', 'assertive');

    await handle(page, 'Käse').focus();
    await page.keyboard.press('Space');
    await expect(status).toContainText('„Käse“ aufgenommen, Position 4 von 4.');
    await page.keyboard.press('ArrowUp');
    await expect(status).toHaveText('„Käse“: Position 3 von 4.');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(status).toHaveText('„Käse“: Position 1 von 4.');
    await expect(openRows(page)).toHaveText(['Milch', 'Brot', 'Tomaten', 'Käse']);
    await page.keyboard.press('Enter');
    await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Brot', 'Tomaten']);
    await expect(status).toHaveText('„Käse“ abgelegt auf Position 1 von 4.');
    await expect(handle(page, 'Käse')).toBeFocused();

    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(status).toHaveText('Verschieben abgebrochen. „Käse“ bleibt auf Position 1 von 4.');
    await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Brot', 'Tomaten']);
    await expect(page.locator('.sort-active')).toHaveCount(0);
    expect(await openRows(page).evaluateAll((rows) => rows.map((r) => r.closest('li')!.style.transform))).toEqual(['', '', '', '']);

    await handle(page, 'Brot').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Tomaten', 'Brot']);
    await expect(handle(page, 'Brot')).toBeFocused();

    await expectSaved(page, 'Tastatur', { open: ['Käse', 'Milch', 'Tomaten', 'Brot'], checked: [] });
    await page.reload();
    await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Tomaten', 'Brot']);
  });
});

test.describe('Sortiermodus', () => {
  test('▲/▼ verschieben um genau eine Position; Ränder sind deaktiviert', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Pfeile');
    await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Kaffee']);
    await page.getByRole('checkbox', { name: 'Kaffee' }).click();

    await openMenuAction(page, 'Sortieren');
    const sortRows = page.getByTestId('sort-row');
    await expect(page.getByTestId('list-title')).toHaveText('Sortieren');
    await expect(sortRows).toHaveText(['Milch', 'Brot', 'Tomaten']);
    await expect(page.getByTestId('add-item-bar')).toHaveCount(0);
    await expect(page.getByTestId('checked-section')).toHaveCount(0);
    await expect(page.getByText('Mit den Pfeilen änderst du die Reihenfolge. Nach „Fertig“ kannst du Zeilen auch am Griff ≡ ziehen.')).toBeVisible();

    const up = (name: string) => page.getByRole('button', { name: `${name} nach oben` });
    const down = (name: string) => page.getByRole('button', { name: `${name} nach unten` });
    await expect(up('Milch')).toBeDisabled();
    await expect(down('Tomaten')).toBeDisabled();
    await expect(down('Milch')).toBeEnabled();
    for (const button of [up('Milch'), down('Milch'), up('Brot')]) {
      const box = await button.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    await down('Milch').click();
    await expect(sortRows).toHaveText(['Brot', 'Milch', 'Tomaten']);
    await up('Tomaten').click();
    await expect(sortRows).toHaveText(['Brot', 'Tomaten', 'Milch']);
    await expect(down('Milch')).toBeDisabled();
    await expect(up('Brot')).toBeDisabled();
    await expect(page.getByTestId('sort-status')).toHaveText('„Tomaten“ ist jetzt auf Position 2 von 3.');

    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(openRows(page)).toHaveText(['Brot', 'Tomaten', 'Milch']);
    await expect(checkedRows(page)).toHaveText(['Kaffee']);
    await expect(page.getByTestId('add-item-bar')).toBeVisible();

    await expectSaved(page, 'Pfeile', { open: ['Brot', 'Tomaten', 'Milch'], checked: ['Kaffee'] });
    await page.reload();
    await expect(openRows(page)).toHaveText(['Brot', 'Tomaten', 'Milch']);
  });

  test('Per Tastatur bleibt der Fokus auf dem Pfeil des verschobenen Produkts', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Fokus');
    await addItems(page, ['Milch', 'Brot', 'Tomaten']);
    await openMenuAction(page, 'Sortieren');

    await page.getByRole('button', { name: 'Tomaten nach oben' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('sort-row')).toHaveText(['Milch', 'Tomaten', 'Brot']);
    await expect(page.getByRole('button', { name: 'Tomaten nach oben' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('sort-row')).toHaveText(['Tomaten', 'Milch', 'Brot']);
    await expect(page.getByRole('button', { name: 'Tomaten nach unten' })).toBeFocused();
  });

  test('Ohne offene Produkte zeigt der Sortiermodus einen Hinweis', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Leer');
    await openMenuAction(page, 'Sortieren');
    await expect(page.getByTestId('sort-empty')).toHaveText('Es gibt keine offenen Produkte zum Sortieren.');
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByTestId('detail-empty')).toBeVisible();
  });
});

test('Erledigte Produkte behalten beim Reaktivieren nach dem Umsortieren eine konsistente Position', async ({ page }) => {
  await openApp(page);
  await createList(page, 'Konsistent');
  await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);
  await page.getByRole('checkbox', { name: 'Brot' }).click();

  await openMenuAction(page, 'Sortieren');
  await page.getByRole('button', { name: 'Käse nach oben' }).click();
  await page.getByRole('button', { name: 'Käse nach oben' }).click();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Tomaten']);

  await page.getByRole('checkbox', { name: 'Brot' }).click();
  await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Brot', 'Tomaten']);

  await expectSaved(page, 'Konsistent', { open: ['Käse', 'Milch', 'Brot', 'Tomaten'], checked: [] });
  await page.reload();
  await expect(openRows(page)).toHaveText(['Käse', 'Milch', 'Brot', 'Tomaten']);
});
