import { UndoBuffer, type UndoOffer } from '../lib/undo';

export interface Notice {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

export const UNDO_FAILED = 'Rückgängig hat nicht geklappt. Bitte lade die Seite neu.';
const NOTICE_DURATION_MS = 5000;

export class ToastStore {
  undoOffer = $state<UndoOffer | null>(null);
  notice = $state<Notice | null>(null);

  private readonly buffer: UndoBuffer;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private nextNoticeId = 1;

  constructor(options: { duration?: number; now?: () => number } = {}) {
    this.buffer = new UndoBuffer({ ...options, onchange: (offer) => (this.undoOffer = offer) });
  }

  offerUndo(message: string, undo: () => Promise<void>): void {
    this.clearNotice();
    this.buffer.offerUndo(message, undo);
  }

  async undo(): Promise<void> {
    try {
      await this.buffer.undo();
    } catch {
      this.show(UNDO_FAILED, 'error');
    }
  }

  dismissUndo(): void {
    this.buffer.dismiss();
  }

  pause(): void {
    this.buffer.pause();
  }

  resume(): void {
    this.buffer.resume();
  }

  show(message: string, tone: Notice['tone'] = 'info'): void {
    this.buffer.dismiss();
    clearTimeout(this.noticeTimer);
    this.notice = { id: this.nextNoticeId++, message, tone };
    this.noticeTimer = setTimeout(() => this.clearNotice(), NOTICE_DURATION_MS);
  }

  clearNotice(): void {
    clearTimeout(this.noticeTimer);
    this.notice = null;
  }
}

export const toastStore = new ToastStore();
