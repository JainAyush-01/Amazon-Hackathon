export interface ItemKey {
  PK: string;
  SK: string;
}

export interface Item extends ItemKey {
  [attribute: string]: unknown;
}

/** At most one sort-key condition, mirroring what a DynamoDB Query allows. */
export interface QueryOptions {
  beginsWith?: string;
  /** Inclusive range. */
  between?: [string, string];
  /** Keys strictly after this one. */
  after?: string;
  descending?: boolean;
  limit?: number;
}

export interface TableDriver {
  get(pk: string, sk: string): Promise<Item | null>;
  put(item: Item): Promise<void>;
  query(pk: string, options?: QueryOptions): Promise<Item[]>;
  deleteMany(keys: ItemKey[]): Promise<void>;
  /** Adds `by` to a counter unless that would take it past `cap`; returns the new value, or null when capped. */
  increment(pk: string, sk: string, by: number, cap: number, expiresAt?: number): Promise<number | null>;
}
