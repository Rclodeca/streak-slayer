// Gold, gems and keys that fly (docs/mockups/money-feel.html, A; spec
// docs/superpowers/specs/2026-12-10-money-flight-design.md). A spend lifts its
// coins out of the purse and lands them in the button just tapped, and only
// then pays (`pay`); a gain bursts out of where it came from (the falling boss,
// a Claim key) and streams into the purse, which holds the old number until the
// first coin lands (`gain`). One layer on the body, above every popup and full
// screen, below the toasts. While anything flies, `moneyMoving` holds the queued
// popups back, as the kill animation does. With no purse in view, nothing to fly
// from or to, or reduced motion, a pay pays at once and nothing flies.

import { computed, h, reactive, ref, render } from 'vue';
import type { Component } from 'vue';
import { Coins, Gem, KeyRound } from 'lucide-vue-next';
import { characterGold } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useCharacterStore } from '../store/characterStore';

export type MoneyKind = 'gold' | 'gems';
export type FlightKind = MoneyKind | 'key';

const LOOK: Record<FlightKind, { icon: Component; color: string; glow: string }> = {
  gold: { icon: Coins, color: '#f0c64e', glow: 'rgba(240, 198, 78, 0.7)' },
  gems: { icon: Gem, color: '#6fd6ea', glow: 'rgba(111, 214, 234, 0.7)' },
  key: { icon: KeyRound, color: '#e9c46a', glow: 'rgba(233, 196, 106, 0.8)' },
};
const ICON_PX = 16;
const FLY_MS = 600;
const BURST_MS = 260;
const LAND_BEAT_MS = 220;
const TAP_FRESH_MS = 1500;

/** Taken by a pay still in the air, or paid by a gain whose coins haven't landed: the purse shows the store less this. */
const pending = reactive<Record<MoneyKind, number>>({ gold: 0, gems: 0 });
const flights = ref(0);
let paying = false;
let landedAt = -Infinity;

/** Something is flying: the queued popups (useModalPriority, ItemDropPopup) wait for it. */
export const moneyMoving = computed(() => flights.value > 0);
const purseFlights = ref(0);
/** Something is flying to or from the purse: it sits over everything meanwhile (StagePurse). */
export const purseFlying = computed(() => purseFlights.value > 0);

/** A gain's first coin just landed: the purse counts up at once instead of waiting for the gain strip (useCountUp). */
export function justLanded(): boolean {
  return performance.now() - landedAt < 100;
}

// The button just tapped is where a pay lands and a tapped gain comes from.
let lastTap: Element | null = null;
let lastTapAt = -Infinity;
let listening = false;
function listen() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener(
    'click',
    (event) => {
      const el = (event.target as Element | null)?.closest?.('button, [role="button"]');
      if (!el) return;
      lastTap = el;
      lastTapAt = performance.now();
    },
    true,
  );
}
function tapped(): Element | null {
  return lastTap?.isConnected && performance.now() - lastTapAt < TAP_FRESH_MS ? lastTap : null;
}

// The purse the coins fly to and from: the newest one shown (the death screen's copy
// goes over the stage's).
interface PurseTarget {
  icon: (kind: MoneyKind) => Element | null;
}
const purses: PurseTarget[] = [];
export function registerPurse(target: PurseTarget): () => void {
  listen();
  purses.push(target);
  return () => {
    const at = purses.indexOf(target);
    if (at >= 0) purses.splice(at, 1);
  };
}
function purseIcon(kind: MoneyKind): Element | null {
  return purses[purses.length - 1]?.icon(kind) ?? null;
}

/** The purse's numbers: the store's, less what is still in the air. */
export function useMoneyShown() {
  const characterStore = useCharacterStore();
  const accountStore = useAccountStore();
  return {
    gold: computed(() => characterGold(characterStore.character) - pending.gold),
    gems: computed(() => accountStore.account.gems - pending.gems),
  };
}

function still(): boolean {
  return typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function centreOf(el: Element | null): [number, number] | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (!rect.width && !rect.height) return null;
  return [rect.left + rect.width / 2, rect.top + rect.height / 2];
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let layer: HTMLElement | null = null;
function flightLayer(): HTMLElement {
  if (layer?.isConnected) return layer;
  layer = document.createElement('div');
  layer.className = 'money-flight';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'fixed', inset: '0', zIndex: '1250', pointerEvents: 'none', overflow: 'hidden' });
  document.body.append(layer);
  return layer;
}

function iconAt(kind: FlightKind, [x, y]: [number, number]): HTMLElement {
  const el = document.createElement('span');
  Object.assign(el.style, {
    position: 'absolute',
    left: `${x - ICON_PX / 2}px`,
    top: `${y - ICON_PX / 2}px`,
    width: `${ICON_PX}px`,
    height: `${ICON_PX}px`,
    color: LOOK[kind].color,
    filter: `drop-shadow(0 1px 0 #000) drop-shadow(0 0 4px ${LOOK[kind].glow})`,
  });
  render(h(LOOK[kind].icon, { size: ICON_PX, strokeWidth: 2.4 }), el);
  flightLayer().append(el);
  return el;
}

