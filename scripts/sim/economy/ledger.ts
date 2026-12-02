// The sim's gold and gem ledger: every amount earned, spent or lost, by day,
// climb and key, summed into one row per (day, climb, currency, flow, key) so
// a 300-day run stays small and goes through the worker's JSON.

export type Currency = 'gold' | 'gems';
/** `lose` is gold taken rather than spent: a death's share, or what a prestige wipes. */
export type Flow = 'earn' | 'spend' | 'lose';

export type GoldEarnKey = 'kills' | 'purse' | 'trials' | 'start' | 'sell' | 'pouch';
export type GoldSpendKey = 'shop' | 'catalog' | 'slots' | 'talents' | 'upgrades' | 'supplies';
export type GoldLoseKey = 'death' | 'prestige';
export type GemEarnKey = 'start' | 'levels' | 'trials' | 'prestige' | 'perfect-week' | 'bought';
export type GemSpendKey = 'revive' | 'freeze' | 'skin' | 'dungeon' | 'pouch' | 'double-exp' | 'restock';
export type LedgerKey = GoldEarnKey | GoldSpendKey | GoldLoseKey | GemEarnKey | GemSpendKey;

export interface Ledger {
  rows: Map<string, number>;
}

export interface LedgerFilter {
  currency: Currency;
  flow?: Flow;
  key?: string;
  climb?: number;
  /** Up to and including this day. */
  toDay?: number;
  notKeys?: string[];
}

export function createLedger(): Ledger {
  return { rows: new Map() };
}

/** Adds `amount` to its row; nothing for 0 or less. */
export function log(ledger: Ledger, day: number, climb: number, currency: Currency, flow: Flow, key: LedgerKey, amount: number): void {
  if (!(amount > 0)) return;
  const row = `${day}|${climb}|${currency}|${flow}|${key}`;
  ledger.rows.set(row, (ledger.rows.get(row) ?? 0) + amount);
}

/** The total of every row matching `f`. */
export function sum(ledger: Ledger, f: LedgerFilter): number {
  let total = 0;
  for (const [row, amount] of ledger.rows) {
    const [day, climb, currency, flow, key] = row.split('|');
    if (currency !== f.currency) continue;
    if (f.flow !== undefined && flow !== f.flow) continue;
    if (f.key !== undefined && key !== f.key) continue;
    if (f.climb !== undefined && Number(climb) !== f.climb) continue;
    if (f.toDay !== undefined && Number(day) > f.toDay) continue;
    if (f.notKeys?.includes(key)) continue;
    total += amount;
  }
  return total;
}

export function toJSON(ledger: Ledger): [string, number][] {
  return [...ledger.rows];
}

export function fromJSON(rows: [string, number][]): Ledger {
  return { rows: new Map(rows) };
}
