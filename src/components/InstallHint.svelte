<script lang="ts">
  interface Props {
    ondismiss: (hadFocus: boolean) => void;
  }

  let { ondismiss }: Props = $props();

  function close(event: MouseEvent) {
    ondismiss(document.activeElement === event.currentTarget);
  }
</script>

<aside class="hint" aria-labelledby="install-hint-title" data-testid="install-hint">
  <svg class="app-icon" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="#1F9D55" />
    <path d="M18 33l9 9 19-20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
  <div class="text">
    <h2 id="install-hint-title" class="title">Als App auf den Home-Bildschirm</h2>
    <p class="steps">
      Tippe in Safari auf „Teilen“
      <svg class="share" viewBox="0 0 20 20" width="18" height="18" role="img" aria-label="(Teilen-Symbol)">
        <path
          d="M10 2.5v10M6.5 6l3.5-3.5L13.5 6M6 9H4.75v8.5h10.5V9H14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      und dann auf „Zum Home-Bildschirm“ – im Vollbild und auch offline.
    </p>
  </div>
  <button class="close" type="button" aria-label="Hinweis schließen" onclick={close}>
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  </button>
</aside>

<style>
  .hint {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
    padding: var(--space-3) var(--space-1) var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
  }

  .app-icon {
    flex: none;
    margin-top: 2px;
  }

  .text {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 2px;
  }

  .title {
    font-size: var(--font-size-body);
    font-weight: 700;
  }

  .steps {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    line-height: 1.4;
  }

  .share {
    display: inline-block;
    vertical-align: -3px;
    color: var(--color-interactive);
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--touch-min);
    height: var(--touch-min);
    margin-top: -4px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-muted);
  }

  .close:active {
    background: var(--color-surface-pressed);
  }
</style>
