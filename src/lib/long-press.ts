import type { Attachment } from 'svelte/attachments';

export const LONG_PRESS_MS = 500;
/** Moving further than this before the delay ends counts as scrolling, not as a long press. */
export const LONG_PRESS_TOLERANCE_PX = 10;
/** How long after releasing a long or moved press its trailing click is swallowed. */
const CLICK_GUARD_MS = 800;

export interface LongPressOptions {
  onLongPress(): void;
  delay?: number;
  tolerance?: number;
}

interface Press {
  pointerId: number;
  x: number;
  y: number;
  timer: ReturnType<typeof setTimeout>;
  /** `moved`: aborted by moving or scrolling, but still held until pointerup. */
  state: 'pending' | 'fired' | 'moved';
}

/**
 * Calls `onLongPress` once when the element is held for `delay` ms with a finger, pen or the
 * primary mouse button. A short press keeps its normal click; the click that ends a long press is
 * swallowed, so the element's own action (open, check) never runs as well. Moving, scrolling or a
 * cancelled pointer abort the press; a moved press also loses its click, with the mouse as well. The context menu key and Shift+F10 are the keyboard equivalent.
 */
export function createLongPress(element: HTMLElement, options: LongPressOptions): { destroy(): void } {
  const delay = options.delay ?? LONG_PRESS_MS;
  const tolerance = options.tolerance ?? LONG_PRESS_TOLERANCE_PX;
  let press: Press | null = null;
  let guardTimer: ReturnType<typeof setTimeout> | undefined;

  function swallowClick(event: MouseEvent) {
    event.preventDefault();
    event.stopImmediatePropagation();
    releaseGuard();
  }

  function releaseGuard() {
    clearTimeout(guardTimer);
    window.removeEventListener('click', swallowClick, true);
    window.removeEventListener('pointerdown', releaseGuard, true);
  }

  function armGuard() {
    releaseGuard();
    window.addEventListener('click', swallowClick, true);
    // A new press elsewhere must keep its click.
    window.addEventListener('pointerdown', releaseGuard, true);
  }

  function end() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
    window.removeEventListener('pointermove', onPointerMove, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerCancel, true);
    window.removeEventListener('scroll', onScroll, true);
  }

  function fire() {
    if (!press || press.state !== 'pending') return;
    press.state = 'fired';
    armGuard();
    navigator.vibrate?.(10);
    options.onLongPress();
  }

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    end();
    press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, timer: setTimeout(fire, delay), state: 'pending' };
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('scroll', onScroll, true);
  }

  function abort() {
    if (!press || press.state !== 'pending') return;
    clearTimeout(press.timer);
    press.state = 'moved';
  }

  function onPointerMove(event: PointerEvent) {
    if (!press || press.state !== 'pending' || event.pointerId !== press.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > tolerance) abort();
  }

  function onPointerUp(event: PointerEvent) {
    if (!press || event.pointerId !== press.pointerId) return;
    const state = press.state;
    end();
    if (state === 'pending') return;
    if (state === 'moved') armGuard();
    clearTimeout(guardTimer);
    guardTimer = setTimeout(releaseGuard, CLICK_GUARD_MS);
  }

  function onPointerCancel(event: PointerEvent) {
    if (press && event.pointerId === press.pointerId) end();
  }

  function onScroll() {
    abort();
  }

  // Blocks the browser's own long-press menus (link preview, "open in new tab") on this element.
  function onContextMenu(event: Event) {
    event.preventDefault();
  }

  function onDragStart(event: Event) {
    event.preventDefault();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.repeat) return;
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
      event.preventDefault();
      options.onLongPress();
    }
  }

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('contextmenu', onContextMenu);
  element.addEventListener('dragstart', onDragStart);
  element.addEventListener('keydown', onKeyDown);

  return {
    destroy() {
      end();
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('contextmenu', onContextMenu);
      element.removeEventListener('dragstart', onDragStart);
      element.removeEventListener('keydown', onKeyDown);
    },
  };
}

export function longPress(onLongPress: () => void): Attachment<HTMLElement> {
  return (element) => {
    const handle = createLongPress(element, { onLongPress });
    return () => handle.destroy();
  };
}
