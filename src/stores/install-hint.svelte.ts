import { isIosSafari, isStandalone } from '../lib/platform';
import type { Repository } from '../lib/repository';
import { listsStore } from './lists.svelte';

export const INSTALL_HINT_DISMISSED = 'installHintDismissed';

type MetaRepository = Pick<Repository, 'getMeta' | 'setMeta'>;

export class InstallHintStore {
  visible = $state(false);

  constructor(
    private readonly repository: MetaRepository,
    private readonly eligible: () => boolean,
  ) {}

  async load(): Promise<void> {
    if (!this.eligible()) {
      this.visible = false;
      return;
    }
    try {
      this.visible = (await this.repository.getMeta(INSTALL_HINT_DISMISSED)) !== true;
    } catch {
      this.visible = false;
    }
  }

  async dismiss(): Promise<void> {
    this.visible = false;
    try {
      await this.repository.setMeta(INSTALL_HINT_DISMISSED, true);
    } catch {
      // Not saved: the hint may show again next time, which is harmless.
    }
  }
}

export const installHint = new InstallHintStore(
  listsStore.repository,
  () =>
    typeof navigator !== 'undefined' &&
    isIosSafari(navigator) &&
    !isStandalone(navigator, globalThis.matchMedia?.bind(globalThis)),
);
