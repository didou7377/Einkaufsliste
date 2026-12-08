import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepository, type Repository } from '../../src/lib/repository';
import { INSTALL_HINT_DISMISSED, InstallHintStore } from '../../src/stores/install-hint.svelte';
import { ListsStore } from '../../src/stores/lists.svelte';

let factory: IDBFactory;
let repo: Repository;

beforeEach(() => {
  factory = new IDBFactory();
  repo = createRepository({ factory });
});

describe('meta entries', () => {
  it('are stored and read back, also by a new connection', async () => {
    expect(await repo.getMeta('missing')).toBeUndefined();
    await repo.setMeta(INSTALL_HINT_DISMISSED, true);
    expect(await repo.getMeta(INSTALL_HINT_DISMISSED)).toBe(true);
    expect(await createRepository({ factory }).getMeta(INSTALL_HINT_DISMISSED)).toBe(true);
  });
});

describe('InstallHintStore', () => {
  it('shows the hint in iOS Safari until it is dismissed, then never again', async () => {
    const hint = new InstallHintStore(repo, () => true);
    await hint.load();
    expect(hint.visible).toBe(true);

    await hint.load();
    expect(hint.visible).toBe(true);

    await hint.dismiss();
    expect(hint.visible).toBe(false);

    const later = new InstallHintStore(createRepository({ factory }), () => true);
    await later.load();
    expect(later.visible).toBe(false);
  });

  it('never shows the hint outside iOS Safari or in the installed app', async () => {
    const getMeta = vi.spyOn(repo, 'getMeta');
    const hint = new InstallHintStore(repo, () => false);
    await hint.load();
    expect(hint.visible).toBe(false);
    expect(getMeta).not.toHaveBeenCalled();
  });

  it('stays hidden if the storage fails', async () => {
    const broken = {
      getMeta: () => Promise.reject(new Error('kaputt')),
      setMeta: () => Promise.reject(new Error('kaputt')),
    };
    const hint = new InstallHintStore(broken, () => true);
    await hint.load();
    expect(hint.visible).toBe(false);
    await expect(hint.dismiss()).resolves.toBeUndefined();
  });
});

describe('ListsStore persistent storage', () => {
  it('requests persistence only once there is a list', async () => {
    const requestPersistence = vi.fn(() => Promise.resolve(true));
    const store = new ListsStore(repo, { requestPersistence });
    await store.load();
    expect(requestPersistence).not.toHaveBeenCalled();

    await store.create('Wocheneinkauf');
    expect(requestPersistence).toHaveBeenCalledTimes(1);

    const reopened = new ListsStore(createRepository({ factory }), { requestPersistence });
    await reopened.load();
    expect(requestPersistence).toHaveBeenCalledTimes(2);
  });
});
