import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  buildDiscoveredDevices,
  createPoller,
  findBlueprintByDevice,
} from '../src/devices/index.js';
import {
  CHEAP_PERIOD_TRIGGER,
  TOMORROW_PUBLISHED_TRIGGER,
  dayPart,
  resetSeen,
  spotPrice,
} from '../src/devices/spotPrice.js';
import { resetCache, seedCache } from '../src/prices.js';
import { normalizeConfig } from '../src/config.js';
import { addDays } from '../src/time.js';
import { daySlots } from './helpers/fixtures.js';

const gladys = createFakeGladys();
const config = normalizeConfig();

// 2026-12-16 at the given Prague hour/minute (CET = UTC+1).
const at = (hour, minute = 0) => Date.UTC(2026, 11, 16, hour - 1, minute);

function seed({ tomorrow = false } = {}) {
  const days = { '2026-12-16': daySlots('2026-12-16') };
  if (tomorrow) days[addDays('2026-12-16', 1)] = daySlots('2026-12-17');
  seedCache({ days, rate: 25, rateDate: '2026-12-16' });
}

test('every blueprint exposes the required shape', () => {
  for (const bp of DEVICE_BLUEPRINTS) {
    assert.equal(typeof bp.key, 'string');
    assert.equal(typeof bp.deviceExternalId, 'function');
    assert.equal(typeof bp.buildDevice, 'function');
  }
});

test('Gladys accepts the discovery payload', async () => {
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, config));
  assert.equal(fresh.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const currency of ['CZK', 'EUR']) {
    for (const device of buildDiscoveredDevices(gladys, normalizeConfig({ currency }))) {
      for (const feature of device.features) {
        const where = `${device.name} / ${feature.name}`;
        assert.ok(feature.name.length > 0, `${where}: name`);
        assert.ok(Number.isFinite(feature.min), `${where}: min`);
        assert.ok(Number.isFinite(feature.max), `${where}: max`);
        assert.ok(feature.min <= feature.max, `${where}: min <= max`);
        assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
        assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
      }
    }
  }
});

test('the price feature names its currency, and only the euro has a unit', () => {
  const [czk] = spotPrice.buildDevice(gladys, normalizeConfig({ currency: 'CZK' })).features;
  const [eur] = spotPrice.buildDevice(gladys, normalizeConfig({ currency: 'EUR' })).features;
  assert.match(czk.name, /CZK\/kWh/);
  assert.equal(czk.unit, undefined);
  assert.equal(eur.unit, 'euro');
});

test('the device is polled every minute and external ids are unique', () => {
  const device = spotPrice.buildDevice(gladys, config);
  assert.equal(device.should_poll, true);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  const ids = device.features.map((f) => f.external_id);
  assert.equal(new Set([device.external_id, ...ids]).size, ids.length + 1);
  assert.equal(findBlueprintByDevice(gladys, device), spotPrice);
  assert.equal(findBlueprintByDevice(gladys, { external_id: 'nope' }), undefined);
});

test('the poller reads at the configured interval and retries a failed read', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const fresh = createFakeGladys();
  const pollDevice = createPoller();
  const device = { external_id: spotPrice.deviceExternalId(fresh) };
  const slow = normalizeConfig({ poll_frequency: 300 });
  let reads = 0;
  const original = spotPrice.onPoll;
  spotPrice.onPoll = async () => {
    reads += 1;
  };
  try {
    assert.equal(await pollDevice(fresh, device, slow), true);
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
    assert.equal(await pollDevice(fresh, device, slow), false);
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES * 4 - 50);
    assert.equal(await pollDevice(fresh, device, slow), true);
    assert.equal(reads, 2);
    assert.equal(await pollDevice(fresh, { external_id: 'other' }, slow), false);
    spotPrice.onPoll = async () => {
      throw new Error('boom');
    };
    t.mock.timers.tick(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES * 5);
    await assert.rejects(pollDevice(fresh, device, slow), /boom/);
    spotPrice.onPoll = async () => {};
    assert.equal(await pollDevice(fresh, device, slow), true, 'retried at the next poll');
  } finally {
    spotPrice.onPoll = original;
  }
});

test('onPoll publishes the current price in both currencies and the day average', async () => {
  seed();
  const fresh = createFakeGladys();
  await spotPrice.onPoll(fresh, config, { now: at(3, 5) });
  const states = Object.fromEntries(
    fresh.fake.states.map((s) => [s.device_feature_external_id.split(':').at(-1), s.state]),
  );
  assert.equal(states['price-eur-mwh'], 20);
  assert.equal(states['price-kwh'], 0.5, '20 EUR/MWh at 25 CZK/EUR');
  assert.ok(states['average-today'] > 0);
});

