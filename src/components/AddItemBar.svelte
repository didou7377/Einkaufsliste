<script lang="ts">
  import { onMount } from 'svelte';
  import { trackKeyboardInset } from '../lib/keyboard';
  import { ITEM_NAME_MAX_LENGTH, ITEM_QUANTITY_MAX_LENGTH } from '../lib/validation';

  interface Props {
    onadd: (name: string, quantity: string) => boolean;
  }

  let { onadd }: Props = $props();

  const fieldId = $props.id();
  let value = $state('');
  let quantity = $state('');
  let input: HTMLInputElement;
  let quantityInput: HTMLInputElement;
  let keyboard = $state(0);

  onMount(() => trackKeyboardInset((inset) => (keyboard = inset)));

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (onadd(value, quantity)) {
      value = '';
      quantity = '';
    } else if (value.trim() === '') {
      value = '';
    }
    input.focus();
  }
</script>

<form
  class="bar"
  class:keyboard-open={keyboard > 0}
  style:transform={keyboard > 0 ? `translateY(${-keyboard}px)` : undefined}
  data-testid="add-item-bar"
  aria-label="Produkt hinzufügen"
  onsubmit={handleSubmit}
  novalidate
>
  <label class="visually-hidden" for={fieldId}>Produkt hinzufügen</label>
  <input
    bind:this={input}
    bind:value
    id={fieldId}
    class="field"
    type="text"
    name="item"
    maxlength={ITEM_NAME_MAX_LENGTH}
    autocomplete="off"
    autocapitalize="sentences"
    enterkeyhint="enter"
    placeholder="Produkt …"
  />
  <label class="visually-hidden" for={`${fieldId}-quantity`}>Menge (optional)</label>
  <input
    bind:this={quantityInput}
    bind:value={quantity}
    id={`${fieldId}-quantity`}
    class="field quantity"
    type="text"
    name="quantity"
    maxlength={ITEM_QUANTITY_MAX_LENGTH}
    autocomplete="off"
    autocapitalize="off"
    enterkeyhint="enter"
    placeholder="Menge"
  />
  <!-- Keeping the pointer from blurring the field keeps the keyboard open for the next product. -->
  <button
    class="add"
    type="submit"
    aria-label="Hinzufügen"
    onpointerdown={(event) => {
      if (document.activeElement === input || document.activeElement === quantityInput) event.preventDefault();
    }}
  >
    <svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true">
      <path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
    </svg>
  </button>
</form>

<style>
  .bar {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 5;
    display: flex;
    gap: var(--space-2);
    width: 100%;
    max-width: var(--content-max-width);
    margin: 0 auto;
    padding: var(--space-3) calc(var(--space-4) + var(--safe-right)) calc(var(--space-3) + var(--safe-bottom))
      calc(var(--space-4) + var(--safe-left));
    background: color-mix(in srgb, var(--color-bg) 92%, transparent);
    -webkit-backdrop-filter: saturate(180%) blur(16px);
    backdrop-filter: saturate(180%) blur(16px);
    border-top: 1px solid var(--color-border);
  }

  .keyboard-open {
    padding-bottom: var(--space-3);
  }

  .field {
    flex: 1;
    min-width: 0;
    min-height: 52px;
    padding: 0 var(--space-4);
    border: 2px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: var(--color-surface);
    font-size: 17px;
  }

  .quantity {
    flex: none;
    width: 84px;
    padding: 0 var(--space-3);
  }

  .field:focus {
    outline: none;
    border-color: var(--color-interactive);
  }

  .add {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 52px;
    height: 52px;
    border: 0;
    border-radius: var(--radius-pill);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    transition: transform var(--duration-fast) ease;
  }

  .add:active {
    background: var(--color-interactive-pressed);
    transform: scale(0.95);
  }
</style>
