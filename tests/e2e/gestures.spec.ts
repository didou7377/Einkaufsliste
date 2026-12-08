import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addItems,
  checkedRows,
  createList,
  expectSaved,
  expectSavedListOrder,
  goBack,
  openApp,
  openMenuAction,
  openRows,
} from './helpers';

type Input = 'mouse' | 'touch';

const HOLD_MS = 800;
const SHORT_MS = 60;

async function centerOf(target: Locator) {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/**
 * Holds a finger or the mouse button on the element. Mouse and Chromium touch use real input;
 * WebKit gets touch pointer events followed by the click a browser sends after releasing.
 * `move` shifts the pointer right after pressing, like the start of a scroll or a slipping finger.
 */
async function press(
  page: Page,
  browserName: string,
  input: Input,
  target: Locator,
  holdMs = HOLD_MS,
  move: { x: number; y: number } = { x: 0, y: 0 },
) {
  const start = await centerOf(target);
  const moved = move.x !== 0 || move.y !== 0;
  if (input === 'mouse') {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    if (moved) await page.mouse.move(start.x + move.x, start.y + move.y, { steps: 4 });
    await page.waitForTimeout(holdMs);
    await page.mouse.up();
    return;
  }
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x, y: start.y }] });
    if (moved) {
      for (let i = 1; i <= 4; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: start.x + (move.x * i) / 4, y: start.y + (move.y * i) / 4 }],
        });
      }
    }
    await page.waitForTimeout(holdMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    return;
  }
  await target.evaluate(
    async (el, { x, y, holdMs, move }) => {
      const fire = (type: string, clientX: number, clientY: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 11,
            pointerType: 'touch',
            isPrimary: true,
            clientX,
            clientY,
          }),
        );
      fire('pointerdown', x, y);
      for (let i = 1; i <= 4 && (move.x || move.y); i++) fire('pointermove', x + (move.x * i) / 4, y + (move.y * i) / 4);
      await new Promise((resolve) => setTimeout(resolve, holdMs));
      fire('pointerup', x + move.x, y + move.y);
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
    },
    { x: start.x, y: start.y, holdMs, move },
  );
}

/** Drags from the centre of `handle` to `toY`, with the mouse or a finger. */
async function drag(page: Page, browserName: string, input: Input, handle: Locator, toY: number) {
  const start = await centerOf(handle);
  if (input === 'mouse') {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, toY, { steps: 12 });
    await page.mouse.up();
    return;
  }
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: start.x, y }] });
    await send('touchStart', start.y);
    for (let i = 1; i <= 12; i++) await send('touchMove', start.y + ((toY - start.y) * i) / 12);
    await send('touchEnd', toY);
    await cdp.detach();
    return;
  }
  await handle.evaluate(
    async (el, { x, from, to }) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const fire = (type: string, y: number) =>
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 12,
            pointerType: 'touch',
            isPrimary: true,
            clientX: x,
            clientY: y,
          }),
        );
      fire('pointerdown', from);
      for (let i = 1; i <= 12; i++) {
        fire('pointermove', from + ((to - from) * i) / 12);
        await frame();
      }
      fire('pointerup', to);
    },
    { x: start.x, from: start.y, to: toY },
  );
}

function card(page: Page, name: string) {
  return page.getByTestId('list-card').filter({ hasText: name });
}

function listHandle(page: Page, name: string) {
  return page.getByRole('button', { name: `${name} verschieben`, exact: true });
}

async function threeLists(page: Page) {
  await openApp(page);
  for (const name of ['Drogerie', 'Markt', 'Bäcker']) {
    await createList(page, name);
    await goBack(page);
  }
  await expect(page.getByTestId('list-card')).toHaveText([/Bäcker/, /Markt/, /Drogerie/]);
}

