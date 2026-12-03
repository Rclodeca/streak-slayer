import { describe, expect, it } from 'vitest';
import { PRICES, catalogPrice, dealPrice, ladderPrice, nodeHeight, prestigePrice, sellPrice, shopPrice, talentGold, treeGold } from './prices';

describe('prices', () => {
  it('counts main nodes from the foot, offshoots at their parent, the top above', () => {
    expect(nodeHeight('might')).toBe(1);
    expect(nodeHeight('precision-2')).toBe(6);
    expect(nodeHeight('armor-break-2')).toBe(6);
    expect(nodeHeight('executioner')).toBe(7);
    expect(nodeHeight('unbroken')).toBe(6); // tank has 5 main nodes
  });

  it('prices talents by height, the top at its own price', () => {
    expect(talentGold('might')).toBe(25);
    expect(talentGold('precision-2')).toBe(400);
    expect(talentGold('executioner')).toBe(1500);
  });

  it('sells in the shop at the price, the catalog at 60%, a deal at 30% and buys back on a swap at 30%', () => {
    expect(shopPrice('epic')).toBe(1235);
    expect(catalogPrice('epic')).toBe(740);
    expect(dealPrice('epic')).toBe(370);
    expect(sellPrice('rare')).toBe(115);
  });

  it('prices the catalog at its share of the price', () => {
    expect(catalogPrice('epic', { ...PRICES, catalogShare: 0.4 })).toBe(495);
    expect(catalogPrice('relic', { ...PRICES, catalogShare: 0.6 })).toBe(1265);
  });

  it('prices each prestige by rank taken, the last repeating', () => {
    expect([0, 1, 4, 7].map((rank) => prestigePrice(rank))).toEqual([1000, 1325, 3060, 3060]);
  });

  it('totals the whole tree\'s gold, both Deeper roots in', () => {
    expect(treeGold()).toBeGreaterThan(25_000);
    expect(treeGold()).toBeLessThan(40_000);
  });

  it('repeats the last ladder step', () => {
    expect(ladderPrice([400, 800], 0)).toBe(400);
    expect(ladderPrice([400, 800], 5)).toBe(800);
  });
});
