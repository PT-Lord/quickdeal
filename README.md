# QuickDeal Pro 6.1.1

Fresh-produce procurement calculator for fast conversations with exporters. Type the supplier price and see landed cost per box and the required selling price in seconds; or work backwards from a known selling price to the maximum purchase price. Installable on iPhone as a web app (PWA). No framework, no backend, no account, no market data.

## Run locally

```sh
node tests/engine.test.js          # 57 calculation tests, no dependencies
python3 -m http.server 8080        # then open http://localhost:8080
node tests/browser.test.js         # 30 browser tests (needs the `playwright` package and Chrome/Chromium)
```

`tests/browser.test.js` uses Chrome at `/usr/bin/google-chrome` when present, or the one in `CHROME_PATH`. It also tries WebKit if Playwright's WebKit is installed (`npx playwright install webkit`). Screenshots are written to `tests/screenshots/`.

## Deploy (static HTTPS hosting)

Publish these files from the project root (tests are optional):

`index.html, app.js, engine.js, style.css, sw.js, manifest.webmanifest, icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png`

- **Netlify Drop**: open app.netlify.com/drop and drag the folder. You get an `https://…netlify.app` URL.
- **Cloudflare Pages**: Workers & Pages → Create → Pages → Upload assets → drag the folder.
- **Vercel**: `npx vercel deploy --prod` from this folder (static, no build command).

When you release a new version, change the version in `engine.js` and `sw.js` (VERSION) (VERSION) and in the `?v=` query strings of `index.html` so phones load the new app shell together.

## Install on iPhone

1. Open the HTTPS URL in **Safari**.
2. Share → **Add to Home Screen** (turn on "Open as Web App" if shown).
3. Open it once with a connection. After that it opens offline (airplane mode test).
4. Data stays on that phone, in that browser. Use **Ajustes → Copia de seguridad** to export a JSON backup before changing phone or URL.

A native Home Screen widget would be a separate SwiftUI/WidgetKit app; it is not part of this PWA, and iOS widgets cannot hold input forms.

## Files

- `engine.js` — pure calculation engine (UMD): loading, Incoterm cost suggestions, allocation, customs value, duties, landed cost, REF and break-even prices, reverse price, consolidation, ISO weeks, schedule, schema migration and backup validation.
- `app.js` — interface: Quote, Loading, Costs, Settings; ES/EN; drafts vs saved defaults; presets; backup/restore; in-page confirm dialogs.
- `style.css` — Pro 6 look (navy petrol #112E38, emerald #158A70, mint #69DAB0), light/dark, safe areas, 44 px targets.
- `sw.js` — versioned offline app shell (network first, cache fallback).
- `tests/` — engine and browser tests; `fixtures/legacy-engine-6.0.js` is the original 6.0 engine, used to test data migration.
- `TEST_REPORT.md` — actual results of the last run.
- `AUDIT.md` — functionality, usefulness and design audit with what was changed.

## New in 6.1.1 (after the audit — see `AUDIT.md`)

- Bottom dock with the live answer (Landed · REF · Margin) on every tab, bottom tab bar, compact header, REF price as the hero.
- Compare loading presets (240 / 252 / 260…) for the same quote; save up to 30 quotes on the device; Share via the iPhone share sheet; FX inverse check.
- WCAG contrast fix for emerald text; collapsed warnings; 13 + 4 code-review bugs fixed with regression tests.

## What changed from Pro 6.0

- **Calculations**: insurance is no longer added under DAP/DPU/DDP; "other pre-border" follows freight; post-border transport is required (blank ≠ 0) for CPT/CIP/DAP/DPU; break-even price; weighted average *sale* per format for an actual consolidated profit (otherwise clearly labelled projection); reverse price returns no value (with a warning) when impossible; invalid row margins and prices are reported.
- **No invented data**: non-demo products start with blank costs, duties and loading (nothing is a confirmed zero until you confirm it). Mango demo duty 0 % is flagged "unverified" until it has a verification date. Transit days are no longer pre-filled.
- **Entry-price products** (grapes, mandarins, lemons, oranges) are flagged to require a verified TARIC figure.
- **Inputs**: decimal comma accepted (Spanish iPhone keypad); duplicated fields stay in sync; a tap on a button right after typing is not lost (text fields never re-render the page).
- **Safety of edits**: switching product, preset or currency asks before discarding edits; currency change clears FX and purchase prices so amounts are never reinterpreted; changing origin clears duties for re-verification; changing a duty clears its verification date; quote edits never touch master data until "Save defaults".
- **Drafts vs defaults** badge; defaults per product and optionally per origin.
- **Presets**: rename, duplicate, set default (★), update keeps its name, "modified" marker.
- **Loading**: editable nominal pallet limit; ISO packing week input (e.g. W03/2027); year rollover.
- **Full ES/EN** including seed product/cost names, warnings, units and accessibility labels.
- **Storage**: schema v2 with migration of 6.0 data, strict backup validation and sanitising, corrupt local data kept aside, private-mode warning, JSON copy as an export alternative.
- **PWA**: versioned cache, update notice, 180 px apple-touch-icon, manifest lang/description.

## Assumptions and limits

- All freight, cost, duty and FX values in the demo are **illustrative**, not market data. There are no live rates.
- Incoterm inclusion is a **suggested starting point**, not a legal determination; every cost can be forced on or off.
- Customs value is simplified (goods net of discount + pre-border costs − documented post-border transport). Not a customs determination. EU VAT is treated as recoverable and excluded.
- Weight warning at 25 t net is a nominal reference; the pallet map is illustrative, not a stowage plan.
- Cost "templates" are implemented as product defaults and origin (route) defaults.
- Data is local to one browser on one device; no sync, no analytics, nothing is sent anywhere.
- Not tested on a real iPhone or in Safari/WebKit (WebKit was not available in the build environment). See `TEST_REPORT.md`.
