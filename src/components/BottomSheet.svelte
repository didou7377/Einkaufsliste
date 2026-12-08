<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  interface Props {
    title: string;
    onclose: () => void;
    testid?: string;
    children: Snippet;
  }

  let { title, onclose, testid, children }: Props = $props();

  let dialog: HTMLDialogElement;
  const titleId = $props.id();

  onMount(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  });

  function handleCancel(event: Event) {
    event.preventDefault();
    onclose();
  }

  function handleBackdrop(event: MouseEvent) {
    if (event.target === dialog) onclose();
  }
</script>

<dialog
  bind:this={dialog}
  class="sheet"
  aria-labelledby={titleId}
  data-testid={testid}
  oncancel={handleCancel}
  onclick={handleBackdrop}
>
  <div class="panel">
    <div class="grabber" aria-hidden="true"></div>
    <h2 id={titleId} class="title">{title}</h2>
    {@render children()}
  </div>
</dialog>

<style>
  .sheet {
    position: fixed;
    inset: auto 0 0 0;
    width: 100%;
    max-width: var(--content-max-width);
    max-height: 100dvh;
    margin: 0 auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--color-text);
    overflow: visible;
  }

  .sheet::backdrop {
    background: var(--color-backdrop);
  }

  .panel {
    padding: var(--space-2) calc(var(--space-4) + var(--safe-right))
      calc(var(--space-4) + var(--safe-bottom)) calc(var(--space-4) + var(--safe-left));
    background: var(--color-surface);
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -4px 24px rgb(0 0 0 / 0.12);
    animation: slide-up var(--duration-medium) var(--ease-out);
  }

  .grabber {
    width: 36px;
    height: 5px;
    margin: 0 auto var(--space-3);
    border-radius: var(--radius-pill);
    background: var(--color-border);
  }

  .title {
    margin-bottom: var(--space-4);
    font-size: 20px;
    font-weight: 700;
    text-align: center;
    overflow-wrap: anywhere;
  }

  @keyframes slide-up {
    from {
      transform: translateY(100%);
    }
    to {
      transform: translateY(0);
    }
  }
</style>
