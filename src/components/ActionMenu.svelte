<script lang="ts" module>
  export interface MenuAction {
    label: string;
    danger?: boolean;
    onselect: () => void;
  }
</script>

<script lang="ts">
  import BottomSheet from './BottomSheet.svelte';

  interface Props {
    title: string;
    actions: MenuAction[];
    onclose: () => void;
  }

  let { title, actions, onclose }: Props = $props();
</script>

<BottomSheet {title} {onclose} testid="action-menu">
  <ul class="menu" role="menu" aria-label={title}>
    {#each actions as action (action.label)}
      <li role="none">
        <button class="item" class:danger={action.danger} type="button" role="menuitem" onclick={action.onselect}>
          {action.label}
        </button>
      </li>
    {/each}
  </ul>
  <button class="btn btn-secondary btn-block cancel" type="button" onclick={onclose}>Abbrechen</button>
</BottomSheet>

<style>
  .menu {
    margin: 0;
    padding: 0;
    list-style: none;
    border-radius: var(--radius-card);
    background: var(--color-bg);
    overflow: hidden;
  }

  .menu li + li {
    border-top: 1px solid var(--color-border);
  }

  .item {
    display: block;
    width: 100%;
    min-height: 56px;
    padding: 0 var(--space-4);
    border: 0;
    background: transparent;
    font-size: var(--font-size-body);
    font-weight: 500;
    text-align: left;
  }

  .item:focus-visible {
    outline-offset: -3px;
    border-radius: var(--radius-card);
  }

  .item:active {
    background: var(--color-surface-pressed);
  }

  .danger {
    color: var(--color-danger);
  }

  .cancel {
    margin-top: var(--space-3);
  }
</style>
