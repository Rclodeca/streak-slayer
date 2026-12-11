// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { characterGold } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';
import { gain, moneyMoving, pay, purseFlying, registerPurse, useMoneyShown, willFly } from './useMoneyFlight';

function setGold(gold: number) {
  const characterStore = useCharacterStore();
  characterStore.setCharacter({ ...characterStore.character, gold });
}
const gold = () => characterGold(useCharacterStore().character);

describe('useMoneyFlight', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    setGold(1000);
  });

  describe('with nothing to fly (no animations, as in jsdom)', () => {
    it('pays at once and settles with what the pay returned', async () => {
      const apply = vi.fn(() => 'paid');
      const result = pay('gold', 100, apply);
      expect(apply).toHaveBeenCalledOnce();
      expect(moneyMoving.value).toBe(false);
      await expect(result).resolves.toBe('paid');
    });

    it('lets a gain show at once', async () => {
      setGold(1200);
      await gain('gold', 200, { from: document.body });
      expect(useMoneyShown().gold.value).toBe(1200);
      expect(moneyMoving.value).toBe(false);
    });
  });

  describe('with a purse in view and animations', () => {
    let unregister: () => void;
    let purseIcon: HTMLElement;
    let button: HTMLButtonElement;
    const box = { left: 10, top: 10, width: 20, height: 20, right: 30, bottom: 30, x: 10, y: 10, toJSON: () => ({}) } as DOMRect;

    beforeEach(() => {
      vi.useFakeTimers();
      Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve() }) as unknown as Animation);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(box);
      purseIcon = document.createElement('span');
      button = document.createElement('button');
      document.body.append(purseIcon, button);
      unregister = registerPurse({ icon: () => purseIcon });
      button.click();
    });

    afterEach(async () => {
      await vi.runAllTimersAsync();
      unregister();
      purseIcon.remove();
      button.remove();
      delete (Element.prototype as Partial<Element>).animate;
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    it('takes the price off the purse at once and pays only once the coins land in the button tapped', async () => {
      expect(willFly('gold')).toBe(true);
      const shown = useMoneyShown();
      const apply = vi.fn(() => {
        setGold(gold() - 100);
        return true;
      });
      const result = pay('gold', 100, apply);
      expect(apply).not.toHaveBeenCalled();
      expect(shown.gold.value).toBe(900);
      expect(moneyMoving.value).toBe(true);
      expect(purseFlying.value).toBe(true);
      await vi.runAllTimersAsync();
      expect(apply).toHaveBeenCalledOnce();
      await expect(result).resolves.toBe(true);
      expect(shown.gold.value).toBe(900);
      expect(gold()).toBe(900);
      expect(moneyMoving.value).toBe(false);
    });

    it('ignores a second pay while one is in the air', async () => {
      const first = vi.fn(() => true);
      const second = vi.fn(() => true);
      void pay('gold', 100, first);
      await expect(pay('gold', 100, second)).resolves.toBeUndefined();
      await vi.runAllTimersAsync();
      expect(first).toHaveBeenCalledOnce();
      expect(second).not.toHaveBeenCalled();
    });

    it('flies a key from where it is held without touching the purse', async () => {
      const held = document.createElement('span');
      document.body.append(held);
      const apply = vi.fn();
      void pay('key', 1, apply, { from: held });
      expect(purseFlying.value).toBe(false);
      expect(useMoneyShown().gold.value).toBe(1000);
      await vi.runAllTimersAsync();
      expect(apply).toHaveBeenCalledOnce();
      held.remove();
    });

    it('holds a gain off the purse until its coins land', async () => {
      const shown = useMoneyShown();
      setGold(1250);
      const done = gain('gold', 250, { from: button, delayMs: 500 });
      expect(shown.gold.value).toBe(1000);
      expect(moneyMoving.value).toBe(true);
      await vi.runAllTimersAsync();
      await done;
      expect(shown.gold.value).toBe(1250);
      expect(moneyMoving.value).toBe(false);
    });

    it('lets the gain show at once when its source is gone', async () => {
      setGold(1250);
      vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue({ ...box, width: 0, height: 0 });
      await gain('gold', 250, { from: () => null });
      expect(useMoneyShown().gold.value).toBe(1250);
    });
  });
});
