<script lang="ts">
  import { longPress } from '../lib/long-press';
  import type { Item } from '../lib/types';

  interface Props {
    item: Item;
    editing: boolean;
    /** Shows the drag handle; only open items in shopping mode can be moved. */
    sortable?: boolean;
    handleHelpId?: string;
    rowHelpId?: string;
    onactivate: (event: MouseEvent) => void;
    /** Long press (or the context menu key) opens the editor of exactly this item. */
    onedit: () => void;
  }

  let { item, editing, sortable = false, handleHelpId, rowHelpId, onactivate, onedit }: Props = $props();
</script>

{#snippet quantityBadge()}
  {#if item.quantity}
    <span class="quantity" class:done={item.checked} data-testid="item-quantity"
      ><span class="visually-hidden">, Menge:</span> {item.quantity}</span
    >
  {/if}
{/snippet}

<div class="item" class:sortable>
  {#if editing}
    <button
      class="row"
      type="button"
      data-testid="item-row"
      data-item-id={item.id}
      aria-label={`${item.quantity ? `${item.name} ${item.quantity}` : item.name} bearbeiten`}
      onclick={onactivate}
      {@attach longPress(onedit)}
    >
      <span class="mark edit" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <path
            d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
      <span class="name" class:done={item.checked}>{item.name}</span>
      {@render quantityBadge()}
    </button>
  {:else}
    <button
      class="row"
      type="button"
      role="checkbox"
      aria-checked={item.checked}
      data-testid="item-row"
      data-item-id={item.id}
      aria-describedby={rowHelpId}
      onclick={onactivate}
      {@attach longPress(onedit)}
    >
      <span class="mark" class:filled={item.checked} aria-hidden="true">
        {#if item.checked}
          <svg viewBox="0 0 20 20" width="16" height="16">
            <path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        {/if}
      </span>
      <span class="name" class:done={item.checked}>{item.name}</span>
      {@render quantityBadge()}
    </button>
    {#if sortable}
      <button
        class="handle"
        type="button"
        aria-label={`${item.name} verschieben`}
        aria-describedby={handleHelpId}
        data-testid="drag-handle"
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
          <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
    {/if}
  {/if}
</div>

<style>
  .item {
    display: flex;
    align-items: stretch;
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    min-height: var(--row-height);
    padding: var(--space-2) var(--space-4);
    border: 0;
    background: transparent;
    text-align: left;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    transition: background-color var(--duration-fast) ease;
  }

  .sortable .row {
    padding-right: var(--space-1);
  }

  .row:active {
    background: var(--color-surface-pressed);
  }

  .row:focus-visible,
  .handle:focus-visible {
    outline-offset: -3px;
    border-radius: var(--radius-card);
  }

  .handle {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 52px;
    min-height: var(--row-height);
    padding: 0;
    border: 0;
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
    color: var(--color-interactive);
  }

  .mark {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 2px solid var(--color-text-muted);
    border-radius: 50%;
    color: var(--color-on-interactive);
    transition:
      background-color var(--duration-fast) ease,
      border-color var(--duration-fast) ease,
      transform var(--duration-fast) ease;
  }

  .row:active .mark {
    transform: scale(0.9);
  }

  .filled {
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-on-accent);
    animation: pop var(--duration-medium) var(--ease-out);
  }

  .edit {
    border-color: transparent;
    color: var(--color-interactive);
  }

  .name {
    flex: 1;
    min-width: 0;
    font-size: var(--font-size-body);
    overflow-wrap: anywhere;
  }

  .quantity {
    flex: none;
    max-width: 45%;
    padding: 2px var(--space-3);
    border-radius: var(--radius-pill);
    background: var(--color-surface-pressed);
    color: var(--color-text);
    font-size: var(--font-size-small);
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
    text-align: center;
  }

  .done {
    color: var(--color-text-muted);
    text-decoration: line-through;
  }

  .quantity.done {
    text-decoration: none;
  }

  @keyframes pop {
    from {
      transform: scale(0.6);
    }
    to {
      transform: scale(1);
    }
  }
</style>
