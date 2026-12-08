<script lang="ts">
  import { onMount } from 'svelte';
  import type { ItemChanges } from '../lib/repository';
  import type { Item } from '../lib/types';
  import {
    ITEM_NAME_MAX_LENGTH,
    ITEM_QUANTITY_MAX_LENGTH,
    validateItemName,
    validateItemQuantity,
  } from '../lib/validation';
  import BottomSheet from './BottomSheet.svelte';

  interface Props {
    item: Item;
    onsubmit: (changes: ItemChanges) => Promise<void>;
    ondelete: (event: MouseEvent) => void;
    onclose: () => void;
  }

  let { item, onsubmit, ondelete, onclose }: Props = $props();

  const fieldId = $props.id();
  // svelte-ignore state_referenced_locally
  let name = $state(item.name);
  // svelte-ignore state_referenced_locally
  let quantity = $state(item.quantity);
  let nameError = $state<string | null>(null);
  let quantityError = $state<string | null>(null);
  let saveError = $state<string | null>(null);
  let busy = $state(false);
  let nameInput: HTMLInputElement;
  let quantityInput: HTMLInputElement;

  onMount(() => {
    nameInput.focus();
    nameInput.select();
  });

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    const nameResult = validateItemName(name);
    const quantityResult = validateItemQuantity(quantity);
    nameError = nameResult.ok ? null : nameResult.error;
    quantityError = quantityResult.ok ? null : quantityResult.error;
    if (!nameResult.ok) {
      nameInput.focus();
      return;
    }
    if (!quantityResult.ok) {
      quantityInput.focus();
      return;
    }
    busy = true;
    saveError = null;
    try {
      await onsubmit({ name: nameResult.value, quantity: quantityResult.value });
    } catch {
      saveError = 'Speichern ist fehlgeschlagen. Bitte versuche es erneut.';
      busy = false;
    }
  }
</script>

<BottomSheet title="Produkt bearbeiten" {onclose} testid="item-sheet">
  <form class="form" onsubmit={handleSubmit} novalidate>
    <div class="group">
      <label class="label" for={`${fieldId}-name`}>Name des Produkts</label>
      <input
        bind:this={nameInput}
        bind:value={name}
        id={`${fieldId}-name`}
        class="field"
        class:invalid={nameError}
        type="text"
        name="name"
        maxlength={ITEM_NAME_MAX_LENGTH}
        autocomplete="off"
        autocapitalize="sentences"
        enterkeyhint="next"
        placeholder="z. B. Milch"
        aria-invalid={nameError ? 'true' : undefined}
        aria-describedby={`${fieldId}-name-hint`}
        oninput={() => (nameError = null)}
      />
      <p id={`${fieldId}-name-hint`} class="hint" class:error-text={nameError} role={nameError ? 'alert' : undefined}>
        {nameError ?? `Höchstens ${ITEM_NAME_MAX_LENGTH} Zeichen`}
      </p>
    </div>

    <div class="group">
      <label class="label" for={`${fieldId}-quantity`}>Menge (optional)</label>
      <input
        bind:this={quantityInput}
        bind:value={quantity}
        id={`${fieldId}-quantity`}
        class="field"
        class:invalid={quantityError}
        type="text"
        name="quantity"
        maxlength={ITEM_QUANTITY_MAX_LENGTH}
        autocomplete="off"
        autocapitalize="off"
        enterkeyhint="done"
        placeholder="z. B. 2 oder 500 g"
        aria-invalid={quantityError ? 'true' : undefined}
        aria-describedby={`${fieldId}-quantity-hint`}
        oninput={() => (quantityError = null)}
      />
      <p
        id={`${fieldId}-quantity-hint`}
        class="hint"
        class:error-text={quantityError}
        role={quantityError ? 'alert' : undefined}
      >
        {quantityError ?? `Leer lassen für keine Menge · höchstens ${ITEM_QUANTITY_MAX_LENGTH} Zeichen`}
      </p>
    </div>

    {#if saveError}
      <p class="hint error-text" role="alert">{saveError}</p>
    {/if}
    <button class="btn btn-primary btn-block" type="submit" disabled={busy}>Speichern</button>
    <button class="btn btn-danger btn-block" type="button" onclick={ondelete}>Produkt löschen</button>
    <button class="btn btn-secondary btn-block" type="button" onclick={onclose}>Abbrechen</button>
  </form>
</BottomSheet>

<style>
  .form {
    display: grid;
    gap: var(--space-3);
  }

  .group {
    display: grid;
    gap: var(--space-2);
  }

  .label {
    padding: 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    font-weight: 600;
  }

  .field {
    width: 100%;
    min-height: 52px;
    padding: 0 var(--space-4);
    border: 2px solid var(--color-border);
    border-radius: 12px;
    background: var(--color-bg);
    font-size: 17px;
  }

  .field:focus {
    outline: none;
    border-color: var(--color-interactive);
  }

  .field.invalid {
    border-color: var(--color-danger);
  }

  .hint {
    padding: 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .error-text {
    color: var(--color-danger);
  }
</style>
