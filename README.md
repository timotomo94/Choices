# Choices

A static web app (hosted on GitHub Pages) that helps you decide where to eat:

1. Gets your location from the browser, or searches near a place you pick by name (*Search near → Change*: type a neighbourhood, street or place and choose a suggestion).
2. Finds restaurants nearby with the Google Places API (New).
3. Keeps only places that are **open now** and meet your **minimum rating and review count**.
4. Groups them **by cuisine**.
5. Helps you choose:
   - **Vote with friends:** pass the phone around. Each person taps every cuisine they'd be happy with (1 point each) and can tap one again to mark it as the one they really want (2 points). *Finish vote* adds up the points; a tie for first place is broken at random. Each person can also **veto** one cuisine, which rules it out whatever its points.
   - On your own: play **"this or that"** between cuisines, or tap **Surprise me**.

Without an API key it runs on demo data, so you can try it right away (`index.html?demo` forces demo mode).

## Install on your phone

- **Android (Chrome):** open the site and tap **Install app** in the top bar, or use the browser menu → *Add to Home screen*.
- **iPhone (Safari):** open the site, tap the Share button, then *Add to Home Screen*.

## Run locally

```sh
npm start   # serves the folder on http://localhost:8000 (needs Python 3)
npm test    # unit tests for the cuisine, vote, pen-mark and place-picker logic (Node 22+)
```

Geolocation only works on `https://` or `http://localhost`.

## Hook up Google Maps

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project with billing enabled.
2. Enable **Places API (New)**.
3. Create an API key and restrict it:
   - Application restriction: **Websites** → `https://<your-user>.github.io/*` (plus `http://localhost:8000/*` for development).
   - API restriction: only **Places API (New)**.
   - Cap usage so you stay in the free allowance: open **Google Maps Platform → Quotas** (or **IAM & Admin → Quotas & System Limits**), pick **Places API (New)**, and set the per-minute *SearchText* limit low (for example **5**). Places API (New) has no per-day limit, so this only slows down misuse; also set a billing budget alert.
4. **Don't commit the key.** Add it as a repository secret named `GOOGLE_MAPS_API_KEY` (**Settings → Secrets and variables → Actions**). The deploy workflow writes it into the published `config.js` only, and CI fails if a key is ever committed. For local development, paste the key in the app under *Google Maps API key* (stored only in that browser).

Visitors of the live site can still see a browser key; the restrictions above are what limit its use.

**Cost:** each scan makes 1 Text Search request (20 places). *Show more places* fetches the next 20, up to 60, at 1 request each. The app asks for rating and opening hours, so Google bills these requests at the Places "Enterprise" SKU, which currently includes 1,000 free requests per month (terms can differ for EEA billing addresses). Results are reused for 10 minutes for the same spot, radius, rating step and open-now setting, so going back or changing the review filter doesn't make a new request.

Picking a place by name uses two other Places API (New) requests, each with 10,000 free per month: **Autocomplete** for the suggestions (sent after a short pause in typing, not on every letter) and one **Place Details** lookup for the chosen place's position (location field only, so it stays at the cheapest "Essentials" price). Both share a session token, so Google bills one search as a session. Same key, same API: nothing extra to enable.

The app stops itself after 30 restaurant searches and 100 place lookups per day per browser (`DAILY_LIMITS` in `src/app.js`); that only limits your own use, so the Google-side quota is still the real safety net. See Google's pricing page for current prices.

**Attribution:** Google's policy requires the Google Maps logo next to Places data shown without a Google map, so the official logo (`icons/google-maps-*.svg`, from Google's attribution assets) sits under each list of Google results and suggestions. It is left out on demo data.

## Deploy to GitHub Pages

The workflow in `.github/workflows/pages.yml` runs the tests and deploys on every push to `main`.
Turn it on once under **Settings → Pages → Build and deployment → Source: GitHub Actions**.

GitHub Pages lets browsers keep files for 10 minutes, so a phone could load a new page with the previous deploy's stylesheet and scripts. To stop that, each deploy gives the stylesheet and scripts their own addresses (`styles.css?v=<commit>`, see `scripts/stamp-version.mjs`), and the service worker always checks the page itself with the server.

## How it's built

| Element | Where | What it does |
|---|---|---|
| Page and views | `index.html`, `styles.css` | Mobile-first single page: criteria, cuisine list, cuisine detail, duel, pick, ballot, vote result. Light and dark theme. See *Design* below. |
| Config | `config.js` | Public runtime config (the restricted API key). |
| Place picker | `src/locations.js` | Suggestions while typing (Autocomplete (New)) and the chosen place's position (Place Details (New)), with a session token. Demo mode uses a built-in list of neighbourhoods. The chosen place lasts until the app is closed (sessionStorage), so a fresh start searches where you are. |
| Places provider | `src/places.js` | Calls Places API (New) Text Search over REST. Google filters by open-now and minimum rating, and pages through up to 60 results. Leaves out non-food places (hotels, landmarks) and normalizes results. Also contains the demo-data provider. |
| Cuisine logic | `src/cuisine.js` | Maps Google place types to cuisines, filters by your criteria, ranks places by review-weighted rating, groups and sorts cuisines, makes weighted random picks. Pure functions, unit-tested. |
| Vote logic | `src/vote.js` | Group vote: what a tap does to a ballot, vetoes, adding up ballots, random tie-break. Pure functions, unit-tested. |
| Pen marks | `src/marks.js`, `src/prng.js` | Generates the hand-drawn strokes as SVG paths: loops fitted round a word, strikes, ticks, tally strokes. Seeded, so the same word always gets the same loop. Pure functions, unit-tested. |
| Typefaces | `fonts/` | Caprasimo and Archivo, hosted with the site (no requests to Google Fonts, and they work offline). Both are under the SIL Open Font License; the licence texts are in the folder. |
| Installable app | `manifest.webmanifest`, `sw.js`, `icons/` | Lets you add the site to a phone's home screen. The service worker checks the page with the server on every load, so a new deploy shows up straight away and never mixes with the previous one, and the app still opens offline. |
| App controller | `src/app.js` | Geolocation, the place picker, scan flow, rendering, drawing pen marks, the group vote, the "this or that" duel and Surprise me. Saves your criteria in localStorage. |
| Tests | `tests/` | `node:test` unit tests for the cuisine, vote, pen-mark and place-picker logic. |
| CI/CD | `.github/workflows/pages.yml` | Runs the tests, then publishes to GitHub Pages. |

### Design

The app is styled as a menu printed on pink butcher paper and marked up in red pen.

- **Two inks.** `--ink` (forest green) is everything printed: type, rules, buttons. `--pen` (vermilion) is everything a person marks: ticks, the loop round a favourite, the strike through a veto, tally strokes, the slider thumb. In dark mode the paper turns forest green and the ink pink.
- **Two typefaces.** Caprasimo for names and headlines. Archivo for everything else, set narrow and in capitals for the small print.
- **Lists, not cards.** Cuisines and places are ruled, numbered lists. A place's rating sits at the end of a dotted leader, like a price on a menu.
- **Pen marks are generated, not images.** A loop is drawn to fit the word it goes round and animates as a stroke; it is redrawn when the layout changes. With "reduce motion" on, marks appear without animation.

All colours and sizes are tokens at the top of `styles.css`.

### Possible next steps

- A map view of results (would need the Maps JavaScript API again).
- More filters: price level, walking time, "open for at least another hour", dietary options.
- Voting from everyone's own phone through a shared link (needs a small backend).
- A small serverless proxy (for example a Cloudflare Worker) if you'd rather keep the key off the client.
