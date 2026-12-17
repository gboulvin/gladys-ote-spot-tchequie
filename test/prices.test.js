import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cheapestStarts,
  cheapestWindow,
  currentSlot,
  dayStats,
  effectiveRate,
  ensureData,
  getSnapshot,
  resetCache,
  toPerKwh,
} from '../src/prices.js';
import { CNB_TEXT, dayPrices, daySlots, otePayload } from './helpers/fixtures.js';

const NOON = Date.UTC(2026, 11, 16, 11, 0); // 12:00 in Prague

function fakeFetch({ tomorrow = true, failRate = false } = {}) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    if (url.includes('cnb.cz')) {
      if (failRate) throw new Error('down');
      return { ok: true, text: async () => CNB_TEXT };
    }
    const published = url.endsWith('2026-12-16') || tomorrow;
    return { ok: true, json: async () => otePayload(published ? dayPrices() : []) };
  };
  return Object.assign(fetchFn, { calls });
}

test('prices convert from EUR/MWh to the chosen currency per kWh', () => {
  assert.equal(toPerKwh(100, 'EUR', 24.5), 0.1);
  assert.equal(toPerKwh(100, 'CZK', 24.5), 2.45);
  assert.equal(toPerKwh(-10, 'CZK', 25), -0.25, 'negative prices stay negative');
});

test('day statistics and the cheapest quarter hours', () => {
  const slots = daySlots('2026-12-16');
  assert.deepEqual(dayStats(slots), { min: 20, max: 200, average: dayStats(slots).average });
  assert.equal(dayStats([]), null);
  const cheap = cheapestStarts(slots, 16);
  assert.equal(cheap.size, 16);
  assert.ok(cheap.has(slots[8].start) && !cheap.has(slots[0].start));
  assert.equal(cheapestStarts(slots, 0).size, 0);
});

test('the current slot covers `now` and ends exclusively', () => {
  const slots = daySlots('2026-12-16');
  assert.equal(currentSlot(slots, slots[5].start).start, slots[5].start);
  assert.equal(currentSlot(slots, slots[5].end).start, slots[6].start);
  assert.equal(currentSlot(slots, slots[95].end), undefined);
});

test('the cheapest window is the cheapest consecutive run, never starting in the past', () => {
  const slots = daySlots('2026-12-16');
  const window = cheapestWindow(slots, 2, slots[0].start);
  assert.equal(window.start, slots[8].start);
  assert.equal(window.averageEurMwh, 20);
  const later = cheapestWindow(slots, 2, slots[30].start);
  assert.equal(later.start, slots[30].start, 'the 100 EUR/MWh plateau, after the cheap hours');
  assert.equal(cheapestWindow(slots, 2, slots[95].start), null, 'not enough slots left');
});

test('a window does not bridge a gap between two days', () => {
  const edge = (a, b) => Array.from({ length: 96 }, (_, i) => (i < 2 ? a : i >= 94 ? b : 100));
  const day1 = daySlots('2026-12-16', edge(100, 1));
  const day3 = daySlots('2026-12-18', edge(1, 100));
  // Bridging the gap would average 1 EUR/MWh; the real best run is 50.5.
  const window = cheapestWindow([...day1, ...day3], 1, 0);
  assert.equal(window.averageEurMwh, 50.5);
});

test('ensureData loads today, then tomorrow only from 13:00, and the exchange rate', async () => {
  resetCache();
  const fetchFn = fakeFetch();
  let snapshot = await ensureData({ now: NOON, fetchFn });
  assert.equal(snapshot.today.length, 96);
  assert.equal(snapshot.tomorrow.length, 0, 'tomorrow is not asked before 13:00');
  assert.equal(snapshot.rate, 24.52);

  snapshot = await ensureData({ now: NOON + 2 * 3600_000, fetchFn });
  assert.equal(snapshot.tomorrow.length, 96);

  const calls = fetchFn.calls.length;
  await ensureData({ now: NOON + 2 * 3600_000, fetchFn });
  assert.equal(fetchFn.calls.length, calls, 'cached data is not downloaded again');
});

test('a source that fails is retried later and never throws', async () => {
  resetCache();
  const failing = async () => {
    throw new Error('network down');
  };
  const snapshot = await ensureData({ now: NOON, fetchFn: failing });
  assert.equal(snapshot.today.length, 0);
  assert.equal(snapshot.rate, null);
  assert.equal(effectiveRate(snapshot, { fallback_rate: 25 }), 25, 'the user fallback rate');

  const fetchFn = fakeFetch();
  await ensureData({ now: NOON + 60_000, fetchFn });
  assert.equal(fetchFn.calls.length, 0, 'not retried within 10 minutes');
  assert.equal((await ensureData({ now: NOON + 11 * 60_000, fetchFn })).today.length, 96);
});

test('past days are dropped and force refreshes everything', async () => {
  resetCache();
  const fetchFn = fakeFetch();
  await ensureData({ now: NOON, fetchFn });
  const nextDay = NOON + 24 * 3600_000;
  assert.equal(getSnapshot(nextDay).today.length, 0, 'yesterday is not today');
  await ensureData({ now: nextDay, fetchFn });
  const before = fetchFn.calls.length;
  await ensureData({ now: nextDay, fetchFn, force: true });
  assert.ok(fetchFn.calls.length > before);
});
