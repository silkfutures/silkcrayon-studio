// Run from the repository root with node --test tests/booking-reselection.mjs
// Exercise the current handler in isolation, without sending availability requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../components/BookingFlow.js', import.meta.url), 'utf8');
const handler = source.match(/^  function chooseService\(slug\) \{[\s\S]*?^  \}/m)?.[0];
assert.ok(handler, 'Update this test if the service handler moves or changes signature');

function choose(service, slug) {
  const calls = [];
  const services = {
    'vocal-recording': { durations: [60, 120, 180] },
    'dry-hire': { durations: [120, 180] },
    'voiceover': { durations: [60, 120] }
  };
  const setters = ['setAvailabilityError', 'setDetailsReady', 'setSlots', 'setSlot',
    'setService', 'setDuration', 'recordBookingStep'];
  const spies = Object.fromEntries(setters.map(name =>
    [name, (...args) => calls.push([name, ...args])]));
  runInNewContext(handler + '\nchooseService(slug)', { service, slug, services, ...spies });
  return calls;
}

for (const current of ['vocal-recording', 'voiceover', 'dry-hire']) {
  test('reselecting ' + current + ' leaves slots, selection, duration and analytics untouched', () => {
    assert.deepEqual(choose(current, current), []);
  });
}

test('switching to dry hire clears old times and selects a valid duration', () => {
  const calls = choose('vocal-recording', 'dry-hire');
  assert.ok(calls.some(([fn, v]) => fn === 'setSlots' && Array.isArray(v) && v.length === 0));
  assert.ok(calls.some(([fn, v]) => fn === 'setSlot' && v === null));
  assert.ok(calls.some(([fn, v]) => fn === 'setService' && v === 'dry-hire'));
  assert.ok(calls.some(([fn, v]) => fn === 'setDuration' && v === 120));
  assert.deepEqual(calls.filter(([fn]) => fn === 'recordBookingStep'),
    [['recordBookingStep', 'service_selected', 'dry-hire']]);
});

test('unknown service leaves state unchanged', () => {
  assert.deepEqual(choose('voiceover', 'unknown'), []);
});
