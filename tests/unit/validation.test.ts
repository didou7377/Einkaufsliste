import { describe, expect, it } from 'vitest';
import {
  ITEM_NAME_MAX_LENGTH,
  ITEM_QUANTITY_MAX_LENGTH,
  LIST_NAME_MAX_LENGTH,
  normalizeName,
  validateItemName,
  validateItemQuantity,
  validateListName,
} from '../../src/lib/validation';

describe('validateItemQuantity', () => {
  it('accepts free text and returns it trimmed', () => {
    expect(validateItemQuantity('  500   g ')).toEqual({ ok: true, value: '500 g' });
    expect(validateItemQuantity('2')).toEqual({ ok: true, value: '2' });
  });

  it('accepts an empty quantity', () => {
    expect(validateItemQuantity('   ')).toEqual({ ok: true, value: '' });
  });

  it('limits the length to 20 characters', () => {
    expect(ITEM_QUANTITY_MAX_LENGTH).toBe(20);
    expect(validateItemQuantity('9'.repeat(20)).ok).toBe(true);
    expect(validateItemQuantity('9'.repeat(21))).toEqual({
      ok: false,
      error: 'Die Menge darf höchstens 20 Zeichen lang sein.',
    });
  });
});

describe('validateItemName', () => {
  it('accepts and trims a product name', () => {
    expect(validateItemName('  2× Milch ')).toEqual({ ok: true, value: '2× Milch' });
  });

  it.each(['', '   '])('rejects empty input %j', (input) => {
    expect(validateItemName(input).ok).toBe(false);
  });

  it('allows exactly 80 characters and rejects more', () => {
    expect(ITEM_NAME_MAX_LENGTH).toBe(80);
    expect(validateItemName('m'.repeat(80)).ok).toBe(true);
    expect(validateItemName('m'.repeat(81))).toEqual({ ok: false, error: 'Der Name darf höchstens 80 Zeichen lang sein.' });
  });
});

describe('normalizeName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeName('  Wochen \t einkauf \n')).toBe('Wochen einkauf');
  });
});

describe('validateListName', () => {
  it('accepts a regular name and returns it trimmed', () => {
    expect(validateListName('  Drogerie ')).toEqual({ ok: true, value: 'Drogerie' });
  });

  it.each(['', ' ', '   \t\n '])('rejects empty or whitespace-only input %j', (input) => {
    const result = validateListName(input);
    expect(result.ok).toBe(false);
  });

  it('accepts exactly the maximum length', () => {
    const name = 'a'.repeat(LIST_NAME_MAX_LENGTH);
    expect(validateListName(name)).toEqual({ ok: true, value: name });
  });

  it('rejects names longer than the maximum length', () => {
    const result = validateListName('a'.repeat(LIST_NAME_MAX_LENGTH + 1));
    expect(result).toEqual({ ok: false, error: 'Der Name darf höchstens 60 Zeichen lang sein.' });
  });

  it('measures the length after trimming', () => {
    const name = `  ${'b'.repeat(LIST_NAME_MAX_LENGTH)}  `;
    expect(validateListName(name).ok).toBe(true);
  });
});
