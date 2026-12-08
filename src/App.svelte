<script lang="ts">
  import { onMount } from 'svelte';
  import ListDetail from './components/ListDetail.svelte';
  import ListOverview from './components/ListOverview.svelte';
  import StorageNotice from './components/StorageNotice.svelte';
  import Toast from './components/Toast.svelte';
  import UpdateBanner from './components/UpdateBanner.svelte';
  import { installHint } from './stores/install-hint.svelte';
  import { listsStore } from './stores/lists.svelte';
  import { router } from './stores/router.svelte';
  import { updateStore } from './stores/update.svelte';

  onMount(() => {
    void listsStore.load().then(() => installHint.load());
  });
</script>

{#if updateStore.available}
  <UpdateBanner />
{/if}

<div class="shell">
  {#if listsStore.status === 'ready'}
    {#if router.current.name === 'list'}
      {#key router.current.id}
        <ListDetail id={router.current.id} />
      {/key}
    {:else}
      <ListOverview />
    {/if}
  {:else if listsStore.status === 'unavailable' || listsStore.status === 'error'}
    <StorageNotice reason={listsStore.status} onretry={() => listsStore.load()} />
  {:else}
    <p class="loading" data-testid="loading" role="status">Einkauf wird geladen …</p>
  {/if}
</div>

<Toast />

<style>
  .shell {
    max-width: var(--content-max-width);
    min-height: 100dvh;
    margin: 0 auto;
  }

  /* Appears only if loading takes noticeably long, so normal starts do not flash. */
  .loading {
    padding: calc(var(--space-8) + var(--safe-top)) calc(var(--space-6) + var(--safe-right)) 0
      calc(var(--space-6) + var(--safe-left));
    color: var(--color-text-muted);
    animation: loading-appear 0s linear 400ms both;
  }

  @keyframes loading-appear {
    from {
      visibility: hidden;
    }
    to {
      visibility: visible;
    }
  }
</style>
