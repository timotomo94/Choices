import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_LOCATIONS, fold, matchDemoLocations, newSessionToken, parseSuggestions } from '../src/locations.js';

test('fold ignores case and accents', () => {
  assert.equal(fold('  Neukölln '), 'neukolln');
  assert.equal(fold('Café Crème'), 'cafe creme');
});

test('matchDemoLocations ranks name starts, then word starts, then city or country', () => {
  const names = (q) => matchDemoLocations(q).map((p) => p.name);
  assert.deepEqual(names('kreuz'), ['Kreuzberg']);
  assert.deepEqual(names('neukolln'), ['Neukölln']);
  assert.deepEqual(names('berg'), ['Prenzlauer Berg']); // "Kreuzberg" contains it, but no word starts with it
  assert.deepEqual(names('pauli'), ['St. Pauli']);
  assert.equal(names('berlin').length, 5); // capped at five
  assert.ok(names('berlin').every((n) => DEMO_LOCATIONS.find((p) => p.name === n).detail.startsWith('Berlin')));
  assert.deepEqual(names('Mi'), ['Mitte']);
  assert.deepEqual(names('xyz'), []);
  assert.deepEqual(names('   '), []);
});

test('demo places carry coordinates and a stable id', () => {
  for (const place of DEMO_LOCATIONS) {
    assert.equal(place.source, 'demo');
    assert.ok(Number.isFinite(place.lat) && Math.abs(place.lat) <= 90);
    assert.ok(Number.isFinite(place.lng) && Math.abs(place.lng) <= 180);
    assert.match(place.id, /^demo-[a-z0-9-]+$/);
  }
  assert.equal(DEMO_LOCATIONS.find((p) => p.name === 'Neukölln').id, 'demo-neukolln');
  assert.equal(new Set(DEMO_LOCATIONS.map((p) => p.id)).size, DEMO_LOCATIONS.length);
});

test('parseSuggestions reads Autocomplete (New) predictions', () => {
  const data = {
    suggestions: [
      { placePrediction: { placeId: 'ChIJ1', text: { text: 'Kreuzberg, Berlin, Germany' }, structuredFormat: { mainText: { text: 'Kreuzberg' }, secondaryText: { text: 'Berlin, Germany' } } } },
      { placePrediction: { placeId: 'ChIJ2', text: { text: 'Somewhere only text' } } },
      { queryPrediction: { text: { text: 'restaurants in kreuzberg' } } }, // not a place
      { placePrediction: { structuredFormat: { mainText: { text: 'No id' } } } },
    ],
  };
  assert.deepEqual(parseSuggestions(data), [
    { id: 'ChIJ1', name: 'Kreuzberg', detail: 'Berlin, Germany', source: 'google' },
    { id: 'ChIJ2', name: 'Somewhere only text', detail: '', source: 'google' },
  ]);
  assert.deepEqual(parseSuggestions({}), []);
  assert.deepEqual(parseSuggestions(null), []);
});

test('newSessionToken makes a fresh UUID each time', () => {
  const a = newSessionToken();
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(a, newSessionToken());
});
