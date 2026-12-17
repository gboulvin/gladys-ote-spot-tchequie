// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. Defaults MUST stay consistent with the manifest `default`s.
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  currency: 'CZK', // 'CZK' | 'EUR': currency of the price per kWh
  cheap_hours: 4, // hours a day counted as "cheap" (the cheapest ones)
  fallback_rate: 25, // CZK per EUR, used only while the CNB rate is unreachable
  // Seconds between two reads. Not in the manifest: prices change every 15
  // minutes and the data is cached, so a minute is cheap (see createPoller).
  poll_frequency: 60,
};

/**
 * Merge the user config with the defaults and force the types (a form can
 * send strings).
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const number = (key, min, max) => {
    const value = Number(raw[key] ?? DEFAULT_CONFIG[key]);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : DEFAULT_CONFIG[key];
  };
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    currency: raw.currency === 'EUR' ? 'EUR' : 'CZK',
    cheap_hours: number('cheap_hours', 0, 24),
    fallback_rate: number('fallback_rate', 1, 1000),
    poll_frequency: number('poll_frequency', 60, 3600),
  };
}
