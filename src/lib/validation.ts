export const LIST_NAME_MAX_LENGTH = 60;
export const ITEM_NAME_MAX_LENGTH = 80;
export const ITEM_QUANTITY_MAX_LENGTH = 20;

export type NameResult = { ok: true; value: string } | { ok: false; error: string };

export function normalizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function validateName(raw: string, maxLength: number): NameResult {
  const value = normalizeName(raw);
  if (value.length === 0) {
    return { ok: false, error: 'Bitte gib einen Namen ein.' };
  }
  if (value.length > maxLength) {
    return { ok: false, error: `Der Name darf höchstens ${maxLength} Zeichen lang sein.` };
  }
  return { ok: true, value };
}

export function validateListName(raw: string): NameResult {
  return validateName(raw, LIST_NAME_MAX_LENGTH);
}

export function validateItemName(raw: string): NameResult {
  return validateName(raw, ITEM_NAME_MAX_LENGTH);
}

/** The quantity is optional: an empty value is valid and means "no quantity". */
export function validateItemQuantity(raw: string): NameResult {
  const value = normalizeName(raw);
  if (value.length > ITEM_QUANTITY_MAX_LENGTH) {
    return { ok: false, error: `Die Menge darf höchstens ${ITEM_QUANTITY_MAX_LENGTH} Zeichen lang sein.` };
  }
  return { ok: true, value };
}
