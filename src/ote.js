// -----------------------------------------------------------------------------
// OTE (Czech electricity market operator) and CNB (Czech National Bank)
// clients. Both are public, keyless endpoints:
//   - OTE day-ahead market chart data: one price per quarter hour, EUR/MWh;
//   - CNB daily exchange rates: CZK per EUR, to show prices in crowns.
// The parsers are pure functions so the tests run on recorded payloads.
// -----------------------------------------------------------------------------

import { SLOT_MS, dayStartMs } from './time.js';

const OTE_URL =
  'https://www.ote-cr.cz/en/short-term-markets/electricity/day-ahead-market/@@chart-data';
const CNB_URL =
  'https://www.cnb.cz/cs/financni-trhy/devizovy-trh/kurzy-devizoveho-trhu/kurzy-devizoveho-trhu/denni_kurz.txt';

const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Turn the OTE chart payload of a delivery day into price slots.
 * The "15min price" line carries one point per quarter hour (`x` = 1..96);
 * the older hourly-only payloads (`60min price`) are expanded to 4 slots.
 * Returns `[]` while the day is not published yet.
 * @param {object} payload parsed JSON
 * @param {string} date delivery day, `YYYY-MM-DD` (Prague)
 * @returns {{ start: number, end: number, eurMwh: number }[]}
 */
export function parseOtePrices(payload, date) {
  const lines = payload?.data?.dataLine ?? [];
  const quarter = lines.find((l) => /^15\s?min price/i.test(l.title) && l.point?.length);
  const hourly = lines.find(
    (l) => /^60\s?min price(?! reference)/i.test(l.title) && l.point?.length,
  );
  const midnight = dayStartMs(date);
  const slots = [];
  if (quarter) {
    for (const point of quarter.point) {
      const price = Number(point.y);
      const index = Number(point.x) - 1;
      if (Number.isFinite(price) && Number.isInteger(index) && index >= 0) {
        slots.push({
          start: midnight + index * SLOT_MS,
          end: midnight + (index + 1) * SLOT_MS,
          eurMwh: price,
        });
      }
    }
  } else if (hourly) {
    for (const point of hourly.point) {
      const price = Number(point.y);
      const hour = Number(point.x) - 1;
      if (!Number.isFinite(price) || !Number.isInteger(hour) || hour < 0) continue;
      for (let q = 0; q < 4; q += 1) {
        const index = hour * 4 + q;
        slots.push({
          start: midnight + index * SLOT_MS,
          end: midnight + (index + 1) * SLOT_MS,
          eurMwh: price,
        });
      }
    }
  }
  return slots.sort((a, b) => a.start - b.start);
}

/**
 * Read the EUR rate (CZK per 1 EUR) from the CNB daily text file:
 * `EMU|euro|1|EUR|24,520` (decimal comma). Returns `null` when absent.
 */
export function parseCnbEurRate(text) {
  for (const line of String(text).split('\n')) {
    const [, , amount, code, rate] = line.trim().split('|');
    if (code === 'EUR') {
      const value = Number(rate.replace(',', '.')) / Number(amount);
      return Number.isFinite(value) && value > 0 ? value : null;
    }
  }
  return null;
}

async function get(url, fetchFn) {
  const response = await fetchFn(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'user-agent': 'gladys-ote-spot-integration' },
    redirect: 'follow',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  }
  return response;
}

/** Fetch the quarter-hour prices of a delivery day (`[]` if not published). */
export async function fetchOtePrices(date, fetchFn = globalThis.fetch) {
  const response = await get(`${OTE_URL}?report_date=${date}`, fetchFn);
  return parseOtePrices(await response.json(), date);
}

/** Fetch the CNB EUR rate of a day (`YYYY-MM-DD`), `null` if unavailable. */
export async function fetchEurCzkRate(date, fetchFn = globalThis.fetch) {
  const [y, m, d] = date.split('-');
  const response = await get(`${CNB_URL}?date=${d}.${m}.${y}`, fetchFn);
  return parseCnbEurRate(await response.text());
}
