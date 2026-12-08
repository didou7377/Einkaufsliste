import { registerSW } from 'virtual:pwa-register';

export class UpdateStore {
  available = $state(false);
  reloading = $state(false);
  private updateServiceWorker?: (reload?: boolean) => Promise<void>;

  start(): void {
    if (!('serviceWorker' in navigator) || this.updateServiceWorker) return;
    this.updateServiceWorker = registerSW({
      onNeedRefresh: () => {
        this.available = true;
      },
      onRegisteredSW: (_url, registration) => {
        if (!registration) return;
        // Installed apps on iOS are rarely navigated freshly; check whenever they come back.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
        });
      },
    });
  }

  async reload(): Promise<void> {
    if (!this.updateServiceWorker || this.reloading) return;
    this.reloading = true;
    await this.updateServiceWorker(true);
  }

  dismiss(): void {
    this.available = false;
  }
}

export const updateStore = new UpdateStore();
