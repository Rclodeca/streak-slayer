// The sim's gold and gem ledger: every amount earned, spent or lost, by day,
// climb and key, summed into one row per (day, climb, currency, flow, key) so
// a 300-day run stays small and goes through the worker's JSON. Count rows
// hold how many: kills and drops earned (drops by rarity, and how many were
// worn), buys spent by their gold key and by upgrade, and potions drunk or
// missed for want of gold, deaths and revives (and the gold a revive kept).

export type Currency = 'gold' | 'gems' | 'count';
/** `lose` is gold taken rather than spent: a death's share, or what a prestige wipes (its price is a spend). */
export type Flow = 'earn' | 'spend' | 'lose';

export type GoldEarnKey = 'kills' | 'purse' | 'trials' | 'start' | 'sell' | 'pouch';
export type GoldSpendKey = 'shop' | 'deal' | 'catalog' | 'slots' | 'talents' | 'upgrades' | 'supplies' | 'prestige';
export type GoldLoseKey = 'death' | 'prestige';
export type GemEarnKey = 'start' | 'levels' | 'trials' | 'prestige' | 'login' | 'bought';
export type GemSpendKey = 'revive' | 'freeze' | 'skin' | 'dungeon' | 'pouch' | 'exp' | 'double-exp' | 'restock';
export type CountKey = 'drops-common' | 'drops-uncommon' | 'drops-rare' | 'drops-epic' | 'drops-worn' | 'enchant' | 'overdrive' | 'reroll' | 'potions' | 'potions-missed' | 'deaths' | 'revives' | 'revive-gold';
export type LedgerKey = GoldEarnKey | GoldSpendKey | GoldLoseKey | GemEarnKey | GemSpendKey | CountKey;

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

/** Whether a row (its `day|climb|currency|flow|key`) matches `f`. */
function matches(row: string, f: LedgerFilter): boolean {
  const [day, climb, currency, flow, key] = row.split('|');
  if (currency !== f.currency) return false;
  if (f.flow !== undefined && flow !== f.flow) return false;
  if (f.key !== undefined && key !== f.key) return false;
  if (f.climb !== undefined && Number(climb) !== f.climb) return false;
  if (f.toDay !== undefined && Number(day) > f.toDay) return false;
  return !f.notKeys?.includes(key);
}

/** The total of every row matching `f`. */
export function sum(ledger: Ledger, f: LedgerFilter): number {
  let total = 0;
  for (const [row, amount] of ledger.rows) if (matches(row, f)) total += amount;
  return total;
}

/** The earliest day with a row matching `f`, or undefined when none does. */
export function firstDay(ledger: Ledger, f: LedgerFilter): number | undefined {
  let first: number | undefined;
  for (const row of ledger.rows.keys()) {
    const day = Number(row.split('|')[0]);
    if ((first === undefined || day < first) && matches(row, f)) first = day;
  }
  return first;
}

export function toJSON(ledger: Ledger): [string, number][] {
  return [...ledger.rows];
}

export function fromJSON(rows: [string, number][]): Ledger {
  return { rows: new Map(rows) };
}
