# QuickDeal Pro 6.1.1 — test report

Run on 2026-12-15 in a Linux build environment: Node 22, Playwright 1.63 driving Google Chrome with iPhone 13 emulation (390×844, touch, mobile). WebKit/Safari was **not available** and was skipped. **No real iPhone test has been done.**

Commands: `node tests/engine.test.js` and `node tests/browser.test.js`.

```
PASS  Demo: 5544 boxes × 4 kg = 22176 kg, 22 pallets
PASS  Demo: purchase €19404 + extras €9300 = landed FCL €28704
PASS  Demo: landed/box €5.177489… (unrounded) and REF €5.76 at 10% (rounded up)
PASS  Reverse: sale €5.76 → maximum buy €3.50 at 10% (rounded down)
PASS  Reverse result is a real maximum: +€0.01 breaks the margin
PASS  Alternatives 240 and 260 boxes/pallet
PASS  CIF excludes origin charges, ocean freight and insurance
PASS  FOB excludes origin charges only
PASS  DDP excludes duties, release, inland transport and pre-border costs
PASS  Manual override: force freight on under CIF, force storage off
PASS  Post-border transport for DAP is required and reduces customs value
PASS  USD with illustrative manual FX 0.90 EUR per USD
PASS  BRL with illustrative manual FX 0.17 EUR per BRL
PASS  Unknown FX gives no price
PASS  Invalid currency code is rejected; extensible ISO code accepted
PASS  Duty 0% vs 4% ad valorem on customs value (goods + pre-border)
PASS  Specific duty €/FCL allocated by weight
PASS  Unknown duty gives no price (blank is not zero)
PASS  Duty without verification date is flagged; entry-price products are flagged
PASS  2% loss and 8% sales deduction
PASS  Loss: consolidated FCL cost is unchanged, cost per sellable box rises
PASS  €/kg purchase equals €/box purchase
PASS  €/kg sale price and reverse from €/kg sale
PASS  Impossible reverse even at zero purchase → warning, no negative buy
PASS  Per-article margin override
PASS  Mixed 4 kg / 10 kg: 22 pallets, 3600 boxes, 21600 kg
PASS  Cost allocation sums exactly to the actual expense
PASS  Direct total boxes needs no per-calibre quantities
PASS  Per-pallet cost without pallet count is an error
PASS  Pallet limit is editable and only warns
PASS  Several calibre prices without weighted average: no consolidated total
PASS  Weighted average purchase gives consolidated landed and a target projection
PASS  Weighted average sale gives an actual consolidated profit
PASS  Negative, NaN, empty and non-integer inputs are invalid
PASS  Extreme values stay finite
PASS  Decimal comma is accepted
PASS  Non-demo products start without invented costs, loading or duties
PASS  Limes presets 252/240 × 22 at 4.5 kg
PASS  Draft vs saved defaults detection
PASS  ISO weeks and year rollover
PASS  ISO week parsing
PASS  Schedule across the year end, with clearance days
PASS  Schedule flags inverted ranges and bad week text
PASS  Seed survives a JSON round trip through migrate()
PASS  Legacy Pro 6.0 data migrates (units, names, icons)
PASS  Malformed backups are rejected
PASS  Imported values are sanitised (no objects or scripts in numbers)
PASS  Compare presets: 240 / 252 / 260 for the same quote
PASS  applyLoad keeps article rows of formats with the same kg
PASS  Saved quotes survive migrate(); orphans are dropped, not the backup
PASS  CPT/CIP/DAP with documented post-border carriage: inland transport not auto-added twice
PASS  Draft check compares values, not text ("10" equals 10)
PASS  Prototype-like origin names cannot poison routes or units
PASS  Duplicate format ids in an import are rejected
PASS  A blank extra article does not block the container total
PASS  Unsaved-edits flag survives a reload (migrate keeps it)
PASS  An article with only a size label still needs a weighted average

57 passed, 0 failed

PASS  chromium: loads with no errors and shows the demo REF €5.76
PASS  chromium: typing a price updates the result instantly (no stale value)
PASS  chromium: tapping a button right after typing works
PASS  chromium: reverse price — sale €5.76 gives max €3.50
PASS  chromium: duplicate inputs stay in sync
PASS  chromium: decimal comma is accepted
PASS  chromium: ES/EN switch translates UI, seed labels and accessibility labels
PASS  chromium: currency switch clears FX and prices, then recalculates
PASS  chromium: cancelling a currency switch keeps the prices
PASS  chromium: switching product with unsaved edits asks first
PASS  chromium: edits persist across reload; defaults change only when saved
PASS  chromium: loading — mixed formats, presets and pallet limit
PASS  chromium: dates — ISO week and year rollover in the timeline
PASS  chromium: costs — Incoterm toggles, manual override and blank ≠ 0
PASS  chromium: changing the origin clears duties for re-verification
PASS  chromium: backup export, restore, and corrupt backup rejected
PASS  chromium: storage failure (private mode) shows a warning and the app still works
PASS  chromium: keyboard navigation reaches tabs and controls
PASS  chromium: bottom dock shows the live answer on other tabs and opens the result
PASS  chromium: save a quote, change it, reopen the saved one
PASS  chromium: compare presets and copy/share the quote text
PASS  chromium: choosing a preset after editing the loading asks, then applies it
PASS  chromium: unsaved edits are still protected after a reload
PASS  chromium: custom currency code is applied on commit and clears FX and prices
PASS  chromium: unreadable stored data is not silently overwritten
PASS  chromium: no horizontal overflow at 320px on all tabs (light and dark)
PASS  chromium: no horizontal overflow at 375px on all tabs (light and dark)
PASS  chromium: no horizontal overflow at 390px on all tabs (light and dark)
PASS  chromium: no horizontal overflow at 430px on all tabs (light and dark)
PASS  chromium: offline reload after first online load (service worker)
SKIP  webkit: browser not available (browserType.launch: Executable doesn't exist at /opt/pw-browsers/webkit-2359/pw_run.sh)
30 passed, 0 failed, 1 skipped
```

## Not verified

- Safari / WebKit rendering and iOS input behaviour (decimal keypad, date pickers, Add to Home Screen, standalone mode, offline on device).
- VoiceOver: labels, roles and live regions are in place, but no screen-reader session was run.
- Deployment to a public HTTPS host (none was done from this environment).
- Any freight, duty or FX figure: all demo values are illustrative.

## Code review

An independent review agent (pr-review-toolkit) found 13 issues in 6.1.0 and 4 follow-ups; all were reproduced, fixed and covered by tests. Details in `AUDIT.md`.

## Fixed defects found during the first review

- Typing in Origin cleared the duty on every keystroke; now duties are cleared once, when the origin is committed.
- Editing a duty erased its source note; now only the verification date is cleared.
- Updating a preset without a name overwrote its name with an automatic one.
- Type=number fields rejected the decimal comma of a Spanish iPhone keypad.
- Currency switch kept the old purchase prices (reinterpreted in the new currency).
- Switching product or preset silently discarded edits.
- Insurance was added under DAP/DPU/DDP; post-border transport blank was not required.
- Header and labels partly English in Spanish mode; seed names never translated.
- Native confirm/prompt dialogs replaced with in-page dialogs (they are blocked in some embedded web views).
