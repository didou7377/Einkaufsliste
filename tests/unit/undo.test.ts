import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNDO_DURATION_MS, UndoBuffer } from '../../src/lib/undo';
import { ToastStore, UNDO_FAILED } from '../../src/stores/toast.svelte';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function buffer() {
  const onchange = vi.fn();
  return { onchange, undo: new UndoBuffer({ onchange, now: () => Date.now() }) };
}

describe('UndoBuffer', () => {
  it('offers an undo for 5 seconds', () => {
    const { undo, onchange } = buffer();
    undo.offerUndo('„Milch“ gelöscht.', vi.fn());
    expect(onchange).toHaveBeenLastCalledWith({ id: 1, message: '„Milch“ gelöscht.' });
    vi.advanceTimersByTime(UNDO_DURATION_MS - 1);
    expect(undo.offer).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(undo.offer).toBeNull();
    expect(onchange).toHaveBeenLastCalledWith(null);
  });

  it('runs the undo exactly once', async () => {
    const { undo } = buffer();
    const restore = vi.fn().mockResolvedValue(undefined);
    undo.offerUndo('x', restore);
    await undo.undo();
    await undo.undo();
    expect(restore).toHaveBeenCalledTimes(1);
    expect(undo.offer).toBeNull();
  });

  it('replaces an older offer, which then becomes final', async () => {
    const { undo } = buffer();
    const first = vi.fn();
    const second = vi.fn().mockResolvedValue(undefined);
    undo.offerUndo('eins', first);
    vi.advanceTimersByTime(4000);
    undo.offerUndo('zwei', second);
    vi.advanceTimersByTime(4000);
    expect(undo.offer?.message).toBe('zwei');
    await undo.undo();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalled();
  });

  it('does not expire while paused and keeps the remaining time', () => {
    const { undo } = buffer();
    undo.offerUndo('x', vi.fn());
    vi.advanceTimersByTime(3000);
    undo.pause();
    vi.advanceTimersByTime(60_000);
    expect(undo.offer).not.toBeNull();
    undo.resume();
    vi.advanceTimersByTime(1999);
    expect(undo.offer).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(undo.offer).toBeNull();
  });
});

describe('ToastStore', () => {
  it('shows an error when the undo fails', async () => {
    const store = new ToastStore();
    store.offerUndo('x', () => Promise.reject(new Error('kaputt')));
    await store.undo();
    expect(store.undoOffer).toBeNull();
    expect(store.notice).toMatchObject({ message: UNDO_FAILED, tone: 'error' });
  });

  it('a notice ends a pending undo and disappears after 5 seconds', () => {
    const store = new ToastStore();
    store.offerUndo('x', vi.fn());
    store.show('Sicherung importiert.');
    expect(store.undoOffer).toBeNull();
    expect(store.notice?.message).toBe('Sicherung importiert.');
    vi.advanceTimersByTime(5000);
    expect(store.notice).toBeNull();
  });
});