test('onPoll without a price for the current slot publishes nothing and does not throw', async () => {
  resetCache();
  resetSeen();
  const fresh = createFakeGladys();
  await spotPrice.onPoll(fresh, config, { now: at(3, 5) });
  assert.equal(fresh.fake.states.length, 0);
});

test('cheap_period_started fires once per entry in a cheap run, not at the first poll', async () => {
  seed();
  resetSeen();
  const fresh = createFakeGladys();
  // 8 quarter hours = 02:00 to 04:00 are the cheapest of the (4 h) 16 cheap slots.
  await spotPrice.onPoll(fresh, config, { now: at(1, 30) });
  assert.equal(fresh.fake.sceneEvents.length, 0, 'nothing cheap yet');
  await spotPrice.onPoll(fresh, config, { now: at(2, 0) });
  await spotPrice.onPoll(fresh, config, { now: at(2, 15) });
  await spotPrice.onPoll(fresh, config, { now: at(2, 20) });
  assert.equal(fresh.fake.sceneEvents.length, 1, 'one event for the whole run');
  const event = fresh.fake.sceneEvents[0];
  assert.equal(event.key, CHEAP_PERIOD_TRIGGER);
  assert.equal(event.data.until, '06:00');
  assert.equal(event.data.day_part, 'night');
  assert.equal(event.data.price, 0.5);
  await spotPrice.onPoll(fresh, config, { now: at(6, 0) });
  await spotPrice.onPoll(fresh, config, { now: at(6, 15) });
  assert.equal(fresh.fake.sceneEvents.length, 1, 'leaving the run fires nothing');
});

test('a restart inside a cheap run is not a new cheap period', async () => {
  seed();
  resetSeen();
  const fresh = createFakeGladys();
  await spotPrice.onPoll(fresh, config, { now: at(3, 0) });
  assert.equal(fresh.fake.sceneEvents.length, 0);
});

test('cheap_hours = 0 never fires the cheap trigger', async () => {
  seed();
  resetSeen();
  const fresh = createFakeGladys();
  const none = normalizeConfig({ cheap_hours: 0 });
  await spotPrice.onPoll(fresh, none, { now: at(1, 30) });
  await spotPrice.onPoll(fresh, none, { now: at(2, 0) });
  assert.equal(fresh.fake.sceneEvents.length, 0);
});

test('tomorrow_prices_published fires when tomorrow appears, once', async () => {
  seed();
  resetSeen();
  const fresh = createFakeGladys();
  await spotPrice.onPoll(fresh, config, { now: at(12, 0) });
  seed({ tomorrow: true });
  await spotPrice.onPoll(fresh, config, { now: at(13, 5) });
  await spotPrice.onPoll(fresh, config, { now: at(13, 6) });
  const events = fresh.fake.sceneEvents.filter((e) => e.key === TOMORROW_PUBLISHED_TRIGGER);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.date, '2026-12-17');
  assert.equal(events[0].data.currency, 'CZK');
  assert.equal(events[0].data.min_price, 0.5);
  assert.equal(events[0].data.cheapest_hour_start, '02:00');
});

test('a scene event the core refuses does not break the poll', async () => {
  seed();
  resetSeen();
  const fresh = createFakeGladys();
  fresh.publishSceneEvent = async () => {
    throw new Error('404');
  };
  await spotPrice.onPoll(fresh, config, { now: at(1, 30) });
  await spotPrice.onPoll(fresh, config, { now: at(2, 0) });
});

test('dayPart splits the Prague day in four', () => {
  assert.deepEqual([at(3), at(8), at(14), at(21)].map(dayPart), [
    'night',
    'morning',
    'afternoon',
    'evening',
  ]);
});

test('the test_ote action reports the current price in four languages', async () => {
  seed();
  const original = globalThis.fetch;
  // ensureData({ force }) goes through fetch: serve the same payloads offline.
  const { otePayload, dayPrices, CNB_TEXT } = await import('./helpers/fixtures.js');
  globalThis.fetch = async (url) =>
    String(url).includes('cnb.cz')
      ? { ok: true, text: async () => CNB_TEXT }
      : { ok: true, json: async () => otePayload(dayPrices()) };
  try {
    const realNow = Date.now;
    Date.now = () => at(3, 5);
    try {
      // Dates differ from the fixture day: the payload is laid out on "today".
      const message = await spotPrice.actions.test_ote(gladys, { config });
      assert.deepEqual(Object.keys(message), ['en', 'fr', 'de', 'es']);
    } finally {
      Date.now = realNow;
    }
  } finally {
    globalThis.fetch = original;
  }
});
