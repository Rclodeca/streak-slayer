import type { Period } from './types';

const PACIFIC_TIME_ZONE = 'America/Los_Angeles';
const ROLLOVER_HOUR = 3;

/**
 * Returns the UTC-midnight `Date` for the "business day" `date` belongs to,
 * where a day runs from 3am Pacific to 3am Pacific the next day rather than
 * midnight-to-midnight — so staying up past midnight doesn't roll the day
 * over early. Uses `Intl` (not a fixed UTC offset) so PST/PDT transitions
 * are handled automatically. Shared by `dailyPeriodKey` and
 * `weeklyPeriodKey` so both period types roll over at the same instant.
 */
function pacificBusinessDay(date: Date): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PACIFIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const businessDay = new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
  if (get('hour') < ROLLOVER_HOUR) {
    businessDay.setUTCDate(businessDay.getUTCDate() - 1);
  }
  return businessDay;
}

/**
 * Returns a `YYYY-MM-DD` key for the given date's Pacific business day (see
 * `pacificBusinessDay` — days run 3am-to-3am Pacific, not midnight-to-midnight).
 */
export function dailyPeriodKey(date: Date): string {
  const d = pacificBusinessDay(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns an ISO 8601 week key like `YYYY-Www` for the given date's Pacific
 * business day (Monday-start weeks, week 1 is the week containing the
 * year's first Thursday).
 *
 * Implementation uses the standard "nearest Thursday" ISO week algorithm:
 * shift the date to the Thursday of its own week, then compare against the
 * first Thursday of that Thursday's year.
 */
export function weeklyPeriodKey(date: Date): string {
  const d = pacificBusinessDay(date);

  // ISO day number: Monday = 0 ... Sunday = 6.
  const isoDayNum = (d.getUTCDay() + 6) % 7;
  // Move to the Thursday of the same ISO week.
  d.setUTCDate(d.getUTCDate() - isoDayNum + 3);

  // The ISO year is the year of that Thursday.
  const isoYear = d.getUTCFullYear();

  // Find the first Thursday of the ISO year (i.e. the Thursday of week 1).
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstIsoDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstIsoDayNum + 3);

  const weekNumber =
    1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));

  const week = String(weekNumber).padStart(2, '0');
  return `${isoYear}-W${week}`;
}

/**
 * The weekday of the date's Pacific business day, Monday = 0 ... Sunday = 6
 * (ISO order, same as `weeklyPeriodKey`), so it always agrees with
 * `dailyPeriodKey` across the 3am rollover.
 */
export function dayOfWeekIndex(date: Date): number {
  return (pacificBusinessDay(date).getUTCDay() + 6) % 7;
}

/**
 * Dispatches to the correct period-key function based on `period`.
 */
export function periodKeyFor(period: Period, date: Date): string {
  return period === 'daily' ? dailyPeriodKey(date) : weeklyPeriodKey(date);
}

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/**
 * Milliseconds from `date` until its period rolls over (3am Pacific for a
 * daily, Monday 3am Pacific for a weekly). Rollovers land on whole hours in
 * every zone Pacific can be in, so this steps hour by hour to the first one
 * whose key differs, which keeps DST handled by the key functions.
 */
export function msUntilRollover(period: Period, date: Date): number {
  const key = periodKeyFor(period, date);
  const hourStart = Math.floor(date.getTime() / MS_PER_HOUR) * MS_PER_HOUR;
  let next = hourStart + MS_PER_HOUR;
  // A week is 168 hours; the bound only guards against a bad key function.
  for (let i = 0; i < 24 * 8 && periodKeyFor(period, new Date(next)) === key; i++) next += MS_PER_HOUR;
  return next - date.getTime();
}

/**
 * Whole calendar days from day-key `a` to day-key `b` (both `YYYY-MM-DD`, as
 * produced by `dailyPeriodKey`) — positive if `b` is after `a`. Parses via
 * `Date.UTC` and divides by a fixed day-in-ms rather than diffing two raw
 * wall-clock `Date`s, which is exact here since the keys are already
 * calendar-normalized (no DST ambiguity).
 */
export function daysBetweenDayKeys(a: string, b: string): number {
  const toUtcMs = (key: string) => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toUtcMs(b) - toUtcMs(a)) / MS_PER_DAY);
}

/** The day key `days` calendar days after `dayKey` (both `YYYY-MM-DD`), parsed the same UTC way as `daysBetweenDayKeys`. */
export function addDaysToDayKey(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Windows are counted from this day, so every player's windows line up. */
const WINDOW_EPOCH = '2026-01-01';

/** The first day of `dayKey`'s `days`-day window (the Vault's stock, the shop's potions). */
export function windowStartKey(dayKey: string, days: number): string {
  const since = daysBetweenDayKeys(WINDOW_EPOCH, dayKey);
  return addDaysToDayKey(WINDOW_EPOCH, Math.floor(since / days) * days);
}

/** The `YYYY-Www` week key (as `weeklyPeriodKey` gives) of day key `dayKey`'s business day. */
export function weekKeyOfDayKey(dayKey: string): string {
  return weeklyPeriodKey(dateOfDayKey(dayKey));
}

/** A moment inside `dayKey`'s business day (midday Pacific), for the code that wants a Date for a day it only has the key of. */
export function dateOfDayKey(dayKey: string): Date {
  const [year, month, day] = dayKey.split('-').map(Number);
  // 20:00 UTC is midday Pacific, well inside that business day.
  return new Date(Date.UTC(year, month - 1, day, 20));
}

/** The Monday that starts `dayKey`'s week (`YYYY-MM-DD`), read off the key itself. */
export function weekStartOf(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const isoDay = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return addDaysToDayKey(dayKey, -isoDay);
}

/** The seven day keys (Monday first) of the week `date`'s business day falls in, matching `weeklyPeriodKey`. */
export function weekDayKeys(date: Date): string[] {
  const monday = addDaysToDayKey(dailyPeriodKey(date), -dayOfWeekIndex(date));
  return Array.from({ length: 7 }, (_, i) => addDaysToDayKey(monday, i));
}
