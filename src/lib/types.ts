export type Id = string;

export interface ShoppingList {
  id: Id;
  name: string;
  /** Manual order of the overview, ascending. */
  position: number;
  createdAt: number;
  updatedAt: number;
}

export interface Item {
  id: Id;
  listId: Id;
  name: string;
  /** Free text such as "2" or "500 g"; empty when no quantity was given. */
  quantity: string;
  checked: boolean;
  position: number;
  checkedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}
