/**
 * Height of the area hidden below the visual viewport, i.e. the on-screen keyboard on iOS,
 * where `position: fixed; bottom: 0` stays attached to the layout viewport behind the keyboard.
 */
export function keyboardInset(
  layoutHeight: number,
  viewport: Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>,
): number {
  // Pinch zoom also shrinks the visual viewport; only a keyboard does so at scale 1.
  if (Math.abs(viewport.scale - 1) > 0.01) return 0;
  return Math.max(0, Math.round(layoutHeight - viewport.height - viewport.offsetTop));
}

/** Calls `onchange` with the current keyboard inset; returns a cleanup function. */
export function trackKeyboardInset(onchange: (inset: number) => void): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => undefined;
  const update = () => onchange(keyboardInset(window.innerHeight, viewport));
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
  return () => {
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
  };
}