for (const input of ['mouse', 'touch'] as const) {
  const label = input === 'mouse' ? 'Maus' : 'Touch';

  test.describe(`Gesten per ${label}`, () => {
    test('Langer Druck auf ein Produkt öffnet nur die Bearbeitung genau dieses Produkts', async ({ page, browserName }) => {
      await openApp(page);
      await createList(page, 'Gesten');
      await addItems(page, ['Milch', 'Brot', 'Käse']);
      await page.getByRole('checkbox', { name: 'Käse' }).click();
      await expect(checkedRows(page)).toHaveText(['Käse']);

      await press(page, browserName, input, page.getByRole('checkbox', { name: 'Brot' }));
      const sheet = page.getByTestId('item-sheet');
      await expect(sheet).toBeVisible();
      await expect(sheet.getByLabel('Name des Produkts')).toHaveValue('Brot');
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      // The click that ends the press neither checks the product nor closes the sheet.
      await page.waitForTimeout(300);
      await expect(sheet).toBeVisible();
      await expect(page.getByRole('checkbox', { name: 'Brot' })).toHaveAttribute('aria-checked', 'false');

      await sheet.getByLabel('Name des Produkts').fill('Vollkornbrot');
      await sheet.getByRole('button', { name: 'Speichern' }).click();
      await expect(sheet).toBeHidden();
      await expect(openRows(page)).toHaveText(['Milch', 'Vollkornbrot']);

      // Checked products open their own editor as well.
      await press(page, browserName, input, page.getByRole('checkbox', { name: 'Käse' }));
      await expect(page.getByTestId('item-sheet').getByLabel('Name des Produkts')).toHaveValue('Käse');
      await page.getByTestId('item-sheet').getByRole('button', { name: 'Abbrechen' }).click();
      await expect(checkedRows(page)).toHaveText(['Käse']);
      await expectSaved(page, 'Gesten', { open: ['Milch', 'Vollkornbrot'], checked: ['Käse'] });
    });

    test('Ein kurzer Druck auf ein Produkt hakt es ab und öffnet keine Bearbeitung', async ({ page, browserName }) => {
      await openApp(page);
      await createList(page, 'Kurz');
      await addItems(page, ['Milch', 'Brot']);
      await press(page, browserName, input, page.getByRole('checkbox', { name: 'Brot' }), SHORT_MS);
      await expect(checkedRows(page)).toHaveText(['Brot']);
      await page.waitForTimeout(HOLD_MS);
      await expect(page.getByTestId('item-sheet')).toHaveCount(0);
    });

    test('Bewegen während des Drückens bricht ab, ohne zu bearbeiten oder abzuhaken', async ({ page, browserName }) => {
      await openApp(page);
      await createList(page, 'Scrollen');
      await addItems(page, ['Milch', 'Brot']);
      const milch = page.getByRole('checkbox', { name: 'Milch' });

      // Within the row, so the browser still sends a click on release.
      await press(page, browserName, input, milch, HOLD_MS, { x: 40, y: 0 });
      await page.waitForTimeout(300);
      await expect(page.getByTestId('item-sheet')).toHaveCount(0);
      await expect(milch).toHaveAttribute('aria-checked', 'false');
      await expect(openRows(page)).toHaveText(['Milch', 'Brot']);
      await expect(checkedRows(page)).toHaveCount(0);

      await press(page, browserName, input, milch, HOLD_MS, { x: 0, y: 40 });
      await page.waitForTimeout(300);
      await expect(page.getByTestId('item-sheet')).toHaveCount(0);
      await expect(openRows(page)).toHaveText(['Milch', 'Brot']);
      await expect(checkedRows(page)).toHaveCount(0);

      // A short, still click right afterwards checks the product as usual.
      await press(page, browserName, input, milch, SHORT_MS);
      await expect(checkedRows(page)).toHaveText(['Milch']);
      await expect(page.getByTestId('item-sheet')).toHaveCount(0);
      await expectSaved(page, 'Scrollen', { open: ['Brot'], checked: ['Milch'] });
    });

    test('Klick öffnet eine Liste, langer Druck öffnet ihre Bearbeitung', async ({ page, browserName }) => {
      await threeLists(page);

      await press(page, browserName, input, card(page, 'Markt').getByTestId('list-open'), SHORT_MS);
      await expect(page.getByTestId('list-title')).toHaveText('Markt');
      await goBack(page);

      await press(page, browserName, input, card(page, 'Markt').getByTestId('list-open'));
      const sheet = page.getByTestId('list-sheet');
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('heading', { name: 'Liste bearbeiten' })).toBeVisible();
      await expect(sheet.getByLabel('Name der Liste')).toHaveValue('Markt');
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await page.waitForTimeout(300);
      await expect(sheet).toBeVisible();
      await expect(page).toHaveURL(/#\/$/);
      await expect(page.getByTestId('overview')).toBeVisible();

      await sheet.getByLabel('Name der Liste').fill('Wochenmarkt');
      await sheet.getByRole('button', { name: 'Speichern' }).click();
      await expect(sheet).toBeHidden();
      await expect(page.getByTestId('list-card')).toHaveText([/Bäcker/, /Wochenmarkt/, /Drogerie/]);

      await press(page, browserName, input, card(page, 'Drogerie').getByTestId('list-open'));
      await page.getByTestId('list-sheet').getByRole('button', { name: 'Liste löschen' }).click();
      const confirm = page.getByTestId('confirm-sheet');
      await expect(confirm).toContainText('„Drogerie“ und alle Produkte darin werden dauerhaft gelöscht.');
      await confirm.getByRole('button', { name: 'Liste löschen' }).click();
      await expect(page.getByTestId('list-card')).toHaveText([/Bäcker/, /Wochenmarkt/]);
      await expectSavedListOrder(page, ['Bäcker', 'Wochenmarkt']);

      await page.reload();
      await expect(page.getByTestId('list-card')).toHaveText([/Bäcker/, /Wochenmarkt/]);
    });

    test('Ziehen an der Ziehfläche sortiert Listen dauerhaft, ohne sie zu öffnen oder zu bearbeiten', async ({
      page,
      browserName,
    }) => {
      await threeLists(page);
      const handle = listHandle(page, 'Drogerie');
      const handleBox = await handle.boundingBox();
      const cardBox = await card(page, 'Drogerie').boundingBox();
      expect(handleBox!.width).toBeGreaterThanOrEqual(44);
      expect(handleBox!.height).toBeGreaterThanOrEqual(44);
      // The drag area sits at the right edge of the card.
      expect(Math.abs(handleBox!.x + handleBox!.width - (cardBox!.x + cardBox!.width))).toBeLessThanOrEqual(1);
      await expect(handle).toHaveCSS('touch-action', 'none');

      const firstTop = (await card(page, 'Bäcker').boundingBox())!.y;
      await drag(page, browserName, input, handle, firstTop + 5);
      await expect(page.getByTestId('list-card')).toHaveText([/Drogerie/, /Bäcker/, /Markt/]);
      await page.waitForTimeout(HOLD_MS);
      await expect(page).toHaveURL(/#\/$/);
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(page.locator('.sort-active')).toHaveCount(0);

      const lastBox = (await card(page, 'Markt').boundingBox())!;
      await drag(page, browserName, input, listHandle(page, 'Bäcker'), lastBox.y + lastBox.height - 5);
      await expect(page.getByTestId('list-card')).toHaveText([/Drogerie/, /Markt/, /Bäcker/]);
      await expectSavedListOrder(page, ['Drogerie', 'Markt', 'Bäcker']);

      await page.reload();
      await expect(page.getByTestId('list-card')).toHaveText([/Drogerie/, /Markt/, /Bäcker/]);
    });
  });
}

test.describe('Gesten per Tastatur und Abgrenzung', () => {
  test('Kontextmenü-Taste öffnet die Bearbeitung von Produkt und Liste', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Tastatur');
    await addItems(page, ['Milch', 'Brot']);
    await page.getByRole('checkbox', { name: 'Brot' }).focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByTestId('item-sheet').getByLabel('Name des Produkts')).toHaveValue('Brot');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('item-sheet')).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Brot' })).toBeFocused();

    await goBack(page);
    await page.getByTestId('list-open').focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByTestId('list-sheet').getByLabel('Name der Liste')).toHaveValue('Tastatur');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('list-open')).toBeFocused();
  });

  test('Listen lassen sich per Tastatur am Griff verschieben und mit Escape unverändert lassen', async ({ page }) => {
    await threeLists(page);
    await listHandle(page, 'Drogerie').focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('list-sort-status')).toContainText('„Drogerie“ aufgenommen, Position 3 von 3');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('list-card')).toHaveText([/Bäcker/, /Markt/, /Drogerie/]);

    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('list-card')).toHaveText([/Drogerie/, /Bäcker/, /Markt/]);
    await expect(page.getByTestId('list-sort-status')).toHaveText('„Drogerie“ abgelegt auf Position 1 von 3.');
    await expect(listHandle(page, 'Drogerie')).toBeFocused();
    await expect(page).toHaveURL(/#\/$/);
    await expectSavedListOrder(page, ['Drogerie', 'Bäcker', 'Markt']);

    await page.reload();
    await expect(page.getByTestId('list-card')).toHaveText([/Drogerie/, /Bäcker/, /Markt/]);
  });

  test('Ein Klick auf die Ziehfläche öffnet weder Liste noch Bearbeitung', async ({ page }) => {
    await threeLists(page);
    await listHandle(page, 'Markt').click();
    await page.waitForTimeout(HOLD_MS);
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.getByTestId('list-card')).toHaveText([/Bäcker/, /Markt/, /Drogerie/]);
  });

  test('Im Bearbeiten-Modus öffnet ein langer Druck das Produkt genau einmal', async ({ page, browserName }) => {
    await openApp(page);
    await createList(page, 'Modus');
    await addItems(page, ['Milch']);
    await openMenuAction(page, 'Bearbeiten');
    await press(page, browserName, 'mouse', page.getByRole('button', { name: 'Milch bearbeiten' }));
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await page.waitForTimeout(300);
    await expect(page.getByTestId('item-sheet')).toBeVisible();
  });
});
