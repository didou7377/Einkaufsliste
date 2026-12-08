import { expect, test, type Page } from '@playwright/test';
import {
  addItems,
  checkedRows,
  createList,
  expectSaved,
  goBack,
  openApp,
  openMenuAction,
  openRows,
} from './helpers';

function releaseServerUrl(): string {
  return `http://127.0.0.1:${(Number(process.env.E2E_PORT) || 4319) + 1}/`;
}

/** Waits until the service worker has precached everything and controls the page. */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await page.reload();
  }
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

function readPngSize(bytes: number[]): { width: number; height: number } {
  const view = new DataView(new Uint8Array(bytes).buffer);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

test.describe('Installierbarkeit', () => {
  test('Manifest, Icons und Apple-Touch-Icon sind vollständig', async ({ page, request }) => {
    await openApp(page);
    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestHref).toBe('./manifest.webmanifest');
    const manifestResponse = await request.get(manifestHref!);
    expect(manifestResponse.ok()).toBe(true);
    const manifest = await manifestResponse.json();
    expect(manifest).toMatchObject({
      name: 'Einkauf – Einkaufslisten',
      short_name: 'Einkauf',
      lang: 'de',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#F5F6F4',
      theme_color: '#F5F6F4',
    });

    const icons = manifest.icons as { src: string; sizes: string; type: string; purpose: string }[];
    for (const [sizes, purpose] of [
      ['192x192', 'any'],
      ['512x512', 'any'],
      ['512x512', 'maskable'],
    ]) {
      const icon = icons.find((entry) => entry.sizes === sizes && entry.purpose === purpose);
      expect(icon, `${sizes} ${purpose}`).toBeDefined();
      const response = await request.get(icon!.src);
      expect(response.headers()['content-type']).toContain('image/png');
      const [width, height] = sizes.split('x').map(Number);
      expect(readPngSize([...(await response.body())])).toEqual({ width, height });
    }

    const appleIcon = page.locator('link[rel="apple-touch-icon"]');
    await expect(appleIcon).toHaveAttribute('href', './icons/apple-touch-icon.png');
    const appleResponse = await request.get('./icons/apple-touch-icon.png');
    expect(readPngSize([...(await appleResponse.body())])).toEqual({ width: 180, height: 180 });
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Einkauf');
  });

  test('Chrome meldet keine Installierbarkeitsfehler', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Die Installierbarkeitsprüfung (wie Lighthouse) gibt es nur in Chromium.');
    await openApp(page);
    await waitForServiceWorker(page);
    const cdp = await page.context().newCDPSession(page);
    const manifest = await cdp.send('Page.getAppManifest');
    expect(manifest.errors).toEqual([]);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);
  });
});

test.describe('Offline-Betrieb', () => {
  test('Nach dem ersten Laden funktioniert die App vollständig ohne Netz', async ({ page, context }) => {
    await openApp(page);
    await waitForServiceWorker(page);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Meine Listen' })).toBeVisible();

    // Phase 1: Listen anlegen, umbenennen, löschen
    await createList(page, 'Offline');
    await openMenuAction(page, 'Liste umbenennen');
    await page.getByTestId('name-sheet').getByLabel('Name der Liste').fill('Offline-Einkauf');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByRole('heading', { name: 'Offline-Einkauf' })).toBeVisible();

    // Phase 2: Produkte eintragen, abhaken, bearbeiten, „Alle entfernen“
    await addItems(page, ['Milch', 'Brot', 'Tomaten', 'Käse']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await expect(checkedRows(page)).toHaveText(['Brot']);
    await openMenuAction(page, 'Bearbeiten');
    await page.getByRole('button', { name: 'Käse bearbeiten' }).click();
    await page.getByTestId('item-sheet').getByLabel('Name des Produkts').fill('Bergkäse');
    await page.getByTestId('item-sheet').getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(openRows(page)).toHaveText(['Milch', 'Tomaten', 'Bergkäse']);

    // Phase 3: Umsortieren im Sortiermodus
    await openMenuAction(page, 'Sortieren');
    await page.getByRole('button', { name: 'Tomaten nach oben' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(openRows(page)).toHaveText(['Tomaten', 'Milch', 'Bergkäse']);

    await page.getByRole('button', { name: 'Alle entfernen' }).click();
    await expect(checkedRows(page)).toHaveCount(0);
    await expectSaved(page, 'Offline-Einkauf', { open: ['Tomaten', 'Milch', 'Bergkäse'], checked: [] });

    // Neuladen der Detailansicht und der Übersicht ohne Netz
    await page.reload();
    await expect(openRows(page)).toHaveText(['Tomaten', 'Milch', 'Bergkäse']);
    await goBack(page);
    await expect(page.getByTestId('list-card').filter({ hasText: 'Offline-Einkauf' })).toContainText('3 offen');

    await openList(page, 'Offline-Einkauf');
    await openMenuAction(page, 'Liste löschen');
    await page.getByTestId('confirm-sheet').getByRole('button', { name: 'Liste löschen' }).click();
    await expect(page.getByTestId('overview-empty')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('overview-empty')).toBeVisible();
  });
});

async function openList(page: Page, name: string) {
  await page.getByTestId('list-card').filter({ hasText: name }).click();
  await expect(page.getByTestId('list-detail')).toBeVisible();
}

test.describe('Update-Hinweis', () => {
  test('Eine neue Version wird angeboten, „Neu laden“ aktiviert sie und alle Daten bleiben erhalten', async ({
    page,
  }, testInfo) => {
    const scope = `t${testInfo.workerIndex}-${testInfo.project.name.replace(/\W+/g, '')}-${Date.now()}`;
    const appUrl = `${releaseServerUrl()}${scope}/`;
    await page.goto(appUrl);
    await expect(page.getByTestId('overview')).toBeVisible();
    await waitForServiceWorker(page);
    await expect(page.locator('meta[name="einkauf-release"]')).toHaveCount(0);

    await createList(page, 'Vor dem Update');
    await addItems(page, ['Milch', 'Brot']);
    await page.getByRole('checkbox', { name: 'Brot' }).click();
    await expectSaved(page, 'Vor dem Update', { open: ['Milch'], checked: ['Brot'] });
    await expect(page.getByTestId('update-banner')).toHaveCount(0);

    const published = await page.request.post(`${releaseServerUrl()}__release/${scope}`);
    expect(published.status()).toBe(204);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((registration) => registration?.update()));

    const banner = page.getByTestId('update-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toHaveText(/Neue Version verfügbar./);
    const reload = banner.getByRole('button', { name: 'Neu laden' });
    const box = await reload.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);

    await reload.click();
    await expect(page.locator('meta[name="einkauf-release"]')).toHaveAttribute('content', '1');
    await expect(page.getByTestId('update-banner')).toHaveCount(0);
    await expect(openRows(page)).toHaveText(['Milch']);
    await expect(checkedRows(page)).toHaveText(['Brot']);
  });

  test('„Später“ blendet den Hinweis aus, ohne neu zu laden', async ({ page }, testInfo) => {
    const scope = `l${testInfo.workerIndex}-${testInfo.project.name.replace(/\W+/g, '')}-${Date.now()}`;
    await page.goto(`${releaseServerUrl()}${scope}/`);
    await waitForServiceWorker(page);
    await createList(page, 'Später');

    await page.request.post(`${releaseServerUrl()}__release/${scope}`);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((registration) => registration?.update()));
    const banner = page.getByTestId('update-banner');
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Später' }).click();
    await expect(banner).toHaveCount(0);
    await expect(page.getByTestId('list-detail')).toBeVisible();
    await expect(page.locator('meta[name="einkauf-release"]')).toHaveCount(0);
  });
});

