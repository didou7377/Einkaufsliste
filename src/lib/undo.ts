export const UNDO_DURATION_MS = 5000;

export interface UndoOffer {
  id: number;
  message: string;
}

export interface UndoBufferOptions {
  duration?: number;
  onchange: (offer: UndoOffer | null) => void;
  now?: () => number;
}

/**
 * Holds at most one undoable action for a limited time. A new offer replaces the previous one,
 * which then becomes final. While paused (pointer or focus on the toast) the time does not run out.
 */
export class UndoBuffer {
  private current: (UndoOffer & { undo: () => Promise<void> }) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private remaining = 0;
  private startedAt = 0;
  private paused = false;
  private nextId = 1;
  private readonly duration: number;
  private readonly now: () => number;

  constructor(private readonly options: UndoBufferOptions) {
    this.duration = options.duration ?? UNDO_DURATION_MS;
    this.now = options.now ?? Date.now;
  }

  get offer(): UndoOffer | null {
    return this.current && { id: this.current.id, message: this.current.message };
  }

  offerUndo(message: string, undo: () => Promise<void>): void {
    this.current = { id: this.nextId++, message, undo };
    this.remaining = this.duration;
    this.paused = false;
    this.start();
    this.options.onchange(this.offer);
  }

  /** Runs the pending undo once; afterwards the offer is gone. */
  async undo(): Promise<void> {
    const pending = this.current;
    if (!pending) return;
    this.clear();
    await pending.undo();
  }

  dismiss(): void {
    if (this.current) this.clear();
  }

  pause(): void {
    if (!this.current || this.paused) return;
    this.paused = true;
    clearTimeout(this.timer);
    this.remaining = Math.max(0, this.remaining - (this.now() - this.startedAt));
  }

  resume(): void {
    if (!this.current || !this.paused) return;
    this.paused = false;
    this.start();
  }

  private start(): void {
    clearTimeout(this.timer);
    this.startedAt = this.now();
    this.timer = setTimeout(() => this.dismiss(), this.remaining);
  }

  private clear(): void {
    clearTimeout(this.timer);
    this.current = null;
    this.paused = false;
    this.options.onchange(null);
  }
}
