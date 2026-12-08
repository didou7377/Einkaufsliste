<script lang="ts">
  import { tick } from 'svelte';
  import type { Attachment } from 'svelte/attachments';
  import { createSortable, type SortEvent } from '../lib/sortable';
  import type { Id } from '../lib/types';
  import { router } from '../stores/router.svelte';
  import { installHint } from '../stores/install-hint.svelte';
  import { listsStore } from '../stores/lists.svelte';
  import { toastStore } from '../stores/toast.svelte';
  import BackupSheet from './BackupSheet.svelte';
  import ConfirmSheet from './ConfirmSheet.svelte';
  import InstallHint from './InstallHint.svelte';
  import ListCard from './ListCard.svelte';
  import NameSheet from './NameSheet.svelte';

  type Sheet = { kind: 'create' } | { kind: 'backup' } | { kind: 'edit'; id: Id } | { kind: 'delete'; id: Id } | null;
  let sheet = $state<Sheet>(null);
  let newListButton = $state<HTMLButtonElement>();
  let announcement = $state('');

  const sheetList = $derived(sheet && 'id' in sheet ? listsStore.byId(sheet.id) : undefined);

  function editList(id: Id) {
    if (sheet) return;
    sheet = { kind: 'edit', id };
  }

  async function renameList(id: Id, name: string) {
    await listsStore.rename(id, name);
    sheet = null;
  }

  async function removeList(id: Id) {
    await listsStore.remove(id);
    toastStore.dismissUndo();
    sheet = null;
    await tick();
    // The card that opened the sheet is gone.
    if (!document.activeElement || document.activeElement === document.body) newListButton?.focus();
  }

  function sortMessage(event: SortEvent, name: string): string {
    const place = `Position ${event.to + 1} von ${event.count}`;
    switch (event.type) {
      case 'grab':
        return `„${name}“ aufgenommen, ${place}. Mit den Pfeiltasten verschieben, mit Leertaste oder Enter ablegen, mit Escape abbrechen.`;
      case 'move':
        return `„${name}“: ${place}.`;
      case 'drop':
        return `„${name}“ abgelegt auf ${place}.`;
      case 'cancel':
        return `Verschieben abgebrochen. „${name}“ bleibt auf ${place}.`;
    }
  }

  function announceSort(event: SortEvent) {
    if (event.input === 'pointer' && (event.type !== 'drop' || event.from === event.to)) return;
    announcement = sortMessage(event, listsStore.lists[event.from]?.name ?? '');
  }

  function scrollBounds() {
    const bar = document.querySelector('[data-testid="overview-action-bar"]');
    const viewport = window.visualViewport?.height ?? window.innerHeight;
    return { top: 0, bottom: Math.min(bar?.getBoundingClientRect().top ?? viewport, viewport) };
  }

  const sortableLists: Attachment<HTMLElement> = (node) => {
    const sortable = createSortable(node, {
      handleSelector: '[data-testid="list-drag-handle"]',
      onReorder: (from, to) => listsStore.reorder(from, to),
      announce: announceSort,
      scrollBounds,
    });
    return () => sortable.destroy();
  };

  function dismissInstallHint(hadFocus: boolean) {
    void installHint.dismiss();
    if (hadFocus) newListButton?.focus();
  }

  async function createList(name: string) {
    const list = await listsStore.create(name);
    sheet = null;
    router.navigate({ name: 'list', id: list.id });
  }
</script>

