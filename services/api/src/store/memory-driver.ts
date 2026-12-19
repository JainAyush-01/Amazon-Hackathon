import type { Item, ItemKey, QueryOptions, TableDriver } from "./driver";

/** In-memory stand-in for the DynamoDB table, used by tests and the local server. */
export class MemoryDriver implements TableDriver {
  private readonly partitions = new Map<string, Map<string, Item>>();

  async get(pk: string, sk: string): Promise<Item | null> {
    const item = this.partitions.get(pk)?.get(sk);
    return item ? structuredClone(item) : null;
  }

  async put(item: Item): Promise<void> {
    let partition = this.partitions.get(item.PK);
    if (!partition) {
      partition = new Map();
      this.partitions.set(item.PK, partition);
    }
    partition.set(item.SK, structuredClone(item));
  }

  async query(pk: string, options: QueryOptions = {}): Promise<Item[]> {
    let items = [...(this.partitions.get(pk)?.values() ?? [])].sort((a, b) => (a.SK < b.SK ? -1 : a.SK > b.SK ? 1 : 0));
    const { beginsWith, between, after } = options;
    if (beginsWith !== undefined) items = items.filter((item) => item.SK.startsWith(beginsWith));
    if (between) items = items.filter((item) => item.SK >= between[0] && item.SK <= between[1]);
    if (after !== undefined) items = items.filter((item) => item.SK > after);
    if (options.descending) items.reverse();
    if (options.limit !== undefined) items = items.slice(0, options.limit);
    return items.map((item) => structuredClone(item));
  }

  async deleteMany(keys: ItemKey[]): Promise<void> {
    for (const key of keys) this.partitions.get(key.PK)?.delete(key.SK);
  }

  async increment(pk: string, sk: string, by: number, cap: number, expiresAt?: number): Promise<number | null> {
    const current = Number((await this.get(pk, sk))?.count ?? 0);
    if (current + by > cap) return null;
    await this.put({ PK: pk, SK: sk, count: current + by, ...(expiresAt ? { expiresAt } : {}) });
    return current + by;
  }
}
