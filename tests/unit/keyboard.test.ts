import { describe, expect, it } from 'vitest';
import { keyboardInset } from '../../src/lib/keyboard';

describe('keyboardInset', () => {
  it('is 0 without a keyboard', () => {
    expect(keyboardInset(667, { height: 667, offsetTop: 0, scale: 1 })).toBe(0);
  });

  it('is the height covered by the keyboard', () => {
    expect(keyboardInset(667, { height: 401, offsetTop: 0, scale: 1 })).toBe(266);
  });

  it('accounts for the visual viewport being scrolled', () => {
    expect(keyboardInset(667, { height: 401, offsetTop: 120, scale: 1 })).toBe(146);
  });

  it('ignores pinch zoom', () => {
    expect(keyboardInset(667, { height: 333, offsetTop: 40, scale: 2 })).toBe(0);
  });

  it('never becomes negative', () => {
    expect(keyboardInset(667, { height: 700, offsetTop: 0, scale: 1 })).toBe(0);
  });
});
