import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';

test('an empty config falls back to the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('form strings are converted and clamped, an unknown currency is CZK', () => {
  const config = normalizeConfig({ currency: 'USD', cheap_hours: '6', fallback_rate: '0' });
  assert.equal(config.currency, 'CZK');
  assert.equal(config.cheap_hours, 6);
  assert.equal(config.fallback_rate, 1);
  assert.equal(normalizeConfig({ cheap_hours: 99 }).cheap_hours, 24);
  assert.equal(normalizeConfig({ cheap_hours: 'x' }).cheap_hours, DEFAULT_CONFIG.cheap_hours);
  assert.equal(normalizeConfig({ currency: 'EUR' }).currency, 'EUR');
});
