// Recorded-shape payloads for the tests (nothing here touches the network).
import { parseOtePrices } from '../../src/ote.js';

/** An OTE chart payload with the given quarter-hour prices (EUR/MWh). */
export function otePayload(prices) {
  return {
    data: {
      dataLine: [
        { title: 'Volume (MWh)', point: prices.map((_, i) => ({ x: String(i + 1), y: 800 })) },
        {
          title: '15min price (EUR/MWh)',
          point: prices.map((y, i) => ({ x: String(i + 1), y })),
        },
        {
          title: '60min price reference (EUR/MWh)',
          point: prices.map((_, i) => ({ x: String(i + 1), y: 999 })),
        },
      ],
    },
  };
}

/** 96 slots: 100 EUR/MWh, cheaper (20) from 02:00 to 06:00, 200 in the evening. */
export function dayPrices() {
  return Array.from({ length: 96 }, (_, i) => (i >= 8 && i < 24 ? 20 : i >= 72 ? 200 : 100));
}

export function daySlots(date, prices = dayPrices()) {
  return parseOtePrices(otePayload(prices), date);
}

export const CNB_TEXT =
  '16.12.2026 #241\nzemě|měna|množství|kód|kurz\nAustrálie|dolar|1|AUD|14,661\nEMU|euro|1|EUR|24,520\n';

// The tests never reach the network: a stray download fails loudly instead.
globalThis.fetch = async (url) => {
  throw new Error(`network blocked in tests: ${url}`);
};
