import { parseHash, routeToHash, type Route } from '../lib/router';

const OPENED_FROM_OVERVIEW = 'einkauf:fromOverview';

class RouterStore {
  current = $state<Route>(parseHash(location.hash));

  constructor() {
    const sync = () => {
      this.current = parseHash(location.hash);
    };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
  }

  navigate(route: Route): void {
    const hash = routeToHash(route);
    if (location.hash !== hash) {
      const state = this.current.name === 'overview' && route.name === 'list' ? { [OPENED_FROM_OVERVIEW]: true } : null;
      history.pushState(state, '', hash);
    }
    this.current = route;
  }

  replace(route: Route): void {
    history.replaceState(null, '', routeToHash(route));
    this.current = route;
  }

  /** Returns to the overview, reusing the history entry it was opened from when possible. */
  back(): void {
    if ((history.state as Record<string, unknown> | null)?.[OPENED_FROM_OVERVIEW]) {
      history.back();
    } else {
      this.replace({ name: 'overview' });
    }
  }
}

export const router = new RouterStore();
