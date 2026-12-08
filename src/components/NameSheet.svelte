<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { LIST_NAME_MAX_LENGTH, validateListName, type NameResult } from '../lib/validation';
  import BottomSheet from './BottomSheet.svelte';

  interface Props {
    title: string;
    submitLabel: string;
    initialValue?: string;
    fieldLabel?: string;
    placeholder?: string;
    maxLength?: number;
    validate?: (raw: string) => NameResult;
    testid?: string;
    onsubmit: (name: string) => Promise<void>;
    onclose: () => void;
    extra?: Snippet;
  }

  let {
    title,
    submitLabel,
    initialValue = '',
    fieldLabel = 'Name der Liste',
    placeholder = 'z. B. Wocheneinkauf',
    maxLength = LIST_NAME_MAX_LENGTH,
    validate = validateListName,
    testid = 'name-sheet',
    onsubmit,
    onclose,
    extra,
  }: Props = $props();

  const fieldId = $props.id();
  // svelte-ignore state_referenced_locally
  let value = $state(initialValue);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let input: HTMLInputElement;

  onMount(() => {
    input.focus();
    input.select();
  });

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    const result = validate(value);
    if (!result.ok) {
      error = result.error;
      input.focus();
      return;
    }
    busy = true;
    try {
      await onsubmit(result.value);
    } catch {
      error = 'Speichern ist fehlgeschlagen. Bitte versuche es erneut.';
      busy = false;
    }
  }
</script>

<BottomSheet {title} {onclose} {testid}>
  <form class="form" onsubmit={handleSubmit} novalidate>
    <label class="visually-hidden" for={fieldId}>{fieldLabel}</label>
    <input
      bind:this={input}
      bind:value
      id={fieldId}
      class="field"
      class:invalid={error}
      type="text"
      name="name"
      maxlength={maxLength}
      autocomplete="off"
      autocapitalize="sentences"
      enterkeyhint="done"
      {placeholder}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={`${fieldId}-hint`}
      oninput={() => (error = null)}
    />
    <p id={`${fieldId}-hint`} class="hint" class:error-text={error} role={error ? 'alert' : undefined}>
      {error ?? `Höchstens ${maxLength} Zeichen`}
    </p>
    <button class="btn btn-primary btn-block" type="submit" disabled={busy}>{submitLabel}</button>
    {@render extra?.()}
    <button class="btn btn-secondary btn-block" type="button" onclick={onclose}>Abbrechen</button>
  </form>
</BottomSheet>

<style>
  .form {
    display: grid;
    gap: var(--space-3);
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
    margin-top: calc(var(--space-1) * -1);
    padding: 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .error-text {
    color: var(--color-danger);
  }
</style>
