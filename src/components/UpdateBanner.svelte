<script lang="ts">
  import { updateStore } from '../stores/update.svelte';
</script>

<div class="banner" role="status" data-testid="update-banner">
  <p class="text">Neue Version verfügbar.</p>
  <button
    class="btn btn-primary reload"
    type="button"
    disabled={updateStore.reloading}
    onclick={() => updateStore.reload()}
  >
    {updateStore.reloading ? 'Lädt …' : 'Neu laden'}
  </button>
  <button class="later" type="button" aria-label="Später" onclick={() => updateStore.dismiss()}>
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  </button>
</div>

<style>
  .banner {
    position: fixed;
    z-index: 40;
    top: calc(var(--space-2) + var(--safe-top));
    right: calc(var(--space-3) + var(--safe-right));
    left: calc(var(--space-3) + var(--safe-left));
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: calc(var(--content-max-width) - 2 * var(--space-3));
    margin: 0 auto;
    padding: var(--space-2) var(--space-1) var(--space-2) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-surface);
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
    animation: banner-in var(--duration-medium) var(--ease-out);
  }

  .text {
    flex: 1;
    min-width: 0;
    font-size: var(--font-size-small);
    font-weight: 600;
    line-height: 1.3;
  }

  .reload {
    flex: none;
    min-height: 48px;
    padding: 0 var(--space-4);
    font-size: var(--font-size-small);
  }

  .later {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--touch-min);
    height: var(--touch-min);
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-muted);
  }

  .later:active {
    background: var(--color-surface-pressed);
  }

  @keyframes banner-in {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
  }
</style>
