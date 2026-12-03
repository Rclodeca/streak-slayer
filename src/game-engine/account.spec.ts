import { describe, expect, it } from 'vitest';
import { applyExpCurveToAccount, claimPurse, createAccount, foundOf, loginBonusDue, payStartingGems, purseDue, recordFound, recordLevel, spendGems } from './account';
import type { Account } from './account';
import { purseGold, STARTING_GEMS } from './constants/economy';

describe('starting gems', () => {
  it('a new account starts with them', () => {
    expect(createAccount().gems).toBe(STARTING_GEMS);
    expect(STARTING_GEMS).toBe(30);
  });

  it('an account from before them is paid them once', () => {
    const paid = payStartingGems({ gems: 7, highestLevel: 12 });
    expect(paid).toEqual({ gems: 7 + STARTING_GEMS, highestLevel: 12, startingGemsPaid: true });
    expect(payStartingGems(paid)).toBe(paid);
    const fresh = createAccount();
    expect(payStartingGems(fresh)).toBe(fresh);
  });
});

describe('recordLevel', () => {
  it('pays the milestones up to the level reached', () => {
    const { account, gemsPaid } = recordLevel(createAccount(), 10);
    expect(gemsPaid).toBe(4 + 4);
    expect(account.highestLevel).toBe(10);
    expect(account.gems).toBe(STARTING_GEMS + 4 + 4);
  });

  it('a milestone pays once', () => {
    const first = recordLevel(createAccount(), 10).account;
    const afterDeath = recordLevel(first, 4);
    expect(afterDeath.gemsPaid).toBe(0);
    expect(afterDeath.account.highestLevel).toBe(10);
    expect(recordLevel(afterDeath.account, 10).gemsPaid).toBe(0);
  });

  it('jumping several milestones pays all of them', () => {
    expect(recordLevel(createAccount(), 16).gemsPaid).toBe(4 + 4 + 4);
  });
});

describe('spendGems', () => {
  it('spends nothing when short', () => {
    expect(spendGems({ gems: 2, highestLevel: 5 }, 3)).toBeNull();
  });

  it('can spend down to exactly 0', () => {
    expect(spendGems({ gems: 3, highestLevel: 5 }, 3)).toEqual({ gems: 0, highestLevel: 5 });
  });
});

describe('the login bonus', () => {
  it("pays 2 gems on every 7th purse claimed, the days needn't be in a row", () => {
    let account = { ...createAccount(), gems: 0 };
    for (const day of ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-09', '2026-12-10']) account = claimPurse(account, day)!;
    expect(account).toMatchObject({ loginDays: 6, gems: 0 });
    expect(loginBonusDue(account)).toBe(true);
    account = claimPurse(account, '2026-12-20')!;
    expect(account).toMatchObject({ loginDays: 7, gems: 2 });
    expect(loginBonusDue(account)).toBe(false);
  });

  it('counts a day once', () => {
    const once = claimPurse(createAccount(), '2026-12-01')!;
    expect(claimPurse(once, '2026-12-01')).toBeNull();
    expect(once.loginDays).toBe(1);
  });

  it('an old save starts the count at 0 and ignores its perfect week', () => {
    const old = { ...createAccount(), gems: 0, perfectWeek: { weekKey: '2026-W49', spoiled: false } } as Account;
    expect(claimPurse(old, '2026-12-03')).toMatchObject({ loginDays: 1, gems: 0 });
  });
});

describe('the daily purse', () => {
  it('is claimed once a day', () => {
    const claimed = claimPurse(createAccount(), '2026-11-17')!;
    expect(claimed.purseDayKey).toBe('2026-11-17');
    expect(purseDue(claimed, '2026-11-17')).toBe(false);
    expect(claimPurse(claimed, '2026-11-17')).toBeNull();
    expect(purseDue(claimed, '2026-11-18')).toBe(true);
  });

  it('pays a fifth of a boss kill of gold, rounded to 5', () => {
    expect(purseGold(1)).toBe(10);
    expect(purseGold(6)).toBe(20);
    expect(purseGold(10)).toBe(30);
  });
});

describe('applyExpCurveToAccount', () => {
  it("moves the best level to the new EXP curve once, as a run's level moves", () => {
    const old = { ...createAccount(), highestLevel: 27, expCurveApplied: undefined };
    const moved = applyExpCurveToAccount(old);
    expect(moved.highestLevel).toBe(43);
    expect(applyExpCurveToAccount(moved)).toBe(moved);
  });

  it('leaves a new account alone', () => {
    const account = createAccount();
    expect(applyExpCurveToAccount(account)).toBe(account);
  });
});

describe('the items found', () => {
  it('reads none on an account from before the list', () => {
    expect(foundOf(createAccount())).toEqual([]);
  });

  it('adds only the new ids, in order, and hands the same account back when none are new', () => {
    const once = recordFound(createAccount(), ['a', 'b']);
    expect(foundOf(once)).toEqual(['a', 'b']);
    const twice = recordFound(once, ['b', 'c', 'a']);
    expect(foundOf(twice)).toEqual(['a', 'b', 'c']);
    expect(recordFound(twice, ['c', 'a'])).toBe(twice);
  });
});
