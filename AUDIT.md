# QuickDeal Pro 6.1.1 — audit and improvements

Result: 57 engine tests and 30 browser tests pass (Chrome with iPhone emulation). Safari/WebKit and a real iPhone were not available.

Audit of version 6.1.0 on three axes (functionality, usefulness, design), done with the design-critique and accessibility-review plugins, an independent code-review agent (pr-review-toolkit), automated contrast and labelling scans, and the engine and browser test suites. Each finding lists what was done in 6.1.1.

## 1. Design

| Finding | Severity | 6.1.1 |
|---|---|---|
| The answer (REF price) was below the fold on a 390 × 844 iPhone: the user had to scroll after every price change. | 🔴 | **Bottom dock**: Landed · REF · Margin always visible on every tab and updated live while typing (also from the Costs and Loading tabs). It hides itself while the result card is on screen; tapping it jumps to the result. |
| Four results of equal size: no clear hierarchy, the REF price did not stand out. | 🟡 | **REF price is the hero** (large, emerald card); landed, profit and margin follow as three secondary figures. |
| Header took ~140 px; tabs at the top, far from the thumb. | 🟡 | Compact header (~60 px); **tab bar moved to the bottom** (native iOS pattern, safe-area aware). |
| Three controls for one value (margin input + slider + quick buttons). | 🟢 | Slider removed; exact input + 5/8/10/15 buttons remain. |
| Two permanent warnings on the demo quote pushed content down. | 🟢 | Warnings collapse into one line ("⚠ 2 avisos · revisar antes de cerrar") that expands. |
| No disclosure arrow on collapsible sections. | 🟢 | Chevron on every section. |

## 2. Accessibility (WCAG 2.1 AA)

| Finding | Criterion | 6.1.1 |
|---|---|---|
| Emerald #158A70 text on white = 4.28 : 1, on mint tint = 3.69 : 1 (buttons, REF price, active tab, links). | 1.4.3 | Text and primary buttons use #11765F (5.55 : 1 on white, 4.79 : 1 on tint). #158A70 kept as brand colour for graphics. |
| All inputs, selects and buttons have names; dialogs are modal with focus; touch targets ≥ 36–44 px; no overflow at 320 px. | 1.3.1, 2.5.5, 1.4.10 | Verified by scan and browser tests. |
| Not verified with real VoiceOver. | 4.1.2 | Pending a device test. |

## 3. Usefulness (procurement manager on a call with an exporter)

| Need | 6.1.1 |
|---|---|
| "Can you do 240 or 260 per pallet?" | **Compare loading presets**: same quote, each saved preset side by side (boxes, landed, REF). |
| Comparing offers from several exporters during the day. | **Save quote** on the device (max. 30) with reopen and delete. Not a CRM: no contacts, no pipeline. |
| Sending the result to a colleague or exporter by WhatsApp/mail. | **Share** (iPhone share sheet) next to Copy. |
| FX typed the wrong way round (EUR per USD vs USD per EUR). | Live inverse check under the rate: "≈ 1 EUR = 1,1111 USD". |

## 4. Functionality (independent code review, every item reproduced before fixing)

| # | Finding | Severity | 6.1.1 |
|---|---|---|---|
| 1 | Picking a preset after editing the loading crashed ("ask is not a function"); the preset was never applied. | 🔴 | Fixed; presets now applied through the tested `E.applyLoad`. Regression test added. |
| 2 | After the PWA was relaunched, switching product discarded edits without asking. | 🔴 | The unsaved-edits flag is stored with the quote. Test added. |
| 3 | Applying origin defaults in another currency, or editing the custom ISO code, kept old purchase prices (reinterpreted in the new currency). | 🔴 | Both now go through the currency-change rule: confirm, clear FX and prices. Code applied on commit. Test added. |
| 4 | Origins named "constructor" / "__proto__" broke route defaults and imports. | 🟡 | Own-key lookups, such names rejected and dropped on import. Test added. |
| 5 | Unreadable stored data (e.g. from a newer version) was replaced by demo data silently. | 🟡 | Notice with "View original data", a copy is kept, and nothing is overwritten if that copy fails. Test added. |
| 6 | Focus jumped to the other copy of a duplicated field after a re-render. | 🟡 | Focus restored to the same copy. |
| 7 | CPT/CIP/DAP/DPU with post-border carriage in the price could add inland transport twice. | 🟡 | Not auto-suggested when post-border carriage > 0 (manual override still possible). Test added. |
| 8 | A quick-margin button cleared the first article's own margin. | 🟢 | Override kept, with a notice. |
| 9 | "Draft" badge after retyping the same number. | 🟢 | Values compared numerically. Test added. |
| 10 | Two formats with the same kg could lose rows when switching preset. | 🟢 | Fixed by `applyLoad`. Test added. |
| 11 | Service worker could pre-cache a stale page and hang on weak connections. | 🟢 | Pre-cache bypasses HTTP cache; 3.5 s timeout falls back to the cached app. |
| 12 | Import accepted duplicate ids. | 🟢 | Duplicate format ids rejected; preset/saved ids regenerated. Test added. |
| 13 | One blank extra article blocked Copy, Share and the FCL total. | 🟢 | Blank articles are ignored. Test added. |

A second pass of the same reviewer confirmed all 13 fixes and found 4 smaller follow-ups, also fixed and tested: saving resumed after an explicit reset/restore when stored data was unreadable; data from a newer version is never overwritten (read-only until reset or restore); the currency controls re-render after a custom code is applied; a fresh page that arrives after the offline timeout is still cached; an article with only a size label still counts as a separate article.

Checked and correct: demo figures, reverse price with duty/loss/deduction/kg units, Incoterm inclusion (CIF, DAP, DDP), allocation totals, no XSS paths, no dialog race in practice.
