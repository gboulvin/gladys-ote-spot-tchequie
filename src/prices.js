// -----------------------------------------------------------------------------
// Price store and computations. One shared in-memory cache of the day-ahead
// slots (today + tomorrow) and of the EUR/CZK rate, refreshed lazily by
// `ensureData`; everything else here is a pure function of the slots.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { fetchEurCzkRate, fetchOtePrices } from './ote.js';
import { SLOT_MS, addDays, pragueParts } from './time.js';

const logger = createLogger({ name: 'prices' });

// OTE publishes tomorrow's prices around 13:00 Prague time.
const TOMORROW_FROM_HOUR = 13;
const RETRY_MS = 10 * 60 * 1000;

const cache = {
  days: new Map(), // date -> slots
  attempts: new Map(), // date -> last fetch attempt (ms)
  rate: null, // { date, value }
  rateAttempt: 0,
};

/** Forget everything (tests, and a manual refresh). */
export function resetCache() {
  cache.days.clear();
  cache.attempts.clear();
  cache.rate = null;
  cache.rateAttempt = 0;
}

/**
 * Make sure today's slots (and tomorrow's once published) and the exchange
 * rate are cached. A failing source is retried at most every 10 minutes and
 * never throws: the last known data keeps serving.
 * @param {{ force?: boolean, now?: number, fetchFn?: Function }} options
 */
export async function ensureData({ force = false, now = Date.now(), fetchFn } = {}) {
  const { date: today, hour } = pragueParts(now);
  const tomorrow = addDays(today, 1);
  for (const date of [...cache.days.keys()]) {
    if (date < today) cache.days.delete(date);
  }

  const wanted = hour >= TOMORROW_FROM_HOUR || force ? [today, tomorrow] : [today];
  for (const date of wanted) {
    const last = cache.attempts.get(date) ?? 0;
    if (cache.days.has(date) && !force) continue;
    if (!force && now - last < RETRY_MS) continue;
    cache.attempts.set(date, now);
    try {
      const slots = await fetchOtePrices(date, fetchFn);
      if (slots.length > 0) cache.days.set(date, slots);
    } catch (err) {
      logger.warn(`OTE prices of ${date} unavailable: ${err.message}`);
    }
  }

  if (force || (cache.rate?.date !== today && now - cache.rateAttempt >= RETRY_MS)) {
    cache.rateAttempt = now;
    try {
      const value = await fetchEurCzkRate(today, fetchFn);
      if (value) cache.rate = { date: today, value };
    } catch (err) {
      logger.warn(`CNB exchange rate unavailable: ${err.message}`);
    }
  }
  return getSnapshot(now);
}

/** Cached data: `{ today, tomorrow, rate }` (`rate` null while unknown). */
export function getSnapshot(now = Date.now()) {
  const today = pragueParts(now).date;
  return {
    date: today,
    today: cache.days.get(today) ?? [],
    tomorrow: cache.days.get(addDays(today, 1)) ?? [],
    rate: cache.rate?.value ?? null,
  };
}

/** Load slots by hand (tests). */
export function seedCache({ days = {}, rate = null, rateDate } = {}) {
  resetCache();
  for (const [date, slots] of Object.entries(days)) cache.days.set(date, slots);
  if (rate) cache.rate = { date: rateDate ?? Object.keys(days)[0], value: rate };
}

/** The slot covering `now`, or `undefined`. */
export function currentSlot(slots, now = Date.now()) {
  return slots.find((slot) => slot.start <= now && now < slot.end);
}

/** EUR/MWh -> price per kWh in the chosen currency, 5 decimals. */
export function toPerKwh(eurMwh, currency, rate) {
  const eur = eurMwh / 1000;
  const value = currency === 'CZK' ? eur * rate : eur;
  return Math.round(value * 1e5) / 1e5;
}

/** The effective EUR/CZK rate: the CNB one, else the user's fallback. */
export function effectiveRate(snapshot, config) {
  return snapshot.rate ?? config.fallback_rate;
}

/** `{ min, max, average }` of EUR/MWh over slots, `null` when empty. */
export function dayStats(slots) {
  if (slots.length === 0) return null;
  const prices = slots.map((s) => s.eurMwh);
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
    average: prices.reduce((a, b) => a + b, 0) / prices.length,
  };
}

/** Start times of the `count` cheapest slots of a day (the "cheap" periods). */
export function cheapestStarts(slots, count) {
  if (count <= 0) return new Set();
  return new Set(
    [...slots]
      .sort((a, b) => a.eurMwh - b.eurMwh || a.start - b.start)
      .slice(0, count)
      .map((s) => s.start),
  );
}

/** Number of slots of a "cheap hours" setting (4 slots an hour). */
export function cheapSlotCount(config) {
  return Math.round(config.cheap_hours * 4);
}

/**
 * Cheapest run of consecutive slots lasting `hours`, starting at or after
 * `from`: a slot already under way is not part of it.
 * @returns {{ start: number, end: number, averageEurMwh: number } | null}
 */
export function cheapestWindow(slots, hours, from = Date.now()) {
  const length = Math.max(1, Math.round(hours * 4));
  const usable = slots.filter((s) => s.start >= from).sort((a, b) => a.start - b.start);
  let best = null;
  for (let i = 0; i + length <= usable.length; i += 1) {
    const run = usable.slice(i, i + length);
    if (run[run.length - 1].start - run[0].start !== (length - 1) * SLOT_MS) continue;
    const average = run.reduce((sum, s) => sum + s.eurMwh, 0) / length;
    if (!best || average < best.averageEurMwh) {
      best = { start: run[0].start, end: run[length - 1].end, averageEurMwh: average };
    }
  }
  return best;
}
