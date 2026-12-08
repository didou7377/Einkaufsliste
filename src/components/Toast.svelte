<script lang="ts">
  import { toastStore } from '../stores/toast.svelte';
</script>

<!-- The live region always exists, so screen readers reliably announce new messages. -->
<div class="region" aria-live="polite" data-testid="toast-region">
  {#if toastStore.undoOffer}
    {#key toastStore.undoOffer.id}
      <div
        class="toast"
        role="group"
        aria-label="Hinweis"
        data-testid="undo-toast"
        onpointerenter={() => toastStore.pause()}
        onpointerleave={() => toastStore.resume()}
        onfocusin={() => toastStore.pause()}
        onfocusout={() => toastStore.resume()}
      >
        <p class="text">{toastStore.undoOffer.message}</p>
        <button class="action" type="button" onclick={() => toastStore.undo()}>Rückgängig</button>
      </div>
    {/key}
  {:else if toastStore.notice}
    {#key toastStore.notice.id}
      <div class="toast" class:error={toastStore.notice.tone === 'error'} data-testid="notice-toast">
        <p class="text">{toastStore.notice.message}</p>
        <button class="close" type="button" aria-label="Hinweis schließen" onclick={() => toastStore.clearNotice()}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    {/key}
  {/if}
</div>

<style>
  .region {
    position: fixed;
    z-index: 30;
    right: calc(var(--space-3) + var(--safe-right));
    bottom: calc(96px + var(--safe-bottom));
    left: calc(var(--space-3) + var(--safe-left));
    max-width: calc(var(--content-max-width) - 2 * var(--space-3));
    margin: 0 auto;
    pointer-events: none;
  }

  .toast {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
    border-radius: var(--radius-card);
    background: var(--color-toast);
    color: var(--color-on-toast);
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.25);
    pointer-events: auto;
    animation: toast-in var(--duration-medium) var(--ease-out);
  }

  .error {
    border-left: 4px solid var(--color-danger);
  }

  .text {
    flex: 1;
    min-width: 0;
    padding: var(--space-2) 0;
    font-size: var(--font-size-small);
    font-weight: 500;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .action {
    flex: none;
    min-width: var(--touch-min);
    min-height: 48px;
    padding: 0 var(--space-4);
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-toast-action);
    font-size: var(--font-size-small);
    font-weight: 700;
  }

  .action:active,
  .close:active {
    background: color-mix(in srgb, var(--color-on-toast) 14%, transparent);
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--touch-min);
    height: var(--touch-min);
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: inherit;
  }

  .toast :focus-visible {
    outline-color: var(--color-toast-action);
    outline-offset: -3px;
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
</style>