<main class="screen" data-testid="overview">
  <header class="header">
    <h1 class="title">Meine Listen</h1>
    <button class="backup" type="button" aria-haspopup="dialog" onclick={() => (sheet = { kind: 'backup' })}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      Sicherung
    </button>
  </header>

  {#if installHint.visible}
    <InstallHint ondismiss={dismissInstallHint} />
  {/if}

  {#if listsStore.lists.length === 0}
    <section class="empty" class:compact={installHint.visible} data-testid="overview-empty">
      <svg class="empty-icon" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">
        <rect x="8" y="6" width="32" height="38" rx="6" fill="none" stroke="currentColor" stroke-width="2.5" />
        <path d="M16 18h16M16 26h16M16 34h10" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
      </svg>
      <p class="empty-title">Noch keine Liste.</p>
      <p class="empty-text">Lege deine erste Einkaufsliste an.</p>
    </section>
  {:else}
    <ul class="lists" aria-label="Einkaufslisten" {@attach sortableLists}>
      {#each listsStore.lists as list (list.id)}
        <li>
          <ListCard
            {list}
            counts={listsStore.countsFor(list.id)}
            helpId="list-help"
            handleHelpId="list-drag-help"
            onedit={() => editList(list.id)}
          />
        </li>
      {/each}
    </ul>
    <p class="gesture-hint" id="list-help">Lange drücken zum Bearbeiten · rechts ≡ ziehen zum Sortieren</p>
  {/if}

  <p id="list-drag-help" class="visually-hidden">
    Leertaste nimmt die Liste auf, Pfeiltasten verschieben sie, Leertaste oder Enter legt sie ab, Escape bricht ab.
  </p>
  <p class="visually-hidden" aria-live="assertive" data-testid="list-sort-status">{announcement}</p>
</main>

<div class="action-bar" data-testid="overview-action-bar">
  <button class="btn btn-primary new-list" type="button" bind:this={newListButton} onclick={() => (sheet = { kind: 'create' })}>
    <span class="liquid-label">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
      </svg>
      Neue Liste
    </span>
  </button>
</div>

{#if sheet?.kind === 'create'}
  <NameSheet
    title="Neue Liste"
    submitLabel="Anlegen"
    initialValue="Einkaufsliste"
    onsubmit={createList}
    onclose={() => (sheet = null)}
  />
{:else if sheet?.kind === 'backup'}
  <BackupSheet
    onclose={() => (sheet = null)}
    ondone={(message) => {
      sheet = null;
      toastStore.show(message);
    }}
  />
{:else if sheet?.kind === 'edit' && sheetList}
  {@const id = sheetList.id}
  <NameSheet
    title="Liste bearbeiten"
    submitLabel="Speichern"
    initialValue={sheetList.name}
    testid="list-sheet"
    onsubmit={(name) => renameList(id, name)}
    onclose={() => (sheet = null)}
  >
    {#snippet extra()}
      <button class="btn btn-danger btn-block" type="button" onclick={() => (sheet = { kind: 'delete', id })}>
        Liste löschen
      </button>
    {/snippet}
  </NameSheet>
{:else if sheet?.kind === 'delete' && sheetList}
  {@const id = sheetList.id}
  <ConfirmSheet
    title="Liste löschen?"
    message={`„${sheetList.name}“ und alle Produkte darin werden dauerhaft gelöscht.`}
    confirmLabel="Liste löschen"
    onconfirm={() => removeList(id)}
    onclose={() => (sheet = null)}
  />
{/if}

<style>
  .screen {
    padding: calc(var(--space-6) + var(--safe-top)) calc(var(--space-4) + var(--safe-right))
      calc(120px + var(--safe-bottom)) calc(var(--space-4) + var(--safe-left));
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-1) var(--space-4);
  }

  .backup {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    margin-right: calc(var(--space-2) * -1);
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-interactive);
    font-size: var(--font-size-small);
    font-weight: 600;
  }

  .backup:active {
    background: var(--color-surface-pressed);
  }

  .title {
    font-size: var(--font-size-title-large);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .lists {
    display: grid;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lists li {
    position: relative;
    border-radius: var(--radius-card);
  }

  .lists:global(.sort-busy) {
    -webkit-user-select: none;
    user-select: none;
  }

  .lists :global(li.sort-active) {
    z-index: 1;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.2);
  }

  .gesture-hint {
    margin-top: var(--space-3);
    padding: 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-align: center;
  }

  .empty {
    display: grid;
    justify-items: center;
    gap: var(--space-2);
    margin-top: 12vh;
    padding: 0 var(--space-6);
    color: var(--color-text-muted);
    text-align: center;
  }

  .empty.compact {
    margin-top: var(--space-6);
  }

  .empty-icon {
    margin-bottom: var(--space-2);
    color: var(--color-accent);
  }

  .empty-title {
    color: var(--color-text);
    font-size: 20px;
    font-weight: 700;
  }

  .action-bar {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    justify-content: center;
    padding: var(--space-4) calc(var(--space-4) + var(--safe-right)) calc(var(--space-4) + var(--safe-bottom))
      calc(var(--space-4) + var(--safe-left));
    background: linear-gradient(to top, var(--color-bg) 65%, transparent);
    pointer-events: none;
  }

  .new-list {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    width: 100%;
    max-width: calc(var(--content-max-width) - 2 * var(--space-4));
    min-height: 56px;
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.15);
    pointer-events: auto;
    transition:
      color var(--duration-medium) ease,
      transform var(--duration-fast) ease;
  }

  .new-list::before,
  .new-list::after {
    position: absolute;
    z-index: -1;
    top: 76%;
    left: -10%;
    width: 120%;
    aspect-ratio: 1;
    border-radius: 43%;
    background: var(--color-accent);
    content: '';
    transition: top 650ms var(--ease-out);
    animation: liquid-wave 5s linear infinite;
  }

  .new-list::after {
    top: 70%;
    border-radius: 47%;
    background: color-mix(in srgb, var(--color-accent) 68%, transparent);
    animation-direction: reverse;
    animation-duration: 7s;
  }

  .new-list:hover,
  .new-list:focus-visible,
  .new-list:active {
    color: var(--color-on-accent);
  }

  .new-list:hover::before,
  .new-list:hover::after,
  .new-list:focus-visible::before,
  .new-list:focus-visible::after,
  .new-list:active::before,
  .new-list:active::after {
    top: -105%;
  }

  .liquid-label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  @keyframes liquid-wave {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .new-list::before,
    .new-list::after {
      animation: none;
    }
  }
</style>
