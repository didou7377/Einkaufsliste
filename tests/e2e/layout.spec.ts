import { expect, test, type Page } from '@playwright/test';
import { addField, addItems, createList, goBack, openApp, openMenuAction } from './helpers';

const INTERACTIVE = 'button, a[href], input, select, textarea, [role="menuitem"], [tabindex]:not([tabindex="-1"])';

async function expectTouchTargets(page: Page) {
  const tooSmall = await page.locator(INTERACTIVE).evaluateAll((elements) =>
    elements
      .filter((el) => {
        const style = getComputedStyle(el);
        return style.visibility !== 'hidden' && style.display !== 'none' && (el as HTMLElement).offsetParent !== null;
      })
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return { label: el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName, w: rect.width, h: rect.height };
      })
      .filter((r) => r.w < 44 || r.h < 44),
  );
  expect(tooSmall).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Mobile Bedienung und Gestaltung', () => {
  for (const viewport of [
    { width: 375, height: 667 },
    { width: 430, height: 932 },
  ]) {
    test(`„Neue Liste“ liegt im unteren Drittel bei ${viewport.width} × ${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openApp(page);
      const box = await page.getByRole('button', { name: 'Neue Liste' }).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual((viewport.height * 2) / 3);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);

      for (let i = 1; i <= 8; i++) {
        await createList(page, `Liste ${i}`);
        await goBack(page);
      }
      const boxWithLists = await page.getByRole('button', { name: 'Neue Liste' }).boundingBox();
      expect(boxWithLists!.y).toBeGreaterThanOrEqual((viewport.height * 2) / 3);
    });
  }

  for (const viewport of [
    { width: 375, height: 667 },
    { width: 430, height: 932 },
  ]) {
    test(`Eingabeleiste liegt im unteren Drittel bei ${viewport.width} × ${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openApp(page);
      await createList(page, 'Leiste');
      const bar = page.getByTestId('add-item-bar');
      for (const box of [await bar.boundingBox(), await addField(page).boundingBox()]) {
        expect(box).not.toBeNull();
        expect(box!.y).toBeGreaterThanOrEqual((viewport.height * 2) / 3);
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
      }

      await addItems(page, Array.from({ length: 20 }, (_, i) => `Produkt ${i + 1}`));
      const box = await addField(page).boundingBox();
      expect(box!.y).toBeGreaterThanOrEqual((viewport.height * 2) / 3);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);

      // The last product must not end up hidden behind the bar.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const last = await page.getByTestId('item-row').last().boundingBox();
      const barBox = await bar.boundingBox();
      expect(last!.y + last!.height).toBeLessThanOrEqual(barBox!.y);
    });
  }

  test('Produktzeilen und Aktionen der Detailansicht sind mindestens 44 × 44 groß', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Zeilen');
    await addItems(page, ['Milch', 'Brot']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await expectTouchTargets(page);
    const rowHeight = await page.getByTestId('item-row').first().evaluate((el) => el.getBoundingClientRect().height);
    expect(rowHeight).toBeGreaterThanOrEqual(56);

    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    await expect(page.getByTestId('undo-toast')).toBeVisible();
    await expectTouchTargets(page);

    await openMenuAction(page, 'Bearbeiten');
    await expectTouchTargets(page);
    await page.getByRole('button', { name: 'Milch bearbeiten' }).click();
    await expectTouchTargets(page);
    await page.getByTestId('item-sheet').getByRole('button', { name: 'Produkt löschen' }).click();
    await expect(page.getByTestId('undo-toast')).toBeVisible();
    await expectTouchTargets(page);
  });

  test('Alle interaktiven Elemente sind mindestens 44 × 44 groß', async ({ page }) => {
    await openApp(page);
    await expectTouchTargets(page);

    await page.getByRole('button', { name: 'Neue Liste' }).click();
    await expectTouchTargets(page);
    await page.getByTestId('name-sheet').getByLabel('Name der Liste').fill('Prüfliste');
    await page.getByRole('button', { name: 'Anlegen' }).click();
    await expect(page.getByTestId('list-detail')).toBeVisible();
    await expectTouchTargets(page);

    await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
    await expectTouchTargets(page);
    await page.getByRole('menuitem', { name: 'Liste löschen' }).click();
    await expectTouchTargets(page);
    await page.getByTestId('confirm-sheet').getByRole('button', { name: 'Abbrechen' }).click();

    await goBack(page);
    await expectTouchTargets(page);

    await page.getByRole('button', { name: 'Sicherung' }).click();
    await expect(page.getByTestId('backup-current')).toBeVisible();
    await expectTouchTargets(page);
  });

  test('Kein horizontales Scrollen zwischen 320 und 430 Pixel Breite', async ({ page }) => {
    const longName = 'Sehr-langer-Listenname-ohne-Leerzeichen-der-umbrechen-muss-xx';
    await openApp(page);
    await createList(page, longName.slice(0, 60));
    for (const width of [320, 360, 375, 390, 393, 414, 430]) {
      await page.setViewportSize({ width, height: 700 });
      await expectNoHorizontalScroll(page);
    }
    await goBack(page);
    for (const width of [320, 375, 430]) {
      await page.setViewportSize({ width, height: 700 });
      await expectNoHorizontalScroll(page);
    }
    await page.getByRole('button', { name: 'Neue Liste' }).click();
    await page.setViewportSize({ width: 320, height: 568 });
    await expectNoHorizontalScroll(page);
  });

  test('Kein horizontales Scrollen mit langen Produktnamen', async ({ page }) => {
    await openApp(page);
    await createList(page, 'Breite');
    await addItems(page, ['Produktname-ohne-Leerzeichen-'.repeat(3).slice(0, 80), 'Kurz']);
    await page.getByRole('checkbox', { name: 'Kurz' }).click();
    for (const width of [320, 360, 375, 393, 430]) {
      await page.setViewportSize({ width, height: 700 });
      await expectNoHorizontalScroll(page);
    }
  });

  test('Eingabefelder haben mindestens 16 px Schriftgröße', async ({ page }) => {
    const expectFontSizes = async () => {
      const sizes = await page.locator('input, textarea, select').evaluateAll((els) =>
        els.map((el) => parseFloat(getComputedStyle(el).fontSize)),
      );
      expect(sizes.length).toBeGreaterThan(0);
      for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16);
    };
    await openApp(page);
    await page.getByRole('button', { name: 'Neue Liste' }).click();
    await expect(page.getByRole('dialog').getByRole('textbox')).toBeVisible();
    await expectFontSizes();
    await page.getByRole('button', { name: 'Anlegen' }).click();
    await expect(addField(page)).toBeVisible();
    await expectFontSizes();
    await addItems(page, ['Milch']);
    await openMenuAction(page, 'Bearbeiten');
    await page.getByRole('button', { name: 'Milch bearbeiten' }).click();
    await expect(page.getByRole('dialog').getByRole('textbox').first()).toBeVisible();
    await expectFontSizes();
  });

  test('Viewport-Meta unterstützt Safe Areas', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  });
});

