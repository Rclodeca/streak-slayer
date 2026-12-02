import { describe, expect, it } from 'vitest';
import { catalogPrice, ladderPrice, nodeHeight, sellPrice, shopPrice, talentGold } from './prices';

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

  it('sells in the shop at 70% and buys back on a swap at 20%', () => {
    expect(catalogPrice('epic')).toBe(1810);
    expect(shopPrice('epic')).toBe(1265);
    expect(sellPrice('rare')).toBe(115);
  });

  it('repeats the last ladder step', () => {
    expect(ladderPrice([400, 800], 0)).toBe(400);
    expect(ladderPrice([400, 800], 5)).toBe(800);
  });
});
