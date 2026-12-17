import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { SPOT_PRICES_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { resetCache, seedCache } from '../src/prices.js';
import { daySlots } from './helpers/fixtures.js';

const gladys = createFakeGladys();
const config = normalizeConfig();
const widget = WIDGETS[SPOT_PRICES_WIDGET];
const now = Date.UTC(2026, 11, 16, 11, 0);

const getContent = (cfg = config) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', config: cfg, now });

function seed() {
  seedCache({
    days: { '2026-12-16': daySlots('2026-12-16'), '2026-12-17': daySlots('2026-12-17') },
    rate: 25,
    rateDate: '2026-12-16',
  });
}

test('the spot_prices content is rendered exactly as sent', async () => {
  seed();
  assert.deepEqual(validateWidgetContent(await getContent()), []);
  assert.deepEqual(
    validateWidgetContent(await getContent(normalizeConfig({ currency: 'EUR' }))),
    [],
  );
});

test('the content shows the day statistics and a curve of the prices still to come', async () => {
  seed();
  const { components } = await getContent();
  const status = components.find((c) => c.type === 'status');
  assert.equal(status.items.length, 4);
  assert.equal(status.items[0].value, '0.5 CZK', 'lowest of the day: 20 EUR/MWh at 25 CZK/EUR');
  const chart = components.find((c) => c.type === 'chart');
  assert.ok(chart.series[0].points.length > 96, 'rest of today plus tomorrow');
  assert.ok(chart.series[0].points.length <= 300);
});

test('without prices the widget says so and reloads quickly', async () => {
  resetCache();
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.ttl_seconds, 60);
  assert.ok(content.components.some((c) => c.type === 'text'));
});

test('the live tile references a feature the integration publishes', async () => {
  seed();
  const featureIds = new Set(
    buildDiscoveredDevices(gladys, config).flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tile = (await getContent()).components.find((c) => c.device_feature);
  assert.ok(featureIds.has(tile.device_feature));
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
