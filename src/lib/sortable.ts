import { motionDuration } from './motion';

export type SortInput = 'pointer' | 'keyboard';

export interface SortEvent {
  type: 'grab' | 'move' | 'drop' | 'cancel';
  input: SortInput;
  from: number;
  to: number;
  count: number;
}

export interface SortableOptions {
  /** Only this element starts dragging, so scrolling and tapping the row never move it. */
  handleSelector: string;
  itemSelector?: string;
  onReorder(from: number, to: number): void | Promise<void>;
  announce?(event: SortEvent): void;
  /** Visible area in viewport coordinates, e.g. between a sticky header and a fixed bottom bar. */
  scrollBounds?(): { top: number; bottom: number };
}

export const ACTIVE_CLASS = 'sort-active';
export const BUSY_CLASS = 'sort-busy';

const EDGE = 64;
const MAX_SCROLL_STEP = 14;

interface Session {
  input: SortInput;
  item: HTMLElement;
  handle: HTMLElement;
  items: HTMLElement[];
  heights: number[];
  tops: number[];
  bottoms: number[];
  centers: number[];
  /** Space between neighbouring items, e.g. the gap between cards. */
  gap: number;
  from: number;
  to: number;
  minOffset: number;
  maxOffset: number;
  pointerId: number;
  startY: number;
  startScroll: number;
  clientY: number;
  frame: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function createSortable(container: HTMLElement, options: SortableOptions): { destroy(): void } {
  const itemSelector = options.itemSelector ?? ':scope > *';
  let session: Session | null = null;

  const itemsOf = () => [...container.querySelectorAll<HTMLElement>(itemSelector)];
  const bounds = () => options.scrollBounds?.() ?? { top: 0, bottom: window.innerHeight };

  function handleOf(target: EventTarget | null): HTMLElement | null {
    const handle = target instanceof Element ? target.closest<HTMLElement>(options.handleSelector) : null;
    return handle && container.contains(handle) ? handle : null;
  }

  function announce(type: SortEvent['type'], s: Session) {
    options.announce?.({ type, input: s.input, from: s.from, to: s.to, count: s.items.length });
  }

  function begin(input: SortInput, handle: HTMLElement): Session | null {
    const items = itemsOf();
    const item = items.find((el) => el.contains(handle));
    if (!item) return null;
    const from = items.indexOf(item);
    const scroll = window.scrollY;
    const rects = items.map((el) => el.getBoundingClientRect());
    const shift = `transform ${motionDuration(150)}ms ease`;
    for (const el of items) el.style.transition = el === item && input === 'pointer' ? 'none' : shift;
    item.classList.add(ACTIVE_CLASS);
    container.classList.add(BUSY_CLASS);
    const s: Session = {
      input,
      item,
      handle,
      items,
      heights: rects.map((r) => r.height),
      tops: rects.map((r) => r.top + scroll),
      bottoms: rects.map((r) => r.bottom + scroll),
      centers: rects.map((r) => r.top + scroll + r.height / 2),
      gap: rects.length > 1 ? Math.max(0, rects[1].top - rects[0].bottom) : 0,
      from,
      to: from,
      minOffset: rects[0].top - rects[from].top,
      maxOffset: rects[rects.length - 1].bottom - rects[from].bottom,
      pointerId: -1,
      startY: 0,
      startScroll: scroll,
      clientY: 0,
      frame: 0,
    };
    session = s;
    announce('grab', s);
    return s;
  }

  function slotOffset(s: Session, to: number): number {
    if (to > s.from) return s.bottoms[to] - s.bottoms[s.from];
    if (to < s.from) return s.tops[to] - s.tops[s.from];
    return 0;
  }

  // A neighbour gives way once the dragged row's leading edge passes its centre.
  function targetFor(s: Session, offset: number): number {
    const top = s.centers[s.from] - s.heights[s.from] / 2 + offset;
    const bottom = top + s.heights[s.from];
    let to = s.from;
    for (let i = s.from + 1; i < s.items.length; i++) if (bottom >= s.centers[i]) to = i;
    for (let i = s.from - 1; i >= 0; i--) if (top <= s.centers[i]) to = i;
    return to;
  }

  function layout(s: Session, offset: number) {
    const height = s.heights[s.from] + s.gap;
    s.items.forEach((el, i) => {
      let y = 0;
      if (i === s.from) y = offset;
      else if (s.from < i && i <= s.to) y = -height;
      else if (s.to <= i && i < s.from) y = height;
      el.style.transform = y ? `translateY(${y}px)` : '';
    });
  }

  function moveTo(s: Session, to: number, offset: number) {
    if (to !== s.to) {
      s.to = to;
      announce('move', s);
    }
    layout(s, offset);
  }

  function updatePointer(s: Session) {
    const offset = clamp(s.clientY - s.startY + window.scrollY - s.startScroll, s.minOffset, s.maxOffset);
    moveTo(s, targetFor(s, offset), offset);
  }

  function autoScroll() {
    const s = session;
    if (!s || s.input !== 'pointer') return;
    const { top, bottom } = bounds();
    let step = 0;
    if (s.clientY < top + EDGE) step = -((top + EDGE - s.clientY) / EDGE) * MAX_SCROLL_STEP;
    else if (s.clientY > bottom - EDGE) step = ((s.clientY - bottom + EDGE) / EDGE) * MAX_SCROLL_STEP;
    step = Math.round(clamp(step, -MAX_SCROLL_STEP, MAX_SCROLL_STEP));
    if (step) {
      const before = window.scrollY;
      window.scrollBy(0, step);
      if (window.scrollY !== before) updatePointer(s);
    }
    s.frame = requestAnimationFrame(autoScroll);
  }

  function reveal(s: Session) {
    const top = s.centers[s.from] + slotOffset(s, s.to) - s.heights[s.from] / 2 - window.scrollY;
    const bottom = top + s.heights[s.from];
    const visible = bounds();
    if (top < visible.top) window.scrollBy(0, top - visible.top);
    else if (bottom > visible.bottom) window.scrollBy(0, bottom - visible.bottom);
  }

  function finish(commit: boolean) {
    const s = session;
    if (!s) return;
    session = null;
    cancelAnimationFrame(s.frame);
    removePointerListeners();
    for (const el of s.items) {
      el.style.transition = 'none';
      el.style.transform = '';
    }
    s.item.classList.remove(ACTIVE_CLASS);
    container.classList.remove(BUSY_CLASS);
    requestAnimationFrame(() => {
      for (const el of s.items) el.style.transition = '';
    });
    if (!commit) s.to = s.from;
    announce(commit ? 'drop' : 'cancel', s);
    if (s.to === s.from) return;

    const hadFocus = document.activeElement === s.handle;
    void Promise.resolve(options.onReorder(s.from, s.to)).then(
      () => {
        if (!hadFocus) return;
        const handle = itemsOf()[s.to]?.querySelector<HTMLElement>(options.handleSelector);
        if (handle && document.activeElement !== handle) handle.focus({ preventScroll: true });
      },
      () => undefined,
    );
  }

  function onPointerDown(event: PointerEvent) {
    if (session || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const handle = handleOf(event.target);
    if (!handle) return;
    event.preventDefault();
    const s = begin('pointer', handle);
    if (!s) return;
    s.pointerId = event.pointerId;
    s.startY = s.clientY = event.clientY;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointers cannot be captured; the window listeners still follow them.
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onWindowKeyDown);
    s.frame = requestAnimationFrame(autoScroll);
  }

  function onPointerMove(event: PointerEvent) {
    if (!session || event.pointerId !== session.pointerId) return;
    event.preventDefault();
    session.clientY = event.clientY;
    updatePointer(session);
  }

  function onPointerUp(event: PointerEvent) {
    if (!session || event.pointerId !== session.pointerId) return;
    session.clientY = event.clientY;
    updatePointer(session);
    finish(true);
  }

  function onPointerCancel(event: PointerEvent) {
    if (session && event.pointerId === session.pointerId) finish(false);
  }

  function onWindowKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || session?.input !== 'pointer') return;
    event.preventDefault();
    finish(false);
  }

  function removePointerListeners() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('keydown', onWindowKeyDown);
  }

  function onKeyDown(event: KeyboardEvent) {
    const handle = handleOf(event.target);
    if (!handle || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.repeat && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      return;
    }
    if (!session) {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      const s = begin('keyboard', handle);
      if (s) layout(s, 0);
      return;
    }
    const s = session;
    if (s.input !== 'keyboard' || s.handle !== handle) return;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowDown': {
        event.preventDefault();
        const to = clamp(s.to + (event.key === 'ArrowUp' ? -1 : 1), 0, s.items.length - 1);
        moveTo(s, to, slotOffset(s, to));
        reveal(s);
        break;
      }
      case ' ':
      case 'Enter':
        event.preventDefault();
        finish(true);
        break;
      case 'Escape':
        event.preventDefault();
        finish(false);
        break;
      case 'Tab':
        finish(false);
        break;
    }
  }

  function onFocusOut(event: FocusEvent) {
    if (session?.input === 'keyboard' && event.target === session.handle) finish(false);
  }

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('keydown', onKeyDown);
  container.addEventListener('focusout', onFocusOut);

  return {
    destroy() {
      finish(false);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('keydown', onKeyDown);
      container.removeEventListener('focusout', onFocusOut);
    },
  };
}
