// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+): declarative contents the core
// renders itself. Each entry of WIDGETS is keyed by the manifest widget `key`
// and exposes `get(gladys, { settings, language, units, config })`.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { spotPrice } from './devices/spotPrice.js';
import {
  cheapestWindow,
  currentSlot,
  dayStats,
  effectiveRate,
  ensureData,
  toPerKwh,
} from './prices.js';
import { formatTime } from './time.js';

const logger = createLogger({ name: 'widgets' });

export const SPOT_PRICES_WIDGET = 'spot_prices';

// Index of the "price per kWh" feature in the discovery payload.
const PRICE_FEATURE_INDEX = 0;

export const WIDGETS = {
  [SPOT_PRICES_WIDGET]: {
    async get(gladys, { config, now = Date.now() }) {
      logger.debug(`onWidgetGet <- ${SPOT_PRICES_WIDGET}`);
      const snapshot = await ensureData({ now });
      const rate = effectiveRate(snapshot, config);
      const perKwh = (eurMwh) => toPerKwh(eurMwh, config.currency, rate);
      const slot = currentSlot(snapshot.today, now);
      const stats = dayStats(snapshot.today);

      const components = [];
      // Live tile: follows the published state, no TTL involved.
      components.push({
        type: 'value',
        label: {
          en: `Price now (${config.currency}/kWh)`,
          fr: `Prix actuel (${config.currency}/kWh)`,
          de: `Preis jetzt (${config.currency}/kWh)`,
          es: `Precio ahora (${config.currency}/kWh)`,
        },
        icon: 'zap',
        device_feature: spotPrice.buildDevice(gladys, config).features[PRICE_FEATURE_INDEX]
          .external_id,
      });

      if (!slot || !stats) {
        components.push({
          type: 'text',
          text: {
            en: 'No price published by OTE for today yet.',
            fr: "Aucun prix publié par OTE pour aujourd'hui.",
            de: 'OTE hat für heute noch keine Preise veröffentlicht.',
            es: 'OTE aún no ha publicado precios para hoy.',
          },
        });
        return { ttl_seconds: 60, components };
      }

      const window = cheapestWindow([...snapshot.today, ...snapshot.tomorrow], 1, now);
      const items = [
        {
          label: {
            en: 'Lowest today',
            fr: "Minimum aujourd'hui",
            de: 'Tiefstwert heute',
            es: 'Mínimo hoy',
          },
          icon: 'arrow-down',
          value: `${perKwh(stats.min)} ${config.currency}`,
          color: WIDGET_COLORS.SUCCESS,
        },
        {
          label: {
            en: 'Highest today',
            fr: "Maximum aujourd'hui",
            de: 'Höchstwert heute',
            es: 'Máximo hoy',
          },
          icon: 'arrow-up',
          value: `${perKwh(stats.max)} ${config.currency}`,
          color: WIDGET_COLORS.DANGER,
        },
        {
          label: {
            en: 'Average today',
            fr: "Moyenne aujourd'hui",
            de: 'Durchschnitt heute',
            es: 'Media hoy',
          },
          icon: 'bar-chart-2',
          value: `${perKwh(stats.average)} ${config.currency}`,
          color: WIDGET_COLORS.NEUTRAL,
        },
      ];
      if (window) {
        items.push({
          label: {
            en: 'Cheapest hour ahead',
            fr: 'Heure la moins chère à venir',
            de: 'Günstigste Stunde voraus',
            es: 'Hora más barata próxima',
          },
          icon: 'clock',
          value: `${formatTime(window.start)} (${perKwh(window.averageEurMwh)} ${config.currency})`,
          color: WIDGET_COLORS.INFO,
        });
      }
      components.push({ type: 'status', items });

      // Remaining prices of today and tomorrow, 15 min steps (≤ 300 points).
      const points = [...snapshot.today, ...snapshot.tomorrow]
        .filter((s) => s.end > now)
        .map((s) => ({ t: new Date(s.start).toISOString(), v: perKwh(s.eurMwh) }));
      components.push({
        type: 'chart',
        chart_type: 'stepline',
        series: [{ name: config.currency, points }],
        unit: config.currency, // the core truncates a unit to 6 characters
        now_marker: true,
      });

      // The quarter hour changes every 15 min: reload a little before that.
      return { ttl_seconds: 300, components };
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
