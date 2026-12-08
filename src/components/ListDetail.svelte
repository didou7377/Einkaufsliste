<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import type { Attachment } from 'svelte/attachments';
  import { fly } from 'svelte/transition';
  import { motionDuration } from '../lib/motion';
  import { createSortable, type SortEvent } from '../lib/sortable';
  import type { ItemChanges } from '../lib/repository';
  import type { Id, Item } from '../lib/types';
  import { ItemsStore } from '../stores/items.svelte';
  import { listsStore } from '../stores/lists.svelte';
  import { router } from '../stores/router.svelte';
  import { toastStore } from '../stores/toast.svelte';
  import ActionMenu from './ActionMenu.svelte';
  import AddItemBar from './AddItemBar.svelte';
  import ConfirmSheet from './ConfirmSheet.svelte';
  import ItemRow from './ItemRow.svelte';
  import ItemSheet from './ItemSheet.svelte';
  import NameSheet from './NameSheet.svelte';
  import SortMode from './SortMode.svelte';

  interface Props {
    id: Id;
  }

  let { id }: Props = $props();

  type Sheet =
    | { kind: 'menu' }
    | { kind: 'rename' }
    | { kind: 'delete' }
    | { kind: 'edit-item'; itemId: Id }
    | null;
  let sheet = $state<Sheet>(null);
  let mode = $state<'shop' | 'edit' | 'sort'>('shop');
  const editing = $derived(mode === 'edit');
  let screen = $state<HTMLElement>();
  let header = $state<HTMLElement>();
  let announcement = $state('');
  let instantMove = $state(false);

  // Props read as undefined once the view is gone, but an undo may still finish afterwards.
  // svelte-ignore state_referenced_locally
  const listId = id;
  const items = new ItemsStore(listsStore.repository, listId, {
    onchange: (counts, timestamp) => listsStore.itemsChanged(listId, counts, timestamp),
  });

  const list = $derived(listsStore.byId(id));
  const sheetItemId = $derived(sheet && 'itemId' in sheet ? sheet.itemId : null);
  const sheetItem = $derived(items.items.find((item) => item.id === sheetItemId));
  const moveDuration = motionDuration(200);
  const enterDuration = motionDuration(180);

  let mounted = true;
  // svelte-ignore state_referenced_locally
  let seenRestoreVersion = listsStore.restoreVersion.get(id) ?? 0;

  onMount(() => {
    items.load();
    return () => (mounted = false);
  });

  // An undo tapped after leaving and reopening this list writes through the old view's store.
  $effect(() => {
    const version = listsStore.restoreVersion.get(id) ?? 0;
    if (version === seenRestoreVersion) return;
    seenRestoreVersion = version;
    void items.load();
  });

  $effect(() => {
    if (!list) router.replace({ name: 'overview' });
  });

  function closeSheet() {
    sheet = null;
  }

  async function renameList(name: string) {
    await listsStore.rename(id, name);
    sheet = null;
  }

  async function removeList() {
    await listsStore.remove(id);
    toastStore.dismissUndo();
    sheet = null;
    router.replace({ name: 'overview' });
  }

  async function editItem(itemId: Id, changes: ItemChanges) {
    await items.edit(itemId, changes);
    sheet = null;
  }

  async function removeItem(itemId: Id, event: MouseEvent) {
    sheet = null;
    await removeWithUndo(event, () => items.remove([itemId]), (deleted) => `„${deleted[0].name}“ gelöscht.`);
  }

  async function clearChecked(event: MouseEvent) {
    await removeWithUndo(
      event,
      () => items.removeChecked(),
      (deleted) => (deleted.length === 1 ? '1 erledigtes Produkt entfernt.' : `${deleted.length} erledigte Produkte entfernt.`),
    );
  }

  async function removeWithUndo(event: MouseEvent, remove: () => Promise<Item[]>, message: (deleted: Item[]) => string) {
    // event.detail is 0 for a keyboard activation.
    const keyboard = event.detail === 0;
    let deleted: Item[];
    try {
      deleted = await remove();
    } catch {
      toastStore.show('Das Löschen hat nicht geklappt. Bitte versuche es erneut.', 'error');
      return;
    }
    if (deleted.length === 0) return;
    toastStore.offerUndo(message(deleted), () => restore(deleted));
    await tick();
    // The pressed control is gone with the deleted products; keyboard users continue at "Rückgängig".
    if (keyboard && (!document.activeElement || document.activeElement === document.body)) {
      document.querySelector<HTMLElement>('[data-testid="undo-toast"] button')?.focus();
    }
  }

  async function restore(deleted: Item[]) {
    const hadFocus = document.activeElement?.closest('[data-testid="undo-toast"]') != null;
    await items.restore(deleted);
    if (!mounted) {
      listsStore.itemsRestored(listId);
      return;
    }
    await tick();
    if (hadFocus) {
      screen?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(deleted[0].id)}"]`)?.focus();
    }
  }

  function editItemSheet(itemId: Id) {
    if (sheet) return;
    sheet = { kind: 'edit-item', itemId };
  }

  function activate(itemId: Id, event: MouseEvent) {
    if (editing) editItemSheet(itemId);
    else toggle(itemId, event);
  }

  // The row moves between the "Offen" and "Erledigt" lists and is re-created, so focus must be restored.
  async function toggle(itemId: Id, event: MouseEvent) {
    const row = event.currentTarget as HTMLElement;
    const hadFocus = document.activeElement === row;
    const sectionId = row.closest('section')?.dataset.testid;
    const index = sectionRows(sectionId).indexOf(row);

    items.toggle(itemId);
    if (!hadFocus) return;
    await tick();

    const target =
      screen?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(itemId)}"]`) ??
      neighbourRow(sectionId, index) ??
      neighbourRow(undefined, 0) ??
      screen?.querySelector<HTMLElement>('.clear') ??
      document.querySelector<HTMLElement>('[data-testid="add-item-bar"] input');
    // A pointer activation has event.detail > 0; only keyboard users need the row scrolled into view.
    target?.focus({ preventScroll: event.detail > 0 });
  }

  function sectionRows(sectionId: string | undefined): HTMLElement[] {
    const scope = sectionId ? screen?.querySelector(`[data-testid="${sectionId}"]`) : screen;
    return scope ? [...scope.querySelectorAll<HTMLElement>('[data-testid="item-row"]')] : [];
  }

  function neighbourRow(sectionId: string | undefined, index: number): HTMLElement | undefined {
    const rows = sectionRows(sectionId);
    return rows[Math.min(Math.max(index, 0), rows.length - 1)];
  }

  // The dragged row is already shown at its new place, so the list must not animate it there again.
  async function dropMove(from: number, to: number) {
    instantMove = true;
    items.reorder(from, to);
    await tick();
    instantMove = false;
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
    const name = items.open[event.from]?.name ?? '';
    announcement = sortMessage(event, name);
  }

  function scrollBounds() {
    const bar = document.querySelector('[data-testid="add-item-bar"]');
    const viewport = window.visualViewport?.height ?? window.innerHeight;
    return {
      top: header?.getBoundingClientRect().bottom ?? 0,
      bottom: Math.min(bar?.getBoundingClientRect().top ?? viewport, viewport),
    };
  }

  const sortableRows: Attachment<HTMLElement> = (node) => {
    const sortable = createSortable(node, {
      handleSelector: '[data-testid="drag-handle"]',
      onReorder: dropMove,
      announce: announceSort,
      scrollBounds,
    });
    return () => sortable.destroy();
  };
