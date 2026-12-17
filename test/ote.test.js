import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchEurCzkRate, fetchOtePrices, parseCnbEurRate, parseOtePrices } from '../src/ote.js';
import { SLOT_MS, addDays, dayStartMs, formatTime, pragueParts } from '../src/time.js';
import { CNB_TEXT, dayPrices, otePayload } from './helpers/fixtures.js';

test('a delivery day is parsed into 96 quarter-hour slots from the Prague midnight', () => {
  const slots = parseOtePrices(otePayload(dayPrices()), '2026-12-16');
  assert.equal(slots.length, 96);
  assert.equal(slots[0].start, Date.UTC(2026, 11, 15, 23, 0), 'CET midnight is 23:00 UTC');
  assert.equal(slots[1].start - slots[0].start, SLOT_MS);
  assert.equal(slots[8].eurMwh, 20, 'the 15min line is used, not the reference line');
});

test('hourly-only payloads are expanded to quarter hours', () => {
  const payload = {
    data: {
      dataLine: [
        {
          title: '60min price (EUR/MWh)',
          point: [
            { x: '1', y: 50 },
            { x: '2', y: 60 },
          ],
        },
      ],
    },
  };
  const slots = parseOtePrices(payload, '2026-12-16');
  assert.equal(slots.length, 8);
  assert.equal(slots[3].eurMwh, 50);
  assert.equal(slots[4].eurMwh, 60);
});

test('an unpublished day yields no slot', () => {
  assert.deepEqual(parseOtePrices({ data: { dataLine: [] } }, '2026-12-17'), []);
  assert.deepEqual(parseOtePrices({}, '2026-12-17'), []);
});

test('the day of the summer clock change has 92 slots laid out on real time', () => {
  const start = dayStartMs('2026-03-29');
  const next = dayStartMs('2026-03-30');
  assert.equal((next - start) / SLOT_MS, 92);
  assert.equal(formatTime(start), '00:00');
  assert.equal(pragueParts(next).date, '2026-03-30');
});

test('addDays crosses month ends', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('the CNB euro rate is read with its decimal comma', () => {
  assert.equal(parseCnbEurRate(CNB_TEXT), 24.52);
  assert.equal(parseCnbEurRate('EMU|euro|1|USD|1,0'), null);
});

test('fetch helpers call the right URLs and surface HTTP errors', async () => {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(url);
    return url.includes('cnb.cz')
      ? { ok: true, text: async () => CNB_TEXT }
      : { ok: true, json: async () => otePayload(dayPrices()) };
  };
  assert.equal((await fetchOtePrices('2026-12-16', fetchFn)).length, 96);
  assert.equal(await fetchEurCzkRate('2026-12-16', fetchFn), 24.52);
  assert.match(urls[0], /report_date=2026-12-16$/);
  assert.match(urls[1], /date=16\.12\.2026$/);
  await assert.rejects(
    fetchOtePrices('2026-12-16', async () => ({ ok: false, status: 503 })),
    /HTTP 503/,
  );
});
