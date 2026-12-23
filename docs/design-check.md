⚠️ DEGRADED: single-context (the two separate reviewers of impeccable were not started, because the owner had not asked for agents; the review from pictures was written before the detector ran)

# Design check of the web app, 23 Dec 2026

Four skills looked at the finished pages, one after the other: impeccable, hallmark, break-ui, mobile-native. One round each.
Pages: Order in all its states, Browse, Group (host and friend), Orders, Profile, Log in, Sign up, unknown address, error page.
Pictures at 1536 x 775, 390 x 844 and 844 x 390.

## 1. impeccable

Scores are a judgement of one reviewer who also built the pages. Read them as such.

| Heuristic (0 to 4) | Before | After | Why not more |
|---|---|---|---|
| Status is visible | 3 | 4 | |
| Words of the user's world | 3 | 3 | "Take it anyway" and "Ask me again above" need a first use |
| Control and way back | 3 | 3 | an old chat does not come back after a reload |
| Consistency | 2 | 4 | |
| Prevents mistakes | 4 | 4 | |
| Recognise, not remember | 3 | 3 | on a flat phone the navigation has icons only |
| Speed for regulars | 3 | 3 | no shortcuts, "Again" and "your usual" instead |
| Only what is needed | 2 | 3 | the bill holds many facts, on purpose |
| Help out of errors | 3 | 4 | |
| Help and explanation | 2 | 2 | no help page |
| **Sum** | **28 of 40** | **33 of 40** | |

| Audit (0 to 4) | After | How it was checked |
|---|---|---|
| Access | 3 | keyboard and reduced motion by test, contrast measured, no screen reader used |
| Speed | 3 | see section 5; no trace on a slow phone |
| Every window shape | 4 | 13 window sizes by test |
| Colours as tokens | 4 | no colour value outside tokens.css |
| Signs of a machine-made page | 4 | detector: 0 in the source |
| **Sum** | **18 of 20** | |

Detector: 0 findings in the source. On the pages three notes (two single words on a last line, a text under the sheet on a phone), fixed.
`measure align`: 0 findings on Order and Log in at 1440.

| Found | Done |
|---|---|
| Orders, Profile and joining a group stood in two tiny panes on a phone | one long page there |
| Half of the window was empty on Group, Orders and Profile | host: the menu of the kitchen. No orders: dishes for this hour. One big Genie instead of a small one elsewhere |
| No sign of the cart on other pages | a count beside Order |
| Empty stage when a bill came without a conversation; empty sheet after an ended login | Genie and one sentence; a sentence that nothing was ordered |
| Cut or cramped: account label, answers on phones, filter row, order number, dish name on a flat phone, placeholder | own rows, wrapping, shorter words |
| Rows of cards and chips ended in a hard cut | they fade; with room the chips and cities wrap |
| The language list had no arrow, form buttons stood far from their fields | fixed |
| A cancelled order showed five empty steps; "(Friend 1)" stood in the list; the kitchen stood there twice | removed |
| Parts, letters and a dot moved when a page opened | nothing moves by itself now |
| Colour values stood in several files | all in tokens.css |
| The notice "nothing fits" covered Genie's head, its button was cut on a flat phone | smaller figure there |
| On a flat phone a bill by person shows one line at a time | **stays**: total, five checks and yes must stand there, so only the lines scroll |

## 2. hallmark, as the last check

Checker `sloplint` with its browser part on Order, Browse, Group, Orders, Profile, Log in and Sign up: **0 FAIL, 0 REFLEX, 0 WARN** on each.
A new visitor opened them, so the last four of the app pages showed their start with a city. No theme was picked, no layout changed.

It began with 17 FAIL. Fixed: pure white and black (now warm tokens), colours in masks and shadows, a disabled button that was only
paler, `overflow: hidden` on the page, edges of fields under 3 to 1, cities hidden behind a sideways row, fields 64 high.

- Stamp and list of files: `app.css` stands beside `layout.tsx` and imports the twelve style files. The checker does not follow
  style imports in a tsx file, so it could not see the page rules before.
- Waived, 80 "drawn illustration": Genie is the face of the product, wanted by the owner (D121).
- Dismissed, 40 "contrast on body": the script mixes the values of paper and night. Measured in the browser: 17.3 to 1, and no text
  on the start page is under 4.5.
- Dismissed, 41 "no text colour on a chosen card": the colour comes from `.card`. Answered, F3: `.big` balances its lines.
- Its fresh-context review was not run, for the same reason as above.

## 3. break-ui

The toggle of the skill was left out: sample data must not be in the app. The worst case stays as a test, `tests/ui/worst.spec.ts`:
25 dishes with 20 of each, ten friends with names of up to 40 letters in five scripts, 50 orders, an address of 200 letters, a long
mail address; six window sizes, one of them a laptop at 200 % zoom.

| Severity | What broke | Fix |
|---|---|---|
| Broken | Genie stood on top of a long answer | the figure gives way from 200 letters on |
| Broken | the menu of an open group failed without a word | a message and "Try again" |
| Ugly | "₹160740 is over your ₹500 budget" | ₹1,60,740 |
| Ugly | an order row listed all 25 dishes | two lines, the whole list stands in the order |
| Ugly | the count 500 left its badge; a long address stood in a narrow column | "99+"; a row of its own |
| Fragile | a long name in the navigation ends in "…" | **stays**: the profile shows the whole address of mail |

Held: total, five checks and yes at all six sizes, names in all scripts, 50 rows, 8 lines of a message.

## 4. mobile-native

Was right already: `dvh`, room for the notch, hover only with a mouse, text of 16 px in fields, zoom allowed, the keyboard makes the page smaller.
Added: no selection by a long press on controls, no grey flash on links, no bounce of the page, names for the return key.
**Only a real phone shows** the notch, the keyboard, the feel of a tap and the microphone. That was not tested.

## 5. Speed

One visit without cache on the built app, slowed to a phone: 4 times slower processor, 1.6 Mbit/s, 150 ms. The server ran on the
same computer, so the live link will be slower.

| Page | Loaded | Largest part visible | Jumps (good is under 0.1) |
|---|---|---|---|
| Order | 512 kB | 0.8 s | 0.07 |
| Browse | 498 kB | 2.8 s (good is 2.5) | 0.04 |
| Log in | 510 kB | 0.8 s | 0.00 |

Browse waits for the list of kitchens. **Stays** for now: the page shows its place holders before that.

Questions skipped: which of these points matter most to the owner. The order said not to stop.