</script>

{#if list}
  <header class="bar" bind:this={header}>
    {#if mode === 'sort'}
      <span></span>
      <h1 class="bar-title" data-testid="list-title">Sortieren</h1>
    {:else}
      <button class="bar-button back" type="button" onclick={() => router.back()}>
        <svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true">
          <path d="M8 2L2 8l6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Listen
      </button>
      <h1 class="bar-title" data-testid="list-title">{list.name}</h1>
    {/if}
    {#if mode !== 'shop'}
      <button class="bar-button done-button" type="button" onclick={() => (mode = 'shop')}>Fertig</button>
    {:else}
      <button
        class="bar-button more"
        type="button"
        aria-label="Weitere Aktionen"
        aria-haspopup="menu"
        onclick={() => (sheet = { kind: 'menu' })}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <circle cx="5" cy="12" r="2" fill="currentColor" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <circle cx="19" cy="12" r="2" fill="currentColor" />
        </svg>
      </button>
    {/if}
  </header>

  <main class="screen" class:editing={mode !== 'shop'} data-testid="list-detail" bind:this={screen}>
    {#if items.error}
      <div class="alert" role="alert">
        <p>{items.error}</p>
        <button class="alert-close" type="button" onclick={() => items.dismissError()}>OK</button>
      </div>
    {/if}

    {#if items.status === 'error'}
      <section class="empty">
        <p class="empty-title">Die Produkte konnten nicht geladen werden.</p>
        <button class="btn btn-primary" type="button" onclick={() => items.load()}>Erneut versuchen</button>
      </section>
    {:else if items.status === 'ready' && mode === 'sort'}
      <SortMode items={items.open} onmove={(from, to) => items.reorder(from, to)} announce={(message) => (announcement = message)} />
    {:else if items.status === 'ready'}
      {#if editing}
        <p class="edit-hint" data-testid="edit-hint">Tippe auf ein Produkt, um es umzubenennen oder zu löschen.</p>
      {/if}

      {#if items.items.length === 0}
        <section class="empty" data-testid="detail-empty">
          <p class="empty-title">Diese Liste ist leer.</p>
          <p class="empty-text">Füge unten dein erstes Produkt hinzu.</p>
        </section>
      {:else}
        <section class="section" aria-labelledby="open-heading" data-testid="open-section">
          <h2 id="open-heading" class="section-title">Offen · {items.open.length}</h2>
          {#if items.open.length > 0}
            <ul class="rows" {@attach sortableRows}>
              {#each items.open as item (item.id)}
                <li
                  animate:flip={{ duration: instantMove ? 0 : moveDuration }}
                  in:fly={{ y: 12, duration: enterDuration }}
                >
                  <ItemRow
                    {item}
                    {editing}
                    sortable={!editing}
                    handleHelpId="drag-help"
                    rowHelpId="item-help"
                    onactivate={(event) => activate(item.id, event)}
                    onedit={() => editItemSheet(item.id)}
                  />
                </li>
              {/each}
            </ul>
          {:else}
            <p class="all-done" data-testid="all-done">Alles erledigt ✓</p>
          {/if}
        </section>

        {#if items.checked.length > 0}
          <section class="section" aria-labelledby="checked-heading" data-testid="checked-section">
            <div class="section-head">
              <h2 id="checked-heading" class="section-title">Erledigt · {items.checked.length}</h2>
              <button class="clear" type="button" onclick={clearChecked}>
                Alle entfernen
              </button>
            </div>
            <ul class="rows">
              {#each items.checked as item (item.id)}
                <li animate:flip={{ duration: moveDuration }} in:fly={{ y: -12, duration: enterDuration }}>
                  <ItemRow
                    {item}
                    {editing}
                    rowHelpId="item-help"
                    onactivate={(event) => activate(item.id, event)}
                    onedit={() => editItemSheet(item.id)}
                  />
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if !editing}
          <p class="gesture-hint" data-testid="item-gesture-hint">Tippen hakt ab · lange drücken bearbeitet</p>
        {/if}
      {/if}
    {/if}

    <p id="item-help" class="visually-hidden">Lange drücken oder Kontextmenü-Taste: Produkt bearbeiten.</p>
    <p id="drag-help" class="visually-hidden">
      Leertaste nimmt das Produkt auf, Pfeiltasten verschieben es, Leertaste oder Enter legt es ab, Escape bricht ab.
    </p>
    <p class="visually-hidden" aria-live="assertive" data-testid="sort-status">{announcement}</p>
  </main>

  {#if items.status === 'ready' && mode === 'shop'}
    <AddItemBar onadd={(name, quantity) => items.add(name, quantity)} />
  {/if}

  {#if sheet?.kind === 'menu'}
    <ActionMenu
      title={list.name}
      onclose={closeSheet}
      actions={[
        {
          label: 'Bearbeiten',
          onselect: () => {
            mode = 'edit';
            sheet = null;
          },
        },
        {
          label: 'Sortieren',
          onselect: () => {
            mode = 'sort';
            sheet = null;
          },
        },
        { label: 'Liste umbenennen', onselect: () => (sheet = { kind: 'rename' }) },
        { label: 'Liste löschen', danger: true, onselect: () => (sheet = { kind: 'delete' }) },
      ]}
    />
  {:else if sheet?.kind === 'rename'}
    <NameSheet
      title="Liste umbenennen"
      submitLabel="Speichern"
      initialValue={list.name}
      onsubmit={renameList}
      onclose={closeSheet}
    />
  {:else if sheet?.kind === 'delete'}
    <ConfirmSheet
      title="Liste löschen?"
      message={`„${list.name}“ und alle Produkte darin werden dauerhaft gelöscht.`}
      confirmLabel="Liste löschen"
      onconfirm={removeList}
      onclose={closeSheet}
    />
  {:else if sheet?.kind === 'edit-item' && sheetItem}
    {@const itemId = sheetItem.id}
    <ItemSheet
      item={sheetItem}
      onsubmit={(changes) => editItem(itemId, changes)}
      ondelete={(event) => removeItem(itemId, event)}
      onclose={closeSheet}
    />
  {/if}
{/if}

<style>
  .bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: grid;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, 2fr) minmax(max-content, 1fr);
    align-items: center;
    gap: var(--space-2);
    padding: calc(var(--space-1) + var(--safe-top)) calc(var(--space-2) + var(--safe-right)) var(--space-1)
      calc(var(--space-2) + var(--safe-left));
    background: color-mix(in srgb, var(--color-bg) 88%, transparent);
    -webkit-backdrop-filter: saturate(180%) blur(16px);
    backdrop-filter: saturate(180%) blur(16px);
    border-bottom: 1px solid var(--color-border);
  }

  .bar-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-interactive);
    font-size: var(--font-size-body);
    font-weight: 500;
  }

  .bar-button:active {
    background: var(--color-surface-pressed);
  }

  .more,
  .done-button {
    justify-content: center;
    justify-self: end;
  }

  .done-button {
    padding: 0 var(--space-3);
    font-weight: 700;
  }

  .bar-title {
    overflow: hidden;
    font-size: var(--font-size-title);
    font-weight: 700;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .screen {
    display: grid;
    gap: var(--space-6);
    padding: var(--space-4) calc(var(--space-4) + var(--safe-right)) calc(112px + var(--safe-bottom))
      calc(var(--space-4) + var(--safe-left));
  }

  .screen.editing {
    padding-bottom: calc(var(--space-8) + var(--safe-bottom));
  }

  .section {
    display: grid;
    gap: var(--space-2);
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .section-title {
    padding: 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .clear {
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    margin-right: calc(var(--space-2) * -1);
    padding: 0 var(--space-2);
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-danger);
    font-size: var(--font-size-small);
    font-weight: 600;
  }

  .clear:active {
    background: var(--color-surface-pressed);
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
    border-radius: var(--radius-card);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
    overflow: hidden;
  }

  .rows li {
    position: relative;
    background: var(--color-surface);
  }

  .rows:global(.sort-busy) {
    -webkit-user-select: none;
    user-select: none;
  }

  .rows :global(li.sort-active) {
    z-index: 1;
    background: var(--color-surface-pressed);
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.18);
  }

  .rows li + li {
    border-top: 1px solid var(--color-border);
  }

  .all-done {
    padding: var(--space-4);
    border-radius: var(--radius-card);
    background: var(--color-surface);
    color: var(--color-interactive);
    font-weight: 600;
    text-align: center;
  }

  .gesture-hint {
    margin-top: calc(var(--space-3) * -1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-align: center;
  }

  .edit-hint {
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-card);
    background: var(--color-surface);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .alert {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border: 2px solid var(--color-danger);
    border-radius: var(--radius-card);
    background: var(--color-surface);
    font-size: var(--font-size-small);
  }

  .alert p {
    flex: 1;
  }

  .alert-close {
    min-width: var(--touch-min);
    min-height: var(--touch-min);
    border: 0;
    border-radius: var(--radius-pill);
    background: var(--color-surface-pressed);
    font-weight: 600;
  }

  .empty {
    display: grid;
    justify-items: center;
    gap: var(--space-2);
    margin-top: 10vh;
    padding: 0 var(--space-6);
    color: var(--color-text-muted);
    text-align: center;
  }

  .empty-title {
    color: var(--color-text);
    font-size: 20px;
    font-weight: 700;
  }
</style>
