# Design foundation

What four good products do with size, space and one action, and what of it fits Twiggy Genie. We learn structure and
proportion. We copy no logo, font, text, picture or brand colour.

## How this was measured

- Live pages on 23 Dec 2026 with `playwright-cli` at 1440 x 900 and 390 x 844, sizes read from the computed styles:
  airbnb.co.in (home, and the search for Bengaluru), stripe.com/in (home, pricing), wise.com (home, India send-money).
- `design-md/uber`, `airbnb`, `stripe` and `wise` of github.com/VoltAgent/awesome-design-md, read in full. These are notes of
  other people about the brands. Where a number comes only from there, it is marked (file).
- ubereats.com answered with a security check at both widths. It was skipped, so **every Uber number is (file)** and
  describes uber.com, not the food pages.

## Uber (file only)

| Part | Size |
|---|---|
| Text | body 16/24, small 14/20, lead 18/24. Headings 52, 36, 32, 24, 20, all weight 700 |
| Buttons | 44 high; the one in the order form 56 high, label 18 |
| Inputs | grey field, 16 text, 16 padding, about 56 high |
| Space | 8, 12, 16, 24, 32. Card padding 24, form 16 |
| Width | content 1200, order form up to 490 |

- **One action:** black is the only loud thing. One black button in each view; the form stacks its fields and ends in it.
- **Fits us:** strong black type on white, a form that reads top to bottom, 56 for the last button. → direction A.
- **Does not fit:** black bands and drawings between them. We have one task, not a tour.

## Airbnb

| Part | 1440 | 390 |
|---|---|---|
| Text | cards 15, small 14, heading of a section 22/26, heading in a dialog 26/30 | the same |
| Search | bar with 48 high fields and one round 48 button | one 56 high pill, 327 wide |
| Buttons | 40 in the header, 48 in dialogs, filters 34 with 12 text | 40 round |
| Space | side margin 48, gap between cards 24, header 96 (152 with filters) | side margin 24 |
| Width | uses 1329 of 1425; five cards of 247 in a row | one column |

- **One action:** on a listing, a card at the right (about a third of the width, file) holds price, choices and one full
  button, and stays in view while the left side scrolls. On a phone it becomes a bar at the bottom.
- **Fits us:** this is exactly our bill and our yes. Wide use of the page, white, soft cards, few lines in a card. → B.
- **Does not fit:** 12 px filters and 11 px badges, below our limit. Its cards live from photos, and we have none.

## Stripe

| Part | 1440 | 390 |
|---|---|---|
| Text | body 16 and 18, side facts 14, headings 32/35, 48/55, 56/58, all light | headings 22 and 34 |
| Buttons | 40 in the header, 48 on the page, label 16, padding 24, radius 4 | 44, full width |
| Input | 46 high, 16 text, radius 4 | |
| Space | card padding 40, gap between cards 16, header 76 | side margin 16 |
| Width | 1232 inside visible hairlines | 358 |

- **One action:** one filled button beside one outlined button. On the pricing page the words stand left, the numbers
  stand in an own column 400 wide, always at the same x.
- **Fits us:** hairlines instead of boxes, numbers in fixed columns with figures of equal width, small radius. → C.
- **Does not fit:** the gradient, and 8 to 11 px text inside its product pictures.

## Wise

| Part | 1440 | 390 |
|---|---|---|
| Text | body 16 and 18, headings 45, 58 and 103 | body 17, headings 41 and 51 |
| Buttons | 48, full width inside the card, label 16 to 18 | 48, 358 wide |
| Amount | 52 in the input, label 14 above it | 34 and 52 |
| Card | 550 wide, padding 28, facts in rows of 48 with label above value | full width |
| Width | 1252 | 358 |

- **One action:** the calculator is the page. Amount, arrival, fees, then one button. The reasons stand left, quiet.
- **Fits us:** the amount is the largest thing on the card, arrival and conditions stand directly above the button, and the
  words around it answer "what does it cost, when does it come". → all three, most of all C.
- **Does not fit:** headings of 103 in capitals. Loud, and close to what the owner just refused.

## What all four share

1. Reading text is 16 or more. Only labels are 14.
2. A normal control is 48, the one that decides is 48 to 56 and as wide as its card.
3. Content takes 1200 to 1330 of 1440. Nobody centres a 700 px island.
4. A heading is at least 1.4 times the text below it.
5. One filled colour on each screen. Everything else is ink, grey and hairlines.
6. On a phone the deciding action sits at the bottom, full width.

## Our foundation

In code: `src/app/(web)/(lab)/foundation.css` (tokens) and `src/components/ui` (parts).

| Token | Value |
|---|---|
| Text | 14 labels, 16 body, 18, 20, 24, 32, 40, 56, 72. There is no smaller class than 14. Anek is drawn smaller, so B uses 15 and 17 for the first two |
| Controls | input and button 48, the main action 56, touch target never under 48 |
| Space | 8, 16, 24, 32, 48, 64. A half step of 4 only inside a control |
| Width | up to 1376 at 1440 (32 at each side), 24 at 768, 16 on a phone |
| Motion | 150 press and hover, 160 for each rule that takes dishes out, 220 a change, 250 the total, 400 the bill. Transform, opacity and clip-path only |
| Colour | white or neutral grey, one ink, one accent. Green, amber and red only for status |
| Food marks | green dot for veg, brown dot for egg, red triangle for non-veg, as on Indian packs |

The accents keep away from the food marks (green, red) and from the big Indian food and grocery apps (orange, red, yellow,
purple).

| | A Express | B Table | C Ledger |
|---|---|---|---|
| Learns from | Uber | Airbnb | Stripe and Wise |
| Type | Archivo, 800 for headings | Anek Latin, 600 | IBM Plex Sans, 600, figures of equal width |
| Accent | cobalt | petrol | navy blue |
| Radius | 8 | 16 | 4 |
| Density | few, large things | generous | exact, most facts at once |
| Rules at work | one very large number that shrinks | a list, one rule after another | a table with a bar for what is left |
| Bill | rail at the right | card at the right | the middle of the page, conversation at its left |

Hindi and Telugu text falls back to Anek Devanagari and Anek Telugu in all three.

## Critique of the three screens, 23 Dec

By the rules of the skill impeccable, in one context: its two separate reviewers were not started, because the owner had not
asked for agents. Its detector found nothing in the source and on the three home pages; a bad test page proved that it works.

| Found | In | Fixed |
|---|---|---|
| The yes button lay below the edge at 1024 x 768 after the first message | A, B | the page goes to the top of the answer |
| Text ran into the yes button without an edge | A, B | a line above the pinned button |
| The reply box was out of view on a phone | A, C | A: on top of the yes button. C: directly below the bill |
| The user's own sentence was the loudest text | A | medium weight |
| Text looked smaller than in A and C at the same size | B | 15 and 17 instead of 14 and 16 |
| The large price did not say that it is the total | B | "in total" |
| A dish name took four lines at 360, the order status five bars | C | name on its own line, one bar in five parts |
| Genie's old sentence stayed after a change by hand, a yes or a cancel | all | a sentence that fits the state |
| Texts for the model reached the page ("replace_cart", "call place_order") | all | own words in the lab. The server texts are unchanged |
| The total showed its new value for one frame and then counted up to it | all | it starts from the old value |
| "Hold on" at the second question took the bill away | all | a new bill comes at once |
| A locked quantity button looked usable | all | muted while Genie answers |
