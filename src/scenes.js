// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+), declared in the manifest
// `scene_actions` and registered by index.js with `gladys.onSceneAction`.
// Handlers receive the RESOLVED fields and resolve the declared scalar
// `outputs`. Throwing fails this action only. Never fire a scene event as a
// consequence of an action: a scene bound to it would loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { cheapestWindow, effectiveRate, ensureData, toPerKwh } from './prices.js';
import { formatTime, pragueParts } from './time.js';

const logger = createLogger({ name: 'scenes' });

const MAX_WINDOW_HOURS = 24;

export const SCENE_ACTIONS = {
  // Re-download today's and tomorrow's prices and the exchange rate now.
  async refresh_prices() {
    logger.info('Scene action refresh_prices');
    const snapshot = await ensureData({ force: true });
    return {
      slots_today: snapshot.today.length,
      slots_tomorrow: snapshot.tomorrow.length,
    };
  },

  // Find the cheapest run of consecutive hours still ahead (today, plus
  // tomorrow once published), to start an appliance at the best moment.
  async find_cheapest_window(gladys, { fields, config, now = Date.now() }) {
    const hours = Number(fields.duration_hours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_WINDOW_HOURS) {
      throw new Error(`duration_hours must be between 0 and ${MAX_WINDOW_HOURS}`);
    }
    const within = Number(fields.within_hours ?? MAX_WINDOW_HOURS);
    const snapshot = await ensureData({ now });
    const limit =
      now + (Number.isFinite(within) && within > 0 ? within : MAX_WINDOW_HOURS) * 3600_000;
    const slots = [...snapshot.today, ...snapshot.tomorrow].filter((s) => s.end <= limit);
    const window = cheapestWindow(slots, hours, now);
    if (!window) {
      return {
        found: false,
        date: '',
        start: '',
        end: '',
        average_price: 0,
        currency: config.currency,
      };
    }
    return {
      found: true,
      date: pragueParts(window.start).date,
      start: formatTime(window.start),
      end: formatTime(window.end),
      average_price: toPerKwh(
        window.averageEurMwh,
        config.currency,
        effectiveRate(snapshot, config),
      ),
      currency: config.currency,
    };
  },
};
