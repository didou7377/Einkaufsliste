<script lang="ts">
  import { onMount } from 'svelte';
  import { backupFileName, readBackupFile, serializeBackup, type BackupFile, type ImportMode } from '../lib/backup';
  import { saveTextFile } from '../lib/save-file';
  import { listsStore } from '../stores/lists.svelte';
  import BottomSheet from './BottomSheet.svelte';

  interface Props {
    onclose: () => void;
    ondone: (message: string) => void;
  }

  let { onclose, ondone }: Props = $props();

  // Raw state: deep proxies cannot be stored in IndexedDB.
  let snapshot = $state.raw<BackupFile | null>(null);
  let pending = $state.raw<BackupFile | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let body = $state<HTMLElement>();
  let fileInput = $state<HTMLInputElement>();
  let mergeButton = $state<HTMLButtonElement>();
  let importButton = $state<HTMLButtonElement>();

  // Loaded in advance: iOS opens its share sheet only directly inside the tap.
  onMount(() => {
    listsStore.repository.exportAll().then(
      (backup) => (snapshot = backup),
      () => (error = 'Die Daten konnten nicht gelesen werden. Bitte versuche es erneut.'),
    );
  });

  function amount(lists: number, items: number): string {
    const listText = lists === 1 ? '1 Liste' : `${lists} Listen`;
    const itemText = items === 1 ? '1 Produkt' : `${items} Produkte`;
    return `${listText} · ${itemText}`;
  }

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  }

  async function exportData() {
    if (!snapshot || busy) return;
    error = null;
    const name = backupFileName(new Date());
    try {
      const result = await saveTextFile(name, serializeBackup(snapshot), body);
      if (result === 'cancelled') return;
      ondone(result === 'shared' ? 'Sicherung wurde geteilt.' : `Sicherung „${name}“ wurde erstellt.`);
    } catch {
      error = 'Die Sicherung konnte nicht gespeichert werden.';
    }
  }

  async function chooseFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    error = null;
    const result = await readBackupFile(file);
    if (!result.ok) {
      error = result.error;
      importButton?.focus();
      return;
    }
    pending = result.value;
    queueMicrotask(() => mergeButton?.focus());
  }

  async function importData(mode: ImportMode) {
    if (!pending || busy) return;
    busy = true;
    error = null;
    const backup = pending;
    try {
      await listsStore.importBackup(backup, mode);
      ondone(`Sicherung importiert: ${amount(backup.lists.length, backup.items.length)}.`);
    } catch {
      error = 'Der Import ist fehlgeschlagen. Deine bisherigen Daten sind unverändert.';
      busy = false;
    }
  }
</script>

<BottomSheet title={pending ? 'Sicherung importieren' : 'Sicherung'} {onclose} testid="backup-sheet">
  <div class="body" bind:this={body}>
    {#if pending}
      <p class="message" data-testid="backup-summary">
        Sicherung vom {formatDate(pending.exportedAt)}<br />
        <strong>{amount(pending.lists.length, pending.items.length)}</strong>
      </p>
      <p class="hint">
        <strong>Zusammenführen</strong> ergänzt deine Listen um die Sicherung.
        <strong>Ersetzen</strong> löscht zuerst alle Listen auf diesem Gerät.
      </p>
      {#if error}
        <p class="error" role="alert">{error}</p>
      {/if}
      <button class="btn btn-primary btn-block" type="button" disabled={busy} bind:this={mergeButton} onclick={() => importData('merge')}>
        Zusammenführen
      </button>
      <button class="btn btn-danger btn-block" type="button" disabled={busy} onclick={() => importData('replace')}>
        Alles ersetzen
      </button>
      <button class="btn btn-secondary btn-block" type="button" disabled={busy} onclick={onclose}>Abbrechen</button>
    {:else}
      <p class="message">
        Deine Listen liegen nur auf diesem Gerät. Sichere sie ab und zu als Datei, um sie wiederherstellen oder
        auf ein anderes Gerät übertragen zu können.
      </p>
      {#if snapshot}
        <p class="hint" data-testid="backup-current">Auf diesem Gerät: {amount(snapshot.lists.length, snapshot.items.length)}</p>
      {/if}
      {#if error}
        <p class="error" role="alert">{error}</p>
      {/if}
      <button class="btn btn-primary btn-block" type="button" disabled={!snapshot} onclick={exportData}>
        Sicherung exportieren
      </button>
      <button class="btn btn-secondary btn-block" type="button" bind:this={importButton} onclick={() => fileInput?.click()}>
        Sicherung importieren …
      </button>
      <input
        bind:this={fileInput}
        hidden
        type="file"
        accept=".json,application/json"
        data-testid="backup-file"
        onchange={chooseFile}
      />
      <button class="btn btn-secondary btn-block" type="button" onclick={onclose}>Schließen</button>
    {/if}
  </div>
</BottomSheet>

<style>
  .body {
    display: grid;
    gap: var(--space-3);
  }

  .message {
    color: var(--color-text-muted);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .message strong {
    color: var(--color-text);
  }

  .hint {
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-align: center;
  }

  .hint strong {
    color: var(--color-text);
  }

  .error {
    padding: var(--space-3);
    border-radius: var(--radius-card);
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
    color: var(--color-text);
    text-align: center;
  }
</style>
