import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { Ref } from 'vue';
import { GAIN_DELAY_MS, useCountUp } from './useCountUp';

const make = (source: Ref<number>) => effectScope().run(() => useCountUp(source))!;

describe('useCountUp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(performance.now()), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts on the current value', () => {
    expect(make(ref(40)).shown.value).toBe(40);
  });

  it('a gain waits for the gain popup, then counts up', async () => {
    const source = ref(100);
    const { shown, dir } = make(source);
    source.value = 160;
    await nextTick();
    vi.advanceTimersByTime(GAIN_DELAY_MS - 50);
    expect(shown.value).toBe(100);
    vi.advanceTimersByTime(250);
    expect(shown.value).toBeGreaterThan(100);
    expect(shown.value).toBeLessThan(160);
    expect(dir.value).toBe('up');
    vi.advanceTimersByTime(1000);
    expect(shown.value).toBe(160);
  });

  it('a spend counts down at once', async () => {
    const source = ref(100);
    const { shown, dir } = make(source);
    source.value = 40;
    await nextTick();
    vi.advanceTimersByTime(200);
    expect(shown.value).toBeLessThan(100);
    expect(dir.value).toBe('down');
    vi.advanceTimersByTime(1000);
    expect(shown.value).toBe(40);
  });

  it('a change mid-count restarts from what is on screen and lands on the newest value', async () => {
    const source = ref(100);
    const { shown } = make(source);
    source.value = 40;
    await nextTick();
    vi.advanceTimersByTime(200);
    const mid = shown.value;
    source.value = 300;
    await nextTick();
    vi.advanceTimersByTime(GAIN_DELAY_MS - 50);
    expect(shown.value).toBe(mid);
    vi.advanceTimersByTime(2000);
    expect(shown.value).toBe(300);
  });

  it('jumps straight there under reduced motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const source = ref(100);
    const { shown } = make(source);
    source.value = 500;
    await nextTick();
    expect(shown.value).toBe(500);
  });
});
