<script lang="ts">
  interface Props {
    reason: 'unavailable' | 'error';
    onretry: () => void;
  }

  let { reason, onretry }: Props = $props();
</script>

<main class="notice" data-testid="storage-notice">
  <h1 class="title">Speichern nicht möglich</h1>
  {#if reason === 'unavailable'}
    <p>
      Dieser Browser erlaubt Einkauf keinen lokalen Speicher. Deine Listen könnten daher nicht
      gesichert werden.
    </p>
    <p>
      Bitte öffne die Seite in einem normalen (nicht privaten) Safari- oder Chrome-Fenster und
      prüfe, ob Website-Daten erlaubt sind.
    </p>
  {:else}
    <p>Beim Laden deiner Listen ist ein Fehler aufgetreten.</p>
  {/if}
  <button class="btn btn-primary" type="button" onclick={onretry}>Erneut versuchen</button>
</main>

<style>
  .notice {
    display: grid;
    gap: var(--space-4);
    padding: calc(var(--space-8) + var(--safe-top)) calc(var(--space-6) + var(--safe-right))
      calc(var(--space-8) + var(--safe-bottom)) calc(var(--space-6) + var(--safe-left));
    color: var(--color-text-muted);
  }

  .title {
    color: var(--color-text);
    font-size: 28px;
    font-weight: 800;
  }
</style>
