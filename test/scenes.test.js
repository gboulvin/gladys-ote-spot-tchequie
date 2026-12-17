import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { seedCache } from '../src/prices.js';
import { daySlots } from './helpers/fixtures.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const gladys = createFakeGladys();
const config = normalizeConfig();
const at = (hour, minute = 0) => Date.UTC(2026, 11, 16, hour - 1, minute);

const declaration = (key) => manifest.scene_actions.find((a) => a.key === key);

function seed() {
  seedCache({
    days: { '2026-12-16': daySlots('2026-12-16'), '2026-12-17': daySlots('2026-12-17') },
    rate: 25,
    rateDate: '2026-12-16',
  });
}

test('find_cheapest_window returns the cheapest run ahead, with every declared output', async () => {
  seed();
  const out = await SCENE_ACTIONS.find_cheapest_window(gladys, {
    fields: { duration_hours: 2, within_hours: 24 },
    config,
    now: at(0, 10),
  });
  assert.deepEqual(out, {
    found: true,
    date: '2026-12-16',
    start: '02:00',
    end: '04:00',
    average_price: 0.5,
    currency: 'CZK',
  });
  assert.deepEqual(
    Object.keys(out).sort(),
    declaration('find_cheapest_window')
      .outputs.map((o) => o.key)
      .sort(),
  );
});

test('find_cheapest_window looks into tomorrow, and reports nothing found otherwise', async () => {
  seed();
  const tomorrow = await SCENE_ACTIONS.find_cheapest_window(gladys, {
    fields: { duration_hours: 2 },
    config,
    now: at(10, 0),
  });
  assert.equal(tomorrow.date, '2026-12-17');
  assert.equal(tomorrow.start, '02:00');

  const none = await SCENE_ACTIONS.find_cheapest_window(gladys, {
    fields: { duration_hours: 2, within_hours: 1 },
    config,
    now: at(10, 0),
  });
  assert.equal(none.found, false);
});

test('find_cheapest_window rejects an invalid duration', async () => {
  seed();
  await assert.rejects(
    SCENE_ACTIONS.find_cheapest_window(gladys, { fields: { duration_hours: 0 }, config }),
    /duration_hours/,
  );
});

test('refresh_prices forces a download and counts the slots', async () => {
  seedCache();
  const original = globalThis.fetch;
  const { otePayload, dayPrices, CNB_TEXT } = await import('./helpers/fixtures.js');
  globalThis.fetch = async (url) =>
    String(url).includes('cnb.cz')
      ? { ok: true, text: async () => CNB_TEXT }
      : { ok: true, json: async () => otePayload(dayPrices()) };
  try {
    const out = await SCENE_ACTIONS.refresh_prices(gladys, { fields: {}, config });
    assert.equal(out.slots_today, 96);
    assert.equal(out.slots_tomorrow, 96);
  } finally {
    globalThis.fetch = original;
  }
});