test.describe('Farbschema', () => {
  test('Heller Modus nutzt helle Tokens', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    await openApp(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(245, 246, 244)');
    await context.close();
  });

  test('Dunkelmodus folgt der Systemeinstellung', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    const page = await context.newPage();
    await openApp(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(17, 19, 18)');
    expect(await page.evaluate(() => getComputedStyle(document.body).color)).toBe('rgb(242, 244, 243)');
    await context.close();
  });
});

test.describe('Vorschau', () => {
  test('Die Vorschau sendet eine CSP und lässt sich in eine Vorschauansicht einbetten', async ({ page, baseURL }) => {
    const response = await page.request.get(baseURL!);
    const csp = response.headers()['content-security-policy'];
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('frame-ancestors');

    await page.setContent(`<iframe src="${baseURL}" style="width:375px;height:667px;border:0"></iframe>`);
    const frame = page.frameLocator('iframe');
    await expect(frame.getByRole('heading', { name: 'Meine Listen' })).toBeVisible();
    await expect(frame.getByRole('button', { name: 'Neue Liste' })).toBeVisible();
  });
});

test('Es werden keine Anfragen an Drittanbieter-Domains gestellt', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (new URL(url).origin !== origin) foreign.push(url);
  });

  await openApp(page);
  await createList(page, 'Netzwerkprüfung');
  await page.reload();
  await goBack(page);
  await page.waitForLoadState('networkidle');
  expect(foreign).toEqual([]);
});
