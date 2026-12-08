import { describe, expect, it, vi } from 'vitest';
import { createPersistRequester, isIosSafari, isStandalone } from '../../src/lib/platform';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP_MODE =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const IPHONE_FIREFOX =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15';
const IPHONE_IN_APP =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

describe('isIosSafari', () => {
  it('recognises Safari on iPhone and iPad', () => {
    expect(isIosSafari({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5 })).toBe(true);
    expect(isIosSafari({ userAgent: IPAD_DESKTOP_MODE, maxTouchPoints: 5 })).toBe(true);
  });

  it('ignores desktop Safari, other iOS browsers, in-app views and Android', () => {
    expect(isIosSafari({ userAgent: IPAD_DESKTOP_MODE, maxTouchPoints: 0 })).toBe(false);
    expect(isIosSafari({ userAgent: IPHONE_CHROME, maxTouchPoints: 5 })).toBe(false);
    expect(isIosSafari({ userAgent: IPHONE_FIREFOX, maxTouchPoints: 5 })).toBe(false);
    expect(isIosSafari({ userAgent: IPHONE_IN_APP, maxTouchPoints: 5 })).toBe(false);
    expect(isIosSafari({ userAgent: ANDROID_CHROME, maxTouchPoints: 5 })).toBe(false);
  });
});

describe('isStandalone', () => {
  const media = (matches: boolean) => () => ({ matches });

  it('detects the iOS home screen app and display-mode standalone', () => {
    expect(isStandalone({ userAgent: IPHONE_SAFARI, standalone: true }, media(false))).toBe(true);
    expect(isStandalone({ userAgent: ANDROID_CHROME }, media(true))).toBe(true);
  });

  it('is false in a normal browser tab', () => {
    expect(isStandalone({ userAgent: IPHONE_SAFARI, standalone: false }, media(false))).toBe(false);
    expect(isStandalone({ userAgent: IPHONE_SAFARI })).toBe(false);
  });
});

describe('createPersistRequester', () => {
  it('asks only once and reports the result', async () => {
    const persist = vi.fn(() => Promise.resolve(true));
    const request = createPersistRequester({ persist, persisted: () => Promise.resolve(false) });
    expect(await request()).toBe(true);
    expect(await request()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('does not ask again if storage is already persistent', async () => {
    const persist = vi.fn(() => Promise.resolve(true));
    const request = createPersistRequester({ persist, persisted: () => Promise.resolve(true) });
    expect(await request()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('copes with missing support and failures', async () => {
    expect(await createPersistRequester(undefined)()).toBe(false);
    expect(await createPersistRequester({})()).toBe(false);
    const failing = createPersistRequester({ persist: () => Promise.reject(new Error('denied')) });
    expect(await failing()).toBe(false);
  });
});
