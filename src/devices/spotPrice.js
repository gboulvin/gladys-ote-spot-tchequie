// -----------------------------------------------------------------------------
// Device type: SPOT PRICE
// One virtual device for the Czech day-ahead market (OTE). Its sensors follow
// the current quarter-hour price, and two scene triggers announce the events:
//   - tomorrow_prices_published: tomorrow's prices just came out;
//   - cheap_period_started: the current quarter hour enters the cheapest
//     hours of the day (`cheap_hours` setting).
// State vs event: the prices are features (publishState); the triggers say
// "this happened", once per transition, never per poll.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import {
  cheapSlotCount,
  cheapestStarts,
  cheapestWindow,
  currentSlot,
  dayStats,
  effectiveRate,
  ensureData,
  toPerKwh,
} from '../prices.js';
import { addDays, formatTime, pragueParts } from '../time.js';

const DEVICE_TYPE = 'spot-price';
const logger = createLogger({ name: DEVICE_TYPE });

// Stable id of the market: OTE's Czech day-ahead market, one per integration.
const PLATFORM_DEVICE_ID = 'ote-cz-day-ahead';

const FEATURE = {
  PRICE: 'price-kwh',
  PRICE_EUR_MWH: 'price-eur-mwh',
  AVERAGE: 'average-today',
};

// Scene trigger keys, as declared in the manifest. Keys are forever.
export const TOMORROW_PUBLISHED_TRIGGER = 'tomorrow_prices_published';
export const CHEAP_PERIOD_TRIGGER = 'cheap_period_started';

/** Part of the day of an instant, the value of the cheap trigger's filter. */
export function dayPart(ms) {
  const { hour } = pragueParts(ms);
  if (hour < 6) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

// What the poller already knew, to fire one event per transition.
const seen = { initialized: false, cheap: false, tomorrow: null };

/** Forget the transitions seen (tests). */
export function resetSeen() {
  seen.initialized = false;
  seen.cheap = false;
  seen.tomorrow = null;
}

function priceFeature(gladys, config) {
  const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
  return {
    name: `Spot price (${config.currency}/kWh)`,
    external_id: ids.feature(FEATURE.PRICE),
    category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
    type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
    // The SDK has no crown unit: a CZK price carries its currency in its name.
    ...(config.currency === 'EUR' ? { unit: DEVICE_FEATURE_UNITS.EURO } : {}),
    min: -100,
    max: 100,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  };
}

export const spotPrice = {
  key: DEVICE_TYPE,

  sceneTriggers: [TOMORROW_PUBLISHED_TRIGGER, CHEAP_PERIOD_TRIGGER],

  deviceExternalId(gladys) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID).device;
  },

  buildDevice(gladys, config) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
    return {
      name: 'OTE spot price (Czechia)',
      external_id: ids.device,
      // Polled every minute; the data itself is cached and fetched at most
      // when it is missing (see ensureData).
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        priceFeature(gladys, config),
        {
          name: 'Spot price (EUR/MWh)',
          external_id: ids.feature(FEATURE.PRICE_EUR_MWH),
          category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
          type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
          unit: DEVICE_FEATURE_UNITS.EURO,
          min: -1000,
          max: 5000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          ...priceFeature(gladys, config),
          name: `Average price today (${config.currency}/kWh)`,
          external_id: ids.feature(FEATURE.AVERAGE),
        },
      ],
    };
  },

  // Manifest actions (Configuration screen buttons).
  actions: {
    async test_ote(gladys, { config }) {
      logger.info('Action test_ote -> live request to OTE');
      const snapshot = await ensureData({ force: true });
      const slot = currentSlot(snapshot.today);
      if (!slot) {
        throw new Error('No price published by OTE for today.');
      }
      const price = toPerKwh(slot.eurMwh, config.currency, effectiveRate(snapshot, config));
      return {
        en: `OTE OK: ${slot.eurMwh} EUR/MWh now (${price} ${config.currency}/kWh).`,
        fr: `OTE OK : ${slot.eurMwh} EUR/MWh actuellement (${price} ${config.currency}/kWh).`,
        de: `OTE OK: derzeit ${slot.eurMwh} EUR/MWh (${price} ${config.currency}/kWh).`,
        es: `OTE OK: ${slot.eurMwh} EUR/MWh ahora (${price} ${config.currency}/kWh).`,
      };
    },
  },

  async onPoll(gladys, config, { now = Date.now() } = {}) {
    const snapshot = await ensureData({ now });
    const slot = currentSlot(snapshot.today, now);
    if (!slot) {
      logger.warn('No price for the current quarter hour yet');
    } else {
      const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
      const rate = effectiveRate(snapshot, config);
      const stats = dayStats(snapshot.today);
      await gladys.publishStates([
        {
          device_feature_external_id: ids.feature(FEATURE.PRICE),
          state: toPerKwh(slot.eurMwh, config.currency, rate),
        },
        { device_feature_external_id: ids.feature(FEATURE.PRICE_EUR_MWH), state: slot.eurMwh },
        {
          device_feature_external_id: ids.feature(FEATURE.AVERAGE),
          state: toPerKwh(stats.average, config.currency, rate),
        },
      ]);
    }
    await this.fireEvents(gladys, config, snapshot, slot, now);
  },

  // One event per transition; the first poll after a start only records what
  // is already true (a restart is not a new publication nor a new period).
  async fireEvents(gladys, config, snapshot, slot, now) {
    const rate = effectiveRate(snapshot, config);
    const cheap = slot
      ? cheapestStarts(snapshot.today, cheapSlotCount(config)).has(slot.start)
      : false;
    const tomorrowDate = snapshot.tomorrow.length > 0 ? addDays(snapshot.date, 1) : null;

    const events = [];
    if (seen.initialized) {
      if (cheap && !seen.cheap) {
        // The cheap run goes on while the following slots stay cheap.
        const starts = cheapestStarts(snapshot.today, cheapSlotCount(config));
        let end = slot.end;
        while (starts.has(end)) end += slot.end - slot.start;
        events.push([
          CHEAP_PERIOD_TRIGGER,
          {
            day_part: dayPart(now),
            price: toPerKwh(slot.eurMwh, config.currency, rate),
            price_eur_mwh: slot.eurMwh,
            currency: config.currency,
            until: formatTime(end),
          },
        ]);
      }
      if (tomorrowDate && tomorrowDate !== seen.tomorrow) {
        const stats = dayStats(snapshot.tomorrow);
        const window = cheapestWindow(snapshot.tomorrow, 1, snapshot.tomorrow[0].start);
        events.push([
          TOMORROW_PUBLISHED_TRIGGER,
          {
            date: tomorrowDate,
            min_price: toPerKwh(stats.min, config.currency, rate),
            max_price: toPerKwh(stats.max, config.currency, rate),
            average_price: toPerKwh(stats.average, config.currency, rate),
            currency: config.currency,
            cheapest_hour_start: window ? formatTime(window.start) : '',
          },
        ]);
      }
    }
    seen.initialized = true;
    seen.cheap = cheap;
    seen.tomorrow = tomorrowDate;

    for (const [key, data] of events) {
      try {
        await gladys.publishSceneEvent(key, data);
      } catch (err) {
        logger.error(`Scene event ${key} failed`, err);
      }
    }
  },
};
