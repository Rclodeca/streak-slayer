import { describe, expect, it } from 'vitest';
import { LABELS, TARGETS, checkBetween, checkTarget } from './milestones';

const at = (day: number, climb = 1, climbDay = day) => ({ day, climb, climbDay });

describe('checkTarget', () => {
  it('reads a day window', () => {
    const t = { days: [8, 12] as [number, number] };
    expect(checkTarget(t, at(10), 30)).toBe('hit');
    expect(checkTarget(t, at(5), 30)).toBe('early');
    expect(checkTarget(t, at(13), 30)).toBe('late');
  });

  it('reads a climb, and late in it', () => {
    expect(checkTarget({ climb: 2 }, at(20, 1), 30)).toBe('early');
    expect(checkTarget({ climb: 2 }, at(45, 2, 15), 40)).toBe('hit');
    expect(checkTarget({ climb: 2 }, at(90, 3, 5), 50)).toBe('late');
    expect(checkTarget({ climb: 1, late: true }, at(10, 1, 10), 30)).toBe('early');
    expect(checkTarget({ climb: 1, late: true }, at(25, 1, 25), 30)).toBe('hit');
  });

  it('reads a share of the free player\'s day, within 20%', () => {
    expect(checkTarget({ ofFree: 0.5 }, at(5), 30, 10)).toBe('hit');
    expect(checkTarget({ ofFree: 0.5 }, at(6), 30, 10)).toBe('hit');
    expect(checkTarget({ ofFree: 0.5 }, at(7), 30, 10)).toBe('late');
    expect(checkTarget({ ofFree: 0.5 }, at(3), 30, 10)).toBe('early');
    expect(checkTarget({ ofFree: 0.5 }, at(5), 30)).toBe('missed');
  });

  it('reads no hit as missed', () => {
    expect(checkTarget({ days: [1, 1] }, undefined, 30)).toBe('missed');
  });

  it('labels every milestone, and holds targets for the ones off the shopping list', () => {
    expect(Object.keys(LABELS)).toHaveLength(18);
    expect(Object.keys(TARGETS)).toEqual(['first-top-node', 'tree-full', 'first-relic', 'first-skin', 'first-dungeon', 'second-dungeon']);
  });

  it('holds stage 3\'s gem targets', () => {
    expect(TARGETS['first-dungeon']).toEqual({ free: { days: [35, 50] }, payer: { days: [1, 1] }, text: ['~day 35–50', 'day 1'] });
    expect(TARGETS['first-skin']).toEqual({ free: { days: [112, 168] }, payer: { days: [1, 1] }, text: ['~climb IV (~day 140)', 'day 1'] });
    expect(TARGETS['second-dungeon']).toEqual({ free: { climb: 5, late: true }, payer: { days: [24, 36] }, text: ['late climb V', '~day 30'] });
  });
});

describe('checkBetween', () => {
  it('wants the light payer between the free player and the heavy payer', () => {
    expect(checkBetween(6, 8, 4)).toBe('between');
    expect(checkBetween(9, 8, 4)).toBe('outside');
    expect(checkBetween(undefined, 8, 4)).toBe('missed');
  });
});
