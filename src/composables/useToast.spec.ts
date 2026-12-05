import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_MS, useToast } from './useToast';

const note = { art: 'potions/health', title: 'Health Potion', text: '+600 HP', tone: 'green' };

describe('useToast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    useToast().dismiss();
    vi.useRealTimers();
  });

  it('shows a note and takes it down on its own', () => {
    const { current, show } = useToast();
    show(note);
    expect(current.value).toMatchObject(note);
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(current.value).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(current.value).toBeNull();
  });

  it('a second note waits for the first', () => {
    const { current, show } = useToast();
    show(note);
    show({ ...note, title: 'Crit Potion' });
    expect(current.value).toMatchObject({ title: 'Health Potion' });
    vi.advanceTimersByTime(TOAST_MS);
    expect(current.value).toMatchObject({ title: 'Crit Potion' });
    vi.advanceTimersByTime(TOAST_MS);
    expect(current.value).toBeNull();
  });

  it('stays up 4.5s', () => {
    expect(TOAST_MS).toBe(4500);
  });

  it('dismiss clears the queue', () => {
    const { current, show, dismiss } = useToast();
    show(note);
    show({ ...note, title: 'Crit Potion' });
    dismiss();
    expect(current.value).toBeNull();
    vi.advanceTimersByTime(TOAST_MS * 2);
    expect(current.value).toBeNull();
  });
});
