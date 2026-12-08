<script lang="ts">
  import { longPress } from '../lib/long-press';
  import type { ItemCounts } from '../lib/order';
  import { routeToHash } from '../lib/router';
  import type { ShoppingList } from '../lib/types';
  import { router } from '../stores/router.svelte';

  interface Props {
    list: ShoppingList;
    counts: ItemCounts;
    onedit: () => void;
    helpId?: string;
    handleHelpId?: string;
  }

  let { list, counts, onedit, helpId, handleHelpId }: Props = $props();

  const summary = $derived.by(() => {
    if (counts.open === 0 && counts.checked === 0) return 'Noch keine Produkte';
    if (counts.open === 0) return 'Alles erledigt ✓';
    return counts.checked > 0 ? `${counts.open} offen · ${counts.checked} erledigt` : `${counts.open} offen`;
  });

  function open(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    router.navigate({ name: 'list', id: list.id });
  }
</script>

<div class="card" data-testid="list-card" data-list-id={list.id}>
  <a
    class="open"
    href={routeToHash({ name: 'list', id: list.id })}
    draggable="false"
    aria-describedby={helpId}
    data-testid="list-open"
    onclick={open}
    {@attach longPress(onedit)}
  >
    <span class="name">{list.name}</span>
    <span class="meta" class:all-done={counts.open === 0 && counts.checked > 0} data-testid="list-counts">{summary}</span>
  </a>
  <button
    class="handle"
    type="button"
    aria-label={`${list.name} verschieben`}
    aria-describedby={handleHelpId}
    data-testid="list-drag-handle"
  >
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
  </button>
</div>

<style>
  .card {
    display: flex;
    align-items: stretch;
    min-height: var(--card-min-height);
    border-radius: var(--radius-card);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
    overflow: hidden;
  }

  .open {
    display: grid;
    flex: 1;
    align-content: center;
    gap: 2px;
    min-width: 0;
    padding: var(--space-3) var(--space-4);
    color: inherit;
    text-decoration: none;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    transition: background-color var(--duration-fast) ease;
  }

  .open:active {
    background: var(--color-surface-pressed);
  }

  .open:focus-visible,
  .handle:focus-visible {
    outline-offset: -3px;
    border-radius: var(--radius-card);
  }

  .name {
    font-size: var(--font-size-body);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .all-done {
    color: var(--color-interactive);
    font-weight: 600;
  }

  .handle {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 52px;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--color-border);
    background: transparent;
    color: var(--color-text-muted);
    cursor: grab;
    touch-action: none;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }

  .handle:active {
    cursor: grabbing;
    background: var(--color-surface-pressed);
    color: var(--color-interactive);
  }
</style>
