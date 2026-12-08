<script lang="ts">
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { motionDuration } from '../lib/motion';
  import type { Item } from '../lib/types';

  interface Props {
    items: Item[];
    onmove: (from: number, to: number) => void;
    announce: (message: string) => void;
  }

  let { items, onmove, announce }: Props = $props();

  let list = $state<HTMLElement>();
  const moveDuration = motionDuration(200);

  async function move(index: number, direction: -1 | 1, event: MouseEvent) {
    const item = items[index];
    const to = index + direction;
    if (!item || to < 0 || to >= items.length) return;
    const hadFocus = document.activeElement === event.currentTarget;
    onmove(index, to);
    announce(`„${item.name}“ ist jetzt auf Position ${to + 1} von ${items.length}.`);
    if (!hadFocus) return;
    await tick();
    const row = list?.querySelector(`[data-sort-id="${CSS.escape(item.id)}"]`);
    const same = row?.querySelector<HTMLButtonElement>(direction < 0 ? '.up' : '.down');
    const other = row?.querySelector<HTMLButtonElement>(direction < 0 ? '.down' : '.up');
    const target = same && !same.disabled ? same : other;
    if (target && document.activeElement !== target) target.focus({ preventScroll: true });
  }
</script>

<section class="sort" aria-labelledby="sort-heading" data-testid="sort-mode">
  <h2 id="sort-heading" class="section-title">Offen · {items.length}</h2>
  {#if items.length > 0}
    <ul class="rows" bind:this={list}>
      {#each items as item, index (item.id)}
        <li class="row" data-testid="sort-row" data-sort-id={item.id} animate:flip={{ duration: moveDuration }}>
          <span class="name">{item.name}</span>
          {#if item.quantity}
            <span class="quantity"><span class="visually-hidden">, Menge:</span> {item.quantity}</span>
          {/if}
          <button
            class="arrow up"
            type="button"
            aria-label={`${item.name} nach oben`}
            disabled={index === 0}
            onclick={(event) => move(index, -1, event)}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
              <path d="M5 12.5l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <button
            class="arrow down"
            type="button"
            aria-label={`${item.name} nach unten`}
            disabled={index === items.length - 1}
            onclick={(event) => move(index, 1, event)}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
              <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </li>
      {/each}
    </ul>
    <p class="hint">Mit den Pfeilen änderst du die Reihenfolge. Nach „Fertig“ kannst du Zeilen auch am Griff ≡ ziehen.</p>
  {:else}
    <p class="hint" data-testid="sort-empty">Es gibt keine offenen Produkte zum Sortieren.</p>
  {/if}
</section>

<style>
  .sort {
    display: grid;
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

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
    border-radius: var(--radius-card);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
    overflow: hidden;
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--row-height);
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-4);
    background: var(--color-surface);
  }

  .row + .row {
    border-top: 1px solid var(--color-border);
  }

  .name {
    flex: 1;
    min-width: 0;
    font-size: var(--font-size-body);
    overflow-wrap: anywhere;
  }

  .quantity {
    flex: none;
    max-width: 35%;
    padding: 2px var(--space-3);
    border-radius: var(--radius-pill);
    background: var(--color-surface-pressed);
    font-size: var(--font-size-small);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .arrow {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--touch-min);
    height: var(--touch-min);
    padding: 0;
    border: 0;
    border-radius: var(--radius-pill);
    background: var(--color-surface-pressed);
    color: var(--color-interactive);
    transition:
      background-color var(--duration-fast) ease,
      transform var(--duration-fast) ease;
  }

  .arrow:active:not(:disabled) {
    transform: scale(0.92);
  }

  .arrow:disabled {
    background: transparent;
    color: var(--color-text-muted);
    opacity: 0.45;
  }

  .hint {
    padding: var(--space-2) var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }
</style>
