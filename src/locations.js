// Places to search from other than where the phone is: suggestions while typing, and the
// coordinates of the one picked. With a key, Google suggests places (Autocomplete (New)) and a
// place lookup (Place Details (New), location only) gives the coordinates. Demo mode uses a short
// built-in list instead. Suggestions: { id, name, detail, source: 'google'|'demo', lat?, lng? }.
import { googleError } from './places.js';

const AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const DETAILS_URL = 'https://places.googleapis.com/v1/places/';
const SUGGESTION_FIELDS = 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat';

// ---------- Google ----------

/**
 * A session token ties one search together: the suggestions while typing, then the lookup of the
 * place picked. Google then bills it as one session (suggestions after the 12th are free).
 */
export const newSessionToken = () => crypto.randomUUID();

/** Turns an Autocomplete (New) response into suggestions. */
export function parseSuggestions(data) {
  return (data?.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p) => p?.placeId)
    .map((p) => ({
      id: p.placeId,
      name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
      detail: p.structuredFormat?.secondaryText?.text ?? '',
      source: 'google',
    }))
    .filter((s) => s.name);
}

async function googleFetch(url, options) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Could not reach Google. Check your network connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(googleError(res.status, data.error));
  return data;
}

/** Up to five places matching what has been typed so far. One billable request. */
export async function suggestGoogle({ apiKey, input, sessionToken, near, signal }) {
  const data = await googleFetch(AUTOCOMPLETE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': SUGGESTION_FIELDS },
    body: JSON.stringify({
      input,
      sessionToken,
      // Prefer places around the last known position. Without one, Google goes by the IP address.
      ...(near && { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50000 } } }),
    }),
    signal,
  });
  return parseSuggestions(data);
}

/**
 * The coordinates of a suggested place. One billable request, which also ends the session.
 * Asking for the location alone keeps it at Google's cheapest place-lookup price (Essentials).
 */
export async function locateGoogle({ apiKey, id, sessionToken }) {
  const data = await googleFetch(`${DETAILS_URL}${encodeURIComponent(id)}?sessionToken=${encodeURIComponent(sessionToken)}`, {
    headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'location' },
  });
  const { latitude, longitude } = data.location ?? {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Google didn’t return a position for that place. Try another one.');
  }
  return { lat: latitude, lng: longitude };
}

// ---------- Demo ----------

// A few well-known neighbourhoods, so choosing a place can be tried without a key.
export const DEMO_LOCATIONS = [
  ['Mitte', 'Berlin, Germany', 52.52, 13.405],
  ['Kreuzberg', 'Berlin, Germany', 52.4986, 13.403],
  ['Neukölln', 'Berlin, Germany', 52.4811, 13.4351],
  ['Prenzlauer Berg', 'Berlin, Germany', 52.539, 13.4243],
  ['Friedrichshain', 'Berlin, Germany', 52.5158, 13.454],
  ['St. Pauli', 'Hamburg, Germany', 53.556, 9.964],
  ['Schwabing', 'Munich, Germany', 48.164, 11.585],
  ['Ehrenfeld', 'Cologne, Germany', 50.949, 6.918],
  ['Neubau', 'Vienna, Austria', 48.202, 16.349],
  ['De Pijp', 'Amsterdam, Netherlands', 52.354, 4.895],
  ['Le Marais', 'Paris, France', 48.859, 2.362],
  ['Soho', 'London, United Kingdom', 51.5136, -0.1365],
  ['East Village', 'New York, United States', 40.7265, -73.9815],
  ['Shibuya', 'Tokyo, Japan', 35.662, 139.704],
].map(([name, detail, lat, lng]) => ({ id: `demo-${fold(name).replace(/\W+/g, '-')}`, name, detail, source: 'demo', lat, lng }));

/** Folds case and accents, so "neukolln" finds "Neukölln". */
export function fold(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

/**
 * Demo places matching what has been typed: names that start with it first, then names with a
 * word that does, then places in a matching city or country.
 */
export function matchDemoLocations(input, limit = 5) {
  const query = fold(input);
  if (!query) return [];
  const words = (text) => fold(text).split(/[^\p{L}\p{N}]+/u);
  const rank = (place) => {
    if (fold(place.name).startsWith(query)) return 0;
    if (words(place.name).some((w) => w.startsWith(query))) return 1;
    if (words(place.detail).some((w) => w.startsWith(query))) return 2;
    return -1;
  };
  return DEMO_LOCATIONS
    .map((place) => [rank(place), place])
    .filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, place]) => place);
}