/** One icon on an arc from `a` to `b`, lifting `lift` px at its height. */
async function arc(kind: FlightKind, a: [number, number], b: [number, number], delay: number, lift: number) {
  if (delay) await wait(delay);
  const el = iconAt(kind, a);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  await el.animate(
    [
      { transform: 'translate(0, 0) scale(1)' },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.4 + lift}px) scale(1.5)`, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.9)` },
    ],
    { duration: FLY_MS, easing: 'cubic-bezier(.45,0,.35,1)', fill: 'forwards' },
  ).finished;
  el.remove();
}

function sparks([x, y]: [number, number], count = 8, reach = 24) {
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    Object.assign(el.style, { position: 'absolute', left: `${x - 2}px`, top: `${y - 2}px`, width: '4px', height: '4px', background: '#f6e3a0' });
    flightLayer().append(el);
    const angle = (i / count) * Math.PI * 2;
    el.animate(
      [
        { transform: 'translate(0, 0)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach * 0.8}px)`, opacity: 0 },
      ],
      { duration: 380, easing: 'steps(5)', fill: 'forwards' },
    ).finished.then(() => el.remove());
  }
}

function flash(el: Element) {
  el.animate?.([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 360 });
}

function hop(el: Element | null) {
  el?.animate?.([{ transform: 'none' }, { transform: 'translateY(-3px) scale(1.25)' }, { transform: 'none' }], { duration: 320, easing: 'steps(4)' });
}

/** Whether a pay of `kind` now would fly (a purse in view, motion allowed, a button just tapped or `to`). */
export function willFly(kind: MoneyKind, to?: Element | null): boolean {
  return !paying && !still() && !!centreOf(purseIcon(kind)) && !!centreOf(to ?? tapped());
}

const countFor = (kind: FlightKind, gain: boolean) => (kind === 'gold' ? (gain ? 6 : 5) : 3);

/**
 * Spends `amount`: the icons leave the purse (or `from`) at once, the purse
 * showing the price taken, and land in the button just tapped (or `to`); then
 * `apply` (the store write) runs, the button flashes, and after a short beat the
 * promise settles with what `apply` returned, for the caller to close its popup.
 * A pay while another is in the air is ignored (resolves undefined). With nothing
 * to fly, `apply` runs at once.
 */
export function pay<T>(kind: FlightKind, amount: number, apply: () => T, opts: { to?: Element | null; from?: Element | null } = {}): Promise<T | undefined> {
  if (paying) return Promise.resolve(undefined);
  const to = opts.to ?? tapped();
  const fromEl = opts.from ?? (kind === 'key' ? null : purseIcon(kind));
  const a = centreOf(fromEl);
  const b = centreOf(to);
  if (still() || !a || !b || !to) return Promise.resolve(apply());

  paying = true;
  flights.value++;
  const fromPurse = !opts.from;
  if (fromPurse) purseFlights.value++;
  if (kind !== 'key') pending[kind] += amount;
  const stagger = kind === 'gold' ? 60 : 80;
  return Promise.all(Array.from({ length: countFor(kind, false) }, (_, i) => arc(kind, a, b, i * stagger, -60)))
    .then(async () => {
      if (kind !== 'key') pending[kind] -= amount;
      const result = apply();
      flash(to);
      sparks(b);
      await wait(LAND_BEAT_MS);
      return result;
    })
    .finally(() => {
      paying = false;
      flights.value--;
      if (fromPurse) purseFlights.value--;
    });
}

/**
 * Shows a gain already written to the store: the purse holds the old number while
 * the icons burst out of `from` (the button just tapped when left out; an element
 * or a getter, read once `delayMs` is up) and fly in, then counts up as the first
 * one lands. Settles when the last one has.
 */
export function gain(kind: MoneyKind, amount: number, opts: { from?: Element | (() => Element | null) | null; delayMs?: number } = {}): Promise<void> {
  if (amount <= 0 || still() || !purseIcon(kind)) return Promise.resolve();
  const tap = opts.from === undefined ? tapped() : null;
  if (opts.from === undefined && !tap) return Promise.resolve();

  flights.value++;
  purseFlights.value++;
  pending[kind] += amount;
  let held = true;
  const release = () => {
    if (!held) return;
    held = false;
    pending[kind] -= amount;
    landedAt = performance.now();
  };
  const run = async () => {
    if (opts.delayMs) await wait(opts.delayMs);
    const source = typeof opts.from === 'function' ? opts.from() : (opts.from ?? tap);
    const a = centreOf(source);
    const target = purseIcon(kind);
    const b = centreOf(target);
    if (!a || !b) return;
    sparks(a, 10, 30);
    const count = countFor(kind, true);
    await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        // Out of the source in a fan above it, then up to the purse.
        const angle = Math.PI * (1.15 + (count > 1 ? i / (count - 1) : 0.5) * 0.7);
        const out: [number, number] = [a[0] + Math.cos(angle) * 40, a[1] + Math.sin(angle) * 30];
        const el = iconAt(kind, a);
        await el.animate(
          [{ transform: 'translate(0, 0) scale(0.4)' }, { transform: `translate(${out[0] - a[0]}px, ${out[1] - a[1]}px) scale(1.4)` }],
          { duration: BURST_MS, easing: 'ease-out', fill: 'forwards' },
        ).finished;
        el.remove();
        await arc(kind, out, b, i * 70, -10);
        release();
        hop(target);
      }),
    );
  };
  return run().finally(() => {
    release();
    flights.value--;
    purseFlights.value--;
  });
}
