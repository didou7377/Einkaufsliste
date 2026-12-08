<script lang="ts">
  import BottomSheet from './BottomSheet.svelte';

  interface Props {
    title: string;
    message: string;
    confirmLabel: string;
    onconfirm: () => Promise<void>;
    onclose: () => void;
  }

  let { title, message, confirmLabel, onconfirm, onclose }: Props = $props();

  let busy = $state(false);
  let error = $state<string | null>(null);

  async function confirm() {
    if (busy) return;
    busy = true;
    try {
      await onconfirm();
    } catch {
      error = 'Das hat nicht geklappt. Bitte versuche es erneut.';
      busy = false;
    }
  }
</script>

<BottomSheet {title} {onclose} testid="confirm-sheet">
  <div class="body">
    <p class="message">{message}</p>
    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
    <button class="btn btn-danger btn-block" type="button" disabled={busy} onclick={confirm}>
      {confirmLabel}
    </button>
    <!-- svelte-ignore a11y_autofocus -->
    <button class="btn btn-secondary btn-block" type="button" autofocus onclick={onclose}>Abbrechen</button>
  </div>
</BottomSheet>

<style>
  .body {
    display: grid;
    gap: var(--space-3);
  }

  .message {
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .error {
    color: var(--color-danger);
    text-align: center;
  }
</style>