test.describe('Installationshinweis für iOS Safari', () => {
  test('erscheint in iOS Safari genau einmal und bleibt nach dem Schließen ausgeblendet', async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(!isMobile || browserName !== 'webkit', 'Nur das iPhone-Profil gibt sich als iOS Safari aus.');
    await openApp(page);
    const hint = page.getByTestId('install-hint');
    await expect(hint).toBeVisible();
    await expect(hint).toContainText('„Teilen“');
    await expect(hint).toContainText('„Zum Home-Bildschirm“');
    const emptyText = await page.getByText('Lege deine erste Einkaufsliste an.').boundingBox();
    const newList = await page.getByRole('button', { name: 'Neue Liste' }).boundingBox();
    expect(emptyText!.y + emptyText!.height).toBeLessThanOrEqual(newList!.y);

    // Not yet closed: it stays until the user dismisses it.
    await page.reload();
    await expect(hint).toBeVisible();

    const close = hint.getByRole('button', { name: 'Hinweis schließen' });
    const box = await close.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await close.focus();
    await page.keyboard.press('Enter');
    await expect(hint).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Neue Liste' })).toBeFocused();

    await page.reload();
    await expect(page.getByTestId('overview')).toBeVisible();
    await expect(hint).toHaveCount(0);
    await createList(page, 'Nach dem Hinweis');
    await goBack(page);
    await expect(hint).toHaveCount(0);
  });

  test('erscheint nicht im Standalone-Modus', async ({ page, isMobile, browserName }) => {
    test.skip(!isMobile || browserName !== 'webkit', 'Nur das iPhone-Profil gibt sich als iOS Safari aus.');
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: () => true });
    });
    await openApp(page);
    await expect(page.getByRole('heading', { name: 'Meine Listen' })).toBeVisible();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
  });

  test('erscheint nicht in Desktop-Browsern', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Prüft den Desktop-Browser.');
    await openApp(page);
    await expect(page.getByRole('heading', { name: 'Meine Listen' })).toBeVisible();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
  });
});

test.describe('Dauerhafte Speicherung', () => {
  test('wird erst angefragt, wenn es Daten gibt, und nur einmal', async ({ page }) => {
    await page.addInitScript(() => {
      const calls = { persist: 0 };
      (window as unknown as { persistCalls: typeof calls }).persistCalls = calls;
      const proto = globalThis.StorageManager?.prototype;
      if (!proto) return;
      proto.persisted = () => Promise.resolve(false);
      proto.persist = () => {
        calls.persist++;
        return Promise.resolve(true);
      };
    });
    const persistCalls = () =>
      page.evaluate(() => (window as unknown as { persistCalls: { persist: number } }).persistCalls.persist);

    await openApp(page);
    await expect(page.getByTestId('overview-empty')).toBeVisible();
    expect(await persistCalls()).toBe(0);

    await createList(page, 'Erste Liste');
    await expect.poll(persistCalls).toBe(1);
    await goBack(page);
    await createList(page, 'Zweite Liste');
    expect(await persistCalls()).toBe(1);

    await page.reload();
    await expect(page.getByTestId('list-detail')).toBeVisible();
    await expect.poll(persistCalls).toBe(1);
  });
});
