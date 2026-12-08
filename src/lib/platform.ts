export interface NavigatorLike {
  userAgent: string;
  maxTouchPoints?: number;
  standalone?: boolean;
}

// Other iOS browsers and in-app views use different menus for "Zum Home-Bildschirm".
const NOT_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV/;

export function isIosSafari(nav: NavigatorLike): boolean {
  const ua = nav.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  return ios && /AppleWebKit/.test(ua) && /Safari\//.test(ua) && !NOT_SAFARI.test(ua);
}

export function isStandalone(
  nav: NavigatorLike,
  matchMedia?: (query: string) => { matches: boolean },
): boolean {
  return nav.standalone === true || matchMedia?.('(display-mode: standalone)').matches === true;
}

export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
}

/** Returns a function that asks at most once for persistent storage and never throws. */
export function createPersistRequester(storage: StorageManagerLike | undefined): () => Promise<boolean> {
  let request: Promise<boolean> | undefined;
  return () => {
    request ??= (async () => {
      if (!storage?.persist) return false;
      try {
        if (await storage.persisted?.()) return true;
        return await storage.persist();
      } catch {
        return false;
      }
    })();
    return request;
  };
}
