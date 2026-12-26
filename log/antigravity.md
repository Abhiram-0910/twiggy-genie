# Antigravity, web app: what each file does

For each file: what it does in two plain sentences, why this way, what broke, one question an interviewer could ask.

No package or contract changes were needed in this round.

## Styles and layout

**src/app/(web)/globals.css**
- Defines the OKLCH colour tokens, font variables, spacing tokens, focus rings, reduced-motion overrides, and button/card/sheet classes. Keeps every colour, radius, and transition in one place without pure black, pure white, or default Tailwind swatches.
- Why: wrapping component classes in `@layer components` ensures Tailwind responsive utilities (`md:hidden`, `w-full`) keep working on top of them.
- Broke: `.btn-quiet` at top level initially overrode `md:hidden` on the mobile menu button at 1440px, leaving both the desktop nav and mobile Menu button visible. Putting component classes inside `@layer components` fixed it.
- Question: why use `overflow-x: clip` instead of `overflow-x: hidden` on `html` and `body`? `hidden` creates a scroll container that breaks `position: sticky` on the desktop cart sidebar.

**src/app/(web)/layout.tsx**
- Loads `Hepta Slab`, `Hanken Grotesk`, and `IBM Plex Mono` via `next/font/google`, attaches their CSS variables to `<html>`, and wraps pages with the skip link, header, and footer.
- Why: `next/font/google` self-hosts the font files at build time so no runtime request violates the strict `default-src 'self'` CSP header.
- Broke: inside an offline sandbox `next build` failed to fetch Google Fonts with HTTP 403; running `next build` once with network access caches the font assets into `.next`.
- Question: why load only weights 400 and 600 instead of every weight? Limiting font weights keeps page weight low and preserves clear hierarchy between display heads and body copy.

## Pages

**src/app/(web)/page.tsx, src/components/GuestStartButton.tsx**
- Renders the landing page with one primary `"Try as guest"` button, a five-step receipt contract diagram, and the supported cities, diets, and labelled allergens. Clicking `"Try as guest"` posts defaults to `/api/eval/token`, saves the bearer token, and opens `/chat`.
- Why: shows the exact code checks without embedding any sample dishes, fake prices, or invented counts in the app bundle.
- Broke: the initial two-column summary section below the fold started inside the 1440x900 hero viewport and left a thin CTA band at the bottom; giving the hero `min-h-[calc(88dvh-4rem)]` and merging the account links into the rule band fixed both.
- Question: why does `"Try as guest"` call `/api/eval/token` instead of creating a fake local profile? A real server user and token ensure guest actions hit the exact same database and guardrails as signed-up accounts.

**src/app/(web)/signup/page.tsx, src/app/(web)/login/page.tsx**
- Provide email-and-password sign-up and login forms wired to `authClient.signUp.email` and `authClient.signIn.email` from Better Auth. Both clear any prior guest token on success and route new users to `/profile` or returning users to `/chat`.
- Why: Better Auth cookies and guest bearer tokens share the same API routes, so clearing the guest token prevents stale bearer headers from masking a real login.
- Broke: running Playwright against `127.0.0.1:3002` caused Next.js dev mode to block JS chunks as cross-origin, making form submit fall back to native `GET /signup?...`. Using `localhost:3002` resolved hydration.
- Question: why redirect to `/profile` after sign-up? A new Better Auth account has no `profile` row yet, so every search or cart call would otherwise refuse with `PROFILE_MISSING`.

**src/app/(web)/profile/page.tsx, src/components/TokenManager.tsx**
- Loads and saves the user's city, diet, labelled allergens, free-word allergies, default rupee budget, and optional address coordinates via `GET`/`PUT /api/profile`. `TokenManager` creates and revokes MCP bearer tokens via `POST`/`DELETE /api/tokens`.
- Why: `PUT /api/profile` runs `parseAllergies` on the server and returns both `allergens` and `unlabelled_allergies`, so the page immediately shows which allergies the dataset cannot label.
- Broke: nothing at runtime; extracted `TokenManager` to keep both files under 200 lines.
- Question: why explain the city-middle fallback right under the latitude and longitude fields? Without coordinates, ETA is computed from the mean restaurant coordinates of the city, which the user sees again on the proof receipt.

**src/app/(web)/chat/page.tsx, src/components/lib/use-order-desk.ts**
- Pairs the order conversation and tool trace on the left with the live cart panel on desktop and a `<dialog>` bottom sheet on phone. The input is pre-filled with `"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"` and runs against the contract APIs.
- Why: separating API state into `useOrderDesk` keeps `chat/page.tsx` readable and ensures every button triggers a real request, showing honest `RefusalBanner` errors when `search.ts` is still a stub.
- Broke: mounting `CartPanel` inside both `<aside>` and the closed `<dialog>` created duplicate DOM labels; rendering the sheet's `CartPanel` only while `sheetOpen` is true fixed strict locators and screen-reader output.
- Question: what happens when a user types `"no peanuts"` in the chat input if peanuts are not saved in their profile? The parser detects it and warns them to update `/profile`, because `search_restaurants` enforces only profile-stored allergens.

**src/app/(web)/orders/page.tsx, src/app/(web)/order/page.tsx**
- Lists the user's orders from `GET /api/orders`, polls every 5 seconds while an order is active, and supports cancelling via `POST /api/orders/{id}/cancel`. `order/page.tsx` redirects `/order` to `/orders`.
- Why: `orderProgress` derives status from the clock on every request, so lightweight polling keeps simulator transitions accurate without a background worker.
- Broke: nothing broke.
- Question: why is cancelling allowed only in `PLACED` and `ACCEPTED`? The contract locks cancellation once preparation begins (`PREPARING` or later), and the button is hidden unless `order.can_cancel` is true.

## Components and client helpers

**src/components/lib/auth-client.ts, src/components/lib/api.ts, src/components/lib/parse-request.ts**
- `auth-client.ts` configures Better Auth React and stores the optional guest token in `localStorage`; `api.ts` wraps `fetch` with cookie + bearer auth and normalizes network errors into `TEMPORARY_ERROR`; `parse-request.ts` extracts deterministic `SearchInput` filters from natural-language queries.
- Why: centralizing `Result<T>` handling in `apiFetch` guarantees no page crashes on non-JSON errors and always surfaces `refusal.message` verbatim.
- Broke: nothing broke.
- Question: why strip stop words like `"order"` and `"something"` in `parseChatSearch`? Sending the full sentence as `query` would require every word to appear in the dish or restaurant name, matching zero dishes.

**src/components/SiteHeader.tsx, VegMark.tsx, RefusalBanner.tsx**
- `SiteHeader` renders responsive desktop links and an accessible mobile menu toggle with auth state. `VegMark` renders FSSAI-style Veg, Egg, and Non-veg marks alongside explicit text and Jain tags; `RefusalBanner` displays `refusal.message` verbatim with contextual actions.
- Why: pairing SVG marks with text ensures colour is never the only signal, and centralizing refusal actions keeps recovery paths (`Complete profile`, `Start fresh with this restaurant`) consistent.
- Broke: `RefusalBanner` tests using `getByRole('alert')` collided with Next.js's built-in `#__next-route-announcer__` alert element.
- Question: why does `RefusalBanner` show `refusal.message` verbatim instead of rewriting it on the client? The server owns rule wording so the UI never softens or contradicts a refusal.

**src/components/ToolStepTrace.tsx, RuleCountRow.tsx, ChatResults.tsx, DishCard.tsx**
- `ToolStepTrace` lists each API/tool call with status and arguments; `RuleCountRow` renders `SearchResult['counts']` after each rule; `ChatResults` displays restaurants, `nearest_miss` when zero dishes fit, and 25-dish menus; `DishCard` renders each dish with veg mark, price, spice, allergens, and block reason.
- Why: showing `counts` and `allowed`/`why` directly lets users see why dishes were kept or blocked instead of hiding refusals.
- Broke: an eight-rule grid at `lg:grid-cols-7` left an orphan tile on row 2, and single-dish matches in `md:grid-cols-2` left empty half-rows; changing to `sm:grid-cols-4` and adapting grid columns to `dishes.length > 1` fixed both.
- Question: why show `dish_id` on every `DishCard`? Dish names repeat up to different prices in the same restaurant, so the id is the only unambiguous key.

**src/components/ProofReceipt.tsx, ConfirmActions.tsx, CartPanel.tsx, OrderTracker.tsx**
- `ProofReceipt` renders every check (`says` and `based_on`), delivery breakdown, `not_known` warnings (fees and unlabelled allergies, never writing `"safe"`), and `second_question`; `ConfirmActions` holds `YesButton` and `SecondQuestionPrompt` for `SECOND_CONFIRMATION_NEEDED`. `CartPanel` edits quantities and optional limits; `OrderTracker` labels order tracking as a simulator and shows live progress and cancel controls.
- Why: rendering `checks` and `not_known` straight from the server receipt keeps what was verified and what the user saw identical to what `placeOrder` enforces.
- Broke: on 390px screens, right-aligned totals in `OrderTracker` and `ProofReceipt` floated awkwardly when wrapped; switching to `sm:text-right` fixed alignment.
- Question: why show a second confirmation dialog above profile budget or ₹2,000 instead of raising the limit automatically? The server refuses the first `place_order` call with `SECOND_CONFIRMATION_NEEDED` and requires a fresh `confirmation_id` from a deliberate second click.

## UI tests

**tests/ui/fixtures.ts, tests/ui/pages.spec.ts**
- `fixtures.ts` loads real rows from `data/twiggy_genie_v1/restaurants.json` and `dishes.json` (including the Bengaluru ₹300 veg no-peanut five dishes `D0618, D1815, D2114, D2421, D2707`); `pages.spec.ts` verifies all pages, Hallmark floor checks, auth/profile flows, honest `TEMPORARY_ERROR` handling, full checkout with second confirmation, mobile cart sheet, order simulator cancel, and keyboard/reduced-motion behaviour.
- Why: mocking only the routes backed by unmerged Codex domain stubs with real dataset rows proves the UI end-to-end without putting any sample data into the app itself.
- Broke: test 4 initially expected `D0618` after opening the full 25-dish menu where another allowed dish appeared first, and test 5 picked `D0032` instead of `D1815` from the five-dish result; aligning the locators fixed both.
- Question: what waits for the backend merge? `GET /api/restaurants`, `POST /api/orders/preview`, `POST /api/orders`, and `GET /api/orders` currently return `TEMPORARY_ERROR` on live search/checkout until Codex's `search.ts`, `eta.ts`, and `status.ts` are merged into `main`, and streaming chat + voice come in the next round.

## Part A: 18 findings and data/limit safety

- Fixed all 18 findings from `log/claude.md`:
  - Profile: blocked overwriting saved allergens with defaults on load error (`Retry loading profile` instead), cleared old `lat`/`lng` when changing city, and validated partial or missing-address coordinates.
  - Tokens and guest start: disabled `"Revoke all tokens"` for guest-only sessions so guests cannot lock themselves out, and added replacement confirmation in `GuestStartButton` when an active login or guest session already exists.
  - Request parser (`parse-request.ts`): extracted ETA before price so `"within 30 minutes"` cannot become `max_price: 30`, handled `"not spicy"`/`"no spicy"`/`"less spicy"` as `max_spice: 1`, added `"1,200"` comma normalization and `"less than ... rupees"` support, kept `"egg"` out of `STOP_WORDS` for `"egg fried rice"`, and added quantity/meal-time filler words like `"two"` and `"dinner"` to `STOP_WORDS`.
  - Order desk and cart (`use-order-desk.ts`, `CartPanel.tsx`, `chat/page.tsx`): cleared `placedOrder` when starting new cart actions/previews, replaced old `maxTotal`/`maxEta` when new search limits arrive, cleared stale `preview`/`secondQuestion` on limit edits or `"Hold on"`, rejected `<= 0` limits with `INVALID_INPUT`, surfaced failed cart loads with retry instead of an empty cart, and added 5s tracker polling + cancel in `/chat`.
  - Orders and auth: kept `actionRefusal` from a failed cancel across background order polling, and wrapped `login`, `signup`, and `SiteHeader` sign-out in `try/finally` so lost connections re-enable buttons with an error message.
- Home copy updated from `"before you pay"` to `"before you say yes"`.
- Added `tests/ui/findings.spec.ts` covering every data-loss and limit-loss finding; all 12 Playwright UI tests, 172 Vitest tests, lint, typecheck, and build pass.

## Part B: streaming chat and live order SSE

- Wired `/chat` to `POST /api/chat` via `useChat<GenieMessage>` and `DefaultChatTransport` (`src/components/lib/use-streaming-chat.ts`), sending only the latest message and a single conversation UUID (`crypto.randomUUID()`).
- Added `ChatMessageList.tsx` to render streamed text, `data-step` tool steps (including `step.added` and refusal codes), `data-search` counts/dishes/nearest-miss, `data-cart` live updates, `data-question` (`clarify` and `second_yes` with clickable options), `data-receipt` (`ProofReceipt`) with the `Yes` button scoped strictly to the newest unexpired receipt on the latest turn, `data-order`, all `data-error` states, and `ChatUsage` metadata.
- Added `src/components/lib/order-stream.ts` to subscribe to `GET /api/orders/{id}/stream` via `fetch` with guest/cookie auth, auto-reconnecting every 2 seconds until `DELIVERED` or `CANCELLED`.
- Kept manual search and cart controls accessible as fallback (and auto-opened on `MODEL_UNAVAILABLE` or `DAILY_LIMIT`).
- Added `tests/ui/chat-stream.spec.ts`; all 14 Playwright UI tests, 172 Vitest tests, lint, typecheck, and build pass.

## Part C: Hallmark custom redesign, mobile-native, and break-ui checks

- Redesigned with `/hallmark redesign`, custom: replaced the cream, green, and slab-serif look with a chalk-stone counter, carbon-cobalt ink, `Albert Sans`, `IBM Plex Sans`, and `IBM Plex Mono` (`src/app/(web)/globals.css`, `src/app/(web)/layout.tsx`), plus `src/app/(web)/icon.svg`.
- Styled `ProofReceipt.tsx` as an Indian restaurant bill-book slip (`bill-book` border, serial header, double-rule total, dashed uncertainty box) while keeping all content and order unchanged and keeping the surrounding cart, trace, and header quiet.
- Updated Home (`src/app/(web)/page.tsx`, `GuestStartButton.tsx`) with the real request box pre-filled with the brief's sentence so one click starts a Bengaluru guest session (no diet/allergy limits, ₹500 budget) and immediately runs the request on `/chat`.
- Rebuilt `RuleCountRow.tsx` as a proportional horizontal narrowing picture from live `SearchResult['counts']` (500, 450, 358, 291, 98, 60, 5) and aligned `tests/ui/fixtures.ts` to the 7-step rule sequence.
- Folded mobile receipt checks into `"5 of 5 checks passed"` (`<details>`), moved dish IDs into `Details` (`DishCard.tsx`, `ProofReceipt.tsx`), and placed the phone `Yes` button in the reachable bottom dock with safe-area padding and bottom clearance so nothing is covered.
- Applied `mobile-native` fixes (`viewportFit: 'cover'`, `16px` input minimum, `@media (hover: hover) and (pointer: fine)` hover gating, `touch-action: manipulation`, `overscroll-behavior: none`, `env(safe-area-inset-bottom)`) and `break-ui` wrapping/overflow guards (`min-width: 0`, `overflow-wrap: anywhere` on `.mono-id`). Verified 0 Hallmark Floor failures, 0 sideways scrolling at 390 px, keyboard navigation, and screenshots at 1440 px and 390 px.

## Additions: "before you say yes", browser console check, and favicon

- Verified `"before you pay"` is removed everywhere in `src/app/(web)` and `src/components`; Home reads `"Every diet, allergy, and rupee limit checked on a bill before you say yes."` (on the unmerged live link it still showed the pre-merge wording).
- Inspected the browser console on the live link (`https://twiggy-genie-abhiram.vercel.app/`) and on the built local server (`http://localhost:3002/`) for both `/` and `/chat` as a guest:
  - Live link showed 1 console error (`404` on `/favicon.ico`) and 0 warnings on both `/` and `/chat`.
  - Added `src/app/(web)/icon.svg` and `public/favicon.ico` (104-byte PNG-backed `.ico`) so both `<link rel="icon">` and direct `/favicon.ico` requests return `200`.
  - On the built local server (`http://localhost:3002`), `/` and `/chat` as guest (running `POST /api/eval/token`, `GET /api/profile`, `GET /api/cart`, `GET /api/auth/get-session`, and `POST /api/chat`) produced 0 console errors and 0 console warnings. Any remaining live-link difference comes from `main` not yet merging `genie-antigravity`.

## Round "extras": answer-first chat, Indian cash memo look, voice, group order, and suggestions

### Part A: answer-first chat layout, folded proofs, and empty-cart guest start (commit `720e4da`)
- Ordered each finished Genie turn as: Genie's sentence, proof bill, and `Yes` button, all visible without scrolling at `1440 x 900` and `390 x 844`.
- Folded the 5 bill checks behind one tick row (`Diet`, `Allergens`, `Open`, `Total`, `ETA` + `5 of 5 checks passed`), and folded counts (`500 dishes checked, 5 fit`), one-line tool steps, and `4 other dishes that fit` below the `Yes` button while keeping the active running step visible while Genie works.
- Updated the `Order desk` headline to display the combined rules of the current order (`Rules for this order: ...`) rather than only the stored profile, and allowed returning guests with an empty cart to start directly without the `"Replace your active session?"` prompt.
- Added `tests/ui/part-a.spec.ts` measuring element order and viewport bounding boxes at `1440 x 900` and `390 x 844`.

### Part B: Indian cash memo slip and Home real-data example bill (commit `4881613`)
- Redesigned `ProofReceipt.tsx`, `globals.css`, `layout.tsx`, and `icon.svg` using Hallmark `custom`: pale carbon-copy paper (`--color-bill`), perforated tear-off top edge (`.bill-perforation`), maroon letterpress ruled columns (`No.`, `Particulars`, `Qty`, `Rate`, `Amount`), printed serial number (`No. ...`), and carbon-indigo print ink (`--color-ink`), with no invented GSTIN, phone, stamp, or signature.
- Replaced the 5-claim card on Home (`src/app/(web)/page.tsx`) with the real cash memo built on the server from `twiggy_genie_v1` via `searchCatalog`, `deliveryPoint`, `distanceKm`, `travelMinutes`, `etaMinutes`, and `buildReceipt` for the brief's sentence, marked as an example.
- Added `tests/ui/part-b.spec.ts`.

### Part C: merged `main` (`7713dce`), voice, `/group`, suggestions, `data-rules`, and 12s stream watchdog
- Added browser-only voice input/output (`src/components/lib/use-voice.ts`, `ChatMessageList.tsx`, `src/app/(web)/chat/page.tsx`) for English (`en-IN`), Hindi (`hi-IN`), and Telugu (`te-IN`): recognized speech stands in `#chat-prompt` before sending, sends `spoken: true`, Genie's sentence has `Read aloud` / `Stop reading`, a spoken yes never orders and focuses the `Yes` button, and unsupported browsers show an honest notice.
- Added `/group` (`src/app/(web)/group/page.tsx`), `Group` nav link (`SiteHeader.tsx`), host group cart controls (`CartPanel.tsx`, `use-order-desk.ts`), and `Who ordered what` bill breakdowns (`OrderTracker.tsx`, `orders/page.tsx`) with `#<link_token>` hash links, `sessionStorage` `friend_key`, mandatory host-visibility disclosure, 5-second visibility-gated polling, and composite React keys (`${dish_id}-${idx}`).
- Added quiet `"Your usual"` and time-of-day suggestion buttons above `#chat-prompt` (`GET /api/suggestions` -> `POST /api/cart`), `data-rules` handling in `use-streaming-chat.ts`, and the 12-second silence abort-and-reconnect watchdog in `order-stream.ts`.
- Applied `mobile-native` (`@media (pointer: coarse)` 16px input minimum, compact phone spacing so `Yes` clears the bottom dock) and `break-ui` (`min-w-0`, `break-words`, `table-fixed` cash memo) checks, plus `tests/ui/part-c.spec.ts`.
- Verified on the final build: `eslint .`, `next typegen && tsc --noEmit`, `next build`, 439/439 Vitest tests (`--maxWorkers=2`), 29/29 Playwright UI tests (`--workers=1`), 0 Hallmark Floor failures, 0 sideways overflow at `390px` and `1440px`, keyboard navigation, 0 browser console errors/warnings, and screenshots without scrolling at `1440 x 900` and `390 x 844` copied to `/mnt/c/Users/<user>/Downloads`.

EXTRAS WEB READY


## Live UI check on `https://twiggy-genie-abhiram.vercel.app` (24 Dec 2026, save 39)

Tested live production (`1cef1f0`) as a first-time stranger in separate private `playwright-cli` browser sessions across `1536 x 775`, `1366 x 650`, `390 x 844`, and `844 x 390`.
Skills used: `playwright-cli`, `mobile-native`, `break-ui`.
Screenshots (84 files): `/mnt/c/Users/<user>/Downloads/live-check/`.
Known STATE points omitted (`12, 20, 26, 32, 33, 38, 50, 62, 70–79`).

### Findings table

| Severity | Page | Size | Steps | What happened | What should happen | Picture |
| --- | --- | --- | --- | --- | --- | --- |
| Medium | `/` (Order) | `390 x 844` | Open as guest in Bengaluru; send `"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"`, then `"make it two"`, then `"swap it for something less spicy"`. | Genie's sentence clips mid-line after 5 lines inside `.talk` (`"...dishes with"` / `"...dropped it for this order. The"`), hiding the end of the question and the `"Start new"` button below scroll while the bill and Yes button fit. | Genie's full sentence and `"Start new"` should remain readable without clipping mid-sentence, or clearly indicate scroll. | `A-phone-02-msg1-390x844.png`, `A-phone-03-msg2-390x844.png`, `A-phone-04-msg3-390x844.png` |
| Medium | `/` (Order) | `844 x 390`, `1366 x 650` | Open as guest in Bengaluru; send the 1st and 3rd Part A messages. | At `844 x 390`, `.fan` dish cards clip/lose the kitchen name (`Sweet Corner 85`), and the 2nd card shows only its illustration with no text. At `1366 x 650` after message 3, the top of taller dish illustrations (`Chole Bhature (Regular)`) is clipped by the panel edge. | Dish cards in `.fan` should display illustration, title, kitchen, and price without vertical clipping at `1366 x 650` and `844 x 390`. | `A-phone-02b-msg1-844x390.png`, `A-phone-04b-msg3-844x390.png`, `A-laptop-05b-msg3-1366x650.png` |
| Medium | `/orders` | `1366 x 650` | Place an order from Browse, open `/orders`, click `"Cancel order"` -> `"Yes, cancel it"`. | On the cancelled order detail view at `1366 x 650`, the `"Order this again"` button sits at the bottom edge of the pane, half-clipped with no scroll indicator. | `"Order this again"` should be fully visible inside the pane or clearly scrollable. | `C-orders-14-cancelled-1366x650.png` |
| Medium | `/`, `/profile` | `844 x 390`, `390 x 844`, `1536 x 775` | Open `/` or `/profile` before choosing a city on phone sizes; open `/profile` when signed in at `1536 x 775`. | Phone `.nav` omits the `"Log in"` link shown on desktop; on `844 x 390`, `"Sign up to keep them"` is below the `.sheet` fold and `/profile` (`StartWithCity`) shows no login/signup link at all. When signed in on `/profile` at `1536 x 775`, `"Log out"` is below the fold with `"Your orders and rules stay with your account."` clipped at the bottom edge. | Returning users on phone sizes should have a visible way to reach `/login`, and `"Log out"` on `/profile` should fit without clipping at `1536 x 775`. | `A-phone-01b-open-844x390.png`, `F-profile-nobody-844x390.png`, `E-acct2-09-long-name-1536x775.png` |
| Medium | `/` (Order) | `390 x 844` | Tap `"Bengaluru 18 open kitchens"`, immediately type into the message box and click `"Ask Genie"` while `POST /api/eval/token` is still in flight. | When `enter('Bengaluru')` resolves, `useEnter` clears `draft` and saves a pending prompt that is not auto-sent on the already-mounted page, wiping the typed text. | Keep the typed text or submit it automatically once the guest token finishes creating. | `A-phone-02a-check-390x844.png` |
| Medium | `/browse` | `1366 x 650` | Open as guest in Bengaluru, click `Browse`, wait 10+ seconds. | `/api/suggestions` (`75.2s`), `/api/chips?` (`75.0s`), `/api/restaurants?open_only=false&limit=20` (`67.3s`), and `/api/choices?city=Bengaluru` (`67.0s`) remained pending on `"Looking at every kitchen"` for >67s before resolving simultaneously when `"Open now"` was clicked. | Initial `/browse` load should finish within a few seconds without stalling >10s. | `C-browse-01-open-1366x650.png`, `C-browse-01b-loaded-1366x650.png`, `C-browse-01c-after-wait-1366x650.png` |
| Low | `/profile`, `/browse`, `/` | `1366 x 650` | (1) Sign up and land on `/profile` before saving; (2) Add from `Chaat Hub 1` while `Sweet Corner 85` is in cart; (3) Click `"Log out"` on `/profile` while a dish is in cart. | Console logs `409` errors for `/api/profile` and `/api/chips?` on new signup, `409` on `/api/cart` for cross-restaurant conflict, and `401` on `/api/restaurants/R085/menu` right after logout. | Logging out should not fire an unauthenticated menu fetch (`401`), and initial missing-profile checks should avoid console errors. | `E-acct-02-after-signup-1366x650.png`, `C-browse-05-other-restaurant-1366x650.png`, `E-acct-04-logged-out-1366x650.png` |
| Low | `/browse` | `390 x 844`, `844 x 390`, `1366 x 650` | Open `/browse` on phone sizes; pick `"Rated 4.5 or more"` at `1366 x 650`. | On phone sizes `"All cuisines"` fades mid-box at the right edge with no cue that `Price`, `Rating`, and `Arrival` sit off-screen; at `1366 x 650`, `"Rated 4.5 or more"` truncates to `"Rated 4.5 or m..."`. | Give a clear scroll cue or wrap filters on phones, and widen/shorten `"Rated 4.5 or more"` at `1366 x 650`. | `F-browse-390x844.png`, `F-browse-844x390.png`, `C-browse-09-all-filters-1366x650.png` |
| Low | `/` (Bill) | `1366 x 650`, `390 x 844`, `844 x 390` | Click `"Show the bill"` after adding by hand; view a kitchen-peanut warning on phone sizes. | The allergen check reads `"No allergen that the data labels was named"` (stilted phrasing), and the folded kitchen warning truncates to `"The same kitchen also cooks dishes w..."`, hiding `"peanut"` until tapped. | Use clearer wording for a stranger and keep the allergen name visible without expanding on phones. | `C-bill-10-1366x650.png`, `A-phone-02-msg1-390x844.png`, `A-phone-02b-msg1-844x390.png` |

### Suspicions (unproven causes)
- **`/browse` 67–75s stall (`C-browse-01`):** Because `/api/choices?city=Bengaluru` (in-memory catalog, no DB query) also took `67,039 ms` and finished at the exact same second (`14:08:57`) as `/api/suggestions`, `/api/chips?`, and `/api/restaurants`, the stall appears to be either an HTTP/2 / cold-lambda connection queue right after guest creation + immediate navigation, or an aborted/re-queued browser fetch rather than a slow DB query. Subsequent `/browse` opens completed in `<4s`.

### Checks that passed
- **A (Main road, laptop `1536 x 775` & `1366 x 650`, phone `390 x 844` & `844 x 390`):** All 3 turns succeeded; bill, 5 checks, and Yes button stayed in view without scrolling; sentence, count, total, and button agreed; tapping Yes reached `PLACED` -> `ACCEPTED` -> `COOKING` -> `ON THE WAY` -> `DELIVERED` without reload.
- **B (Money and rules):** Total `₹544` over `₹400` budget led to `"Nothing is ordered yet. ₹544 is over your ₹400 budget. Order it anyway?"`; `"Change it"` ordered nothing. Typing `"yes"` beside Genie's question `"Should I add it?"` added `Masala Dosa (Large)` (`₹816`) and ordered nothing (`/orders` remained empty).
- **C (By hand):** Search, filters, add, `+`/`-`, remove, cross-restaurant conflict prompt (`Replace the cart` / `Keep it`), bill, cancel in first minute, and `"Order this again"` all worked.
- **D (Group):** Host created link `#grp_4jB8LNbImxiKXvbwPeJnYatMrPC0NPqI`; friend `Priya` joined in a second private window (`Veg`, `Peanut`); peanut (`Lemon Rice`) and non-veg (`Chettinad Chicken`) dishes were blocked with `"Your own rules for this group block it: ..."`; friend added `Medu Vada`; host saw per-person bill (`You ₹272`, `Priya ₹341`, `₹613`); friend changing quantity to `2` ended host's old bill (`"The cart has changed"` / `"Show the bill"` at `₹954`).
- **E (Account):** Sign-up, saving `Veg` + `Peanut` + `mustard` + `₹450`, cart persistence across logout/login, and full isolation for a second account (`Aleksandra Wiśniewska-Kowalczyk`) all worked (`Aleksandra W...` truncated cleanly in nav). Login lockout after 3 wrong tries was not re-triggered per prompt rule.
- **F (`mobile-native` & keyboard):** `viewport-fit=cover`, `overscroll-behavior: none`, transparent tap highlight, `>=16px` inputs/selects, `>=44px` buttons, `scrollWidth === innerWidth` across all tested sizes, and 27/27 visible controls on `/profile` keyboard-focusable (`tabIndex >= 0`).

### Chat messages used: 9 of 16
1. `14:04:43 UTC` (`a-laptop`): `"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"`
2. `14:05:30 UTC` (`a-laptop`, +47s): `"make it two"`
3. `14:06:04 UTC` (`a-laptop`, +34s): `"swap it for something less spicy"`
4. `14:14:35 UTC` (`a-phone`, +8m31s): `"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"`
5. `14:15:12 UTC` (`a-phone`, +37s): `"make it two"`
6. `14:15:43 UTC` (`a-phone`, +31s): `"swap it for something less spicy"`
7. `14:22:38 UTC` (`b-money`, +6m55s): `"order 2 Mysore Masala Dosa from Sweet Corner 85"`
8. `14:24:03 UTC` (`b-money`, +85s): `"Suggest another dish from Sweet Corner 85 to add too, and ask before adding it"`
9. `14:24:47 UTC` (`b-money`, +44s): `"yes"`

### Test addresses created (for deletion)
- `test-live-39-a@example.com`
- `test-live-39-b@example.com`

FINAL UI TESTED

## Web fixes after live test (24 Dec 2026, save 40, branch `web-fixes-antigravity`)

Skills used: `frontend-work`, `playwright-cli`, `mobile-native`, `break-ui`, `code-map`.
Checks on the final build (`PORT=3003`, `AICREDITS_API_KEY=`, `GEMINI_API_KEY=`):
- `npm run lint`: 0 errors, 0 warnings.
- `npm run typecheck`: clean.
- `npm test -- --maxWorkers=4`: 52/52 files, 786 passed, 5 expected failures (open bugs 71–74).
- `npm run build`: clean.
- `UI_URL=http://localhost:3003 npx playwright test --workers=1`: 102 passed, 0 failed (3 skipped `pictures.spec.ts`), plus `SHOTS=/mnt/c/Users/<user>/Downloads/web-fixes/after` `pictures.spec.ts`: 3/3 passed.
- Before/after screenshots across `1536 x 775`, `1366 x 650`, `390 x 844`, and `844 x 390` saved in `/mnt/c/Users/<user>/Downloads/web-fixes/{before,after}` and visually inspected: total, 5 checks, and Yes button inside window, no sideways scrolling, no text under 14 px.
- Note for lead: the >67s server stall on `/browse` (`C-browse-01`) needs server/DB-side inspection (client now enforces 3s slow message, 12s timeout, and `"Try again"`). Wording of the 5 checks and kitchen note left untouched per prompt.

| Number | Commit | Test | What stays open |
| --- | --- | --- | --- |
| W1 | `011a031` | `tests/ui/web-fixes.spec.ts` (`W1`, `W1b`) | Nothing |
| W2 | `be31dab` | `tests/ui/web-fixes.spec.ts` (`W2`, `W2b`) | Server-side >67s `/browse` stall (lead) |
| W3 | `e7d05e6` | `tests/ui/web-fixes.spec.ts` (`W3`) | Nothing |
| W4 | `a522dd7` | `tests/ui/web-fixes.spec.ts` (`W4`) | Nothing |
| W5 | `a1efbb6` | `tests/ui/web-fixes.spec.ts` (`W5`) | Nothing |
| W6 | `8a91c9d` | `tests/ui/web-fixes.spec.ts` (`W6`) | Nothing |
| W7 | `1ea905e` | `tests/ui/web-fixes.spec.ts` (`W7`) | Nothing |
| W8 | `23d5c22` | `tests/ui/web-fixes.spec.ts` (`W8`) | Nothing |
| W9 | `4d46f39` | `tests/ui/web-fixes.spec.ts` (`W9`) | Nothing |

WEB FIXES READY

## Company site and documentation (25 Dec 2026, save 51)

Skills used: `frontend-work`, `impeccable`, `writing-not-slop`, `break-ui`, `mobile-native`, `hallmark` (`sloplint`), `playwright-cli`.

Commits on `launch-antigravity` (branched from `foundation` at `753382b`):
- Part A (`e1a6fed`): Home (`/`), `SiteHeader`, `SiteFooter`, `HomeWishBox`, and `(site)/not-found.tsx`; verified at `1536x775` and `390x844` in `shots/site/`.
- Part B (`4a83da9`): `/assistants` (guest token via `POST /api/eval/token`, 4 client tabs, Cursor install link with `${env:TWIGGY_TOKEN}`), `/docs` (sidebar nav, heading/title search, on-this-page TOC, heading `#` links, prev/next, and 9 contract-generated tool pages from `publishedTools()`).
- Part C (`28ae4df`): `/how-it-works`, `/safety`, `/evals` (reads `evals/runs/*/report.json`), and `/status` (dynamic live Web/Database/MCP checks).
- Part D (`5446bac`): `/changelog`, `/about`, `/privacy`, `/terms`, `opengraph-image.tsx`, `sitemap.ts`, `robots.txt/route.ts` (moved from `robots.ts` in Part E), `llms.txt/route.ts`, `public/icon.svg`.
- Part E: `tests/site/site-sources.test.ts`, `tests/site/site.spec.ts`, `tests/site/playwright.config.ts`, `robots.txt` fix, `dataset-names` literal-city fix, and `site.css` focus/skip-link/contrast fixes.

Checks on the final build (port 3003, no model keys):
- `npm run typecheck`, `npm run lint`, `npm run build`: all exited 0 (63 routes built).
- `npm test -- --maxWorkers=4`: 71/71 files passed (1,260 passed, 1 expected fail — pre-existing point 74).
- `npx playwright test -c tests/site/playwright.config.ts --workers=4`: 11/11 passed across `320x568`, `390x844`, `844x390`, `1366x768`, `1536x775`, and `1920x1080` (links, overflow, contrast, keyboard, token minting, docs search, 404, status, sitemap, robots, llms.txt).
- `npx playwright test --workers=1` (`tests/ui`): 111 passed, 3 skipped (`pictures.spec.ts`), 1 failed (`tests/ui/web-fixes.spec.ts:374`, pre-existing auth session test outside `(site)` paths).
- Local MCP Inspector (`@modelcontextprotocol/inspector@2.20.0` against `http://127.0.0.1:3003/mcp`): listed 9 tools (0 schema errors, 13 portability warnings) and placed a ₹272 order (`PLACED`).
- `impeccable detect`: 0 findings; `sloplint --render`: only `FAIL 58` (80-word marketing hero threshold) on reading/docs pages; Genie SVG (`80`) waived.
- Not tested by us: Claude Desktop/Web custom connectors, Cursor, VS Code (marked "Not tested by us" on `/assistants`), real mobile hardware, and live Vercel deployment.

SITE READY


## Second pass over site and docs (25 Dec 2026, round 56)

Skills used: `impeccable` (Assessment A critique + layout + typeset; CLI launcher unavailable on machine), `writing-not-slop`, `break-ui`, `mobile-native`, `hallmark` (Floor rules), `playwright-cli`.

Commits on `launch-antigravity` (from `51668f7`):
- Letter A (`7a0fa2c`): `/assistants` reordered (server address + copy button, guest token form, 6 URL-linked `?client=` tabs including Gemini CLI `httpUrl` + `headers` and `Other clients` table, client status table marking Gemini app unavailable from India, first sentence to try with expected result, 5 folded troubleshooting `<details>`), `CopyButton` error announcement, and `site.css` mobile prose wrapping fix (fixing clipped text at 390 px on `/privacy`).
- Letter B (`14857b6`): `/docs` goal cards (`Order in the browser`, `Connect an assistant`, `Understand the rules`), `Ctrl+K` / `/` keyboard search modal across tools, fields, error codes, and headings, `"Copy page as Markdown"` + `/raw/docs/<slug>.md` routes + `llms.txt` index, grouped tools overview (`Find`, `Cart`, `Confirm`, `After the order`), expanded tool pages (5-column input table, nested output fields, 2 example sentences, per-tool errors, what it changes, case-exact monospace title), `/docs/limits`, `/docs/questions-and-problems`, and automatic `/docs/voice` parser (`parseMarkdownDoc`) ready for `docs/voice.md`.
- Letter C (`582d772`): `/privacy` (8-point short version, third-party table for Vercel/Neon/AICredits/Google, retention, cookies/storage, dedicated Voice section, explicit account-deletion omission), `/terms`, `/licence` (build-time `readInstalledLicences()` reading all 27 dependencies/devDependencies and 3 fonts), 4-group `SiteFooter` (`Product`, `Docs`, `Company`, `Legal`), and 5-link + 1-button `SiteHeader`.
- Letter D (`e9b32a8`): Home first view tightened (<= 80 words total), clear distinction between 8 search rules and 5 receipt checks, voice self-correction section (`"a dosa ... no no, biryani"`), `/how-it-works` voice confirmation update, `/changelog` real commits, and expanded `tests/site` parity + browser tests.
- Letter E (`b20c719`): `shots/site-2` screenshots (`home`, `assistants`, `docs-tool`, `privacy` at `1536x775` and `390x844`), `dataset-names` fix moving dynamic first-try data to `src/content/site/home.ts`, `.live.ready` button contrast fix, and Floor 10 link/arrow cleanup.
- Letter F (`1a391f3`, `f31b603`): merged `foundation` (`6b96d0d`, holding `51668f7` and `launch-voice` at `1ec9f3c`), bringing `docs/voice.md` into the branch so `/docs/voice` and `/raw/docs/voice.md` appeared automatically, and updated `limitsLabel` in `src/content/site/docs.ts` for `Number.MAX_VALUE`.

Checks on the merged build (port 3003, no model keys):
- `npm run typecheck`, `npm run lint`, `npm run build` (94 static/SSG pages + dynamic routes, including `/docs/voice` and `/raw/docs/voice.md`): exited 0.
- `npm test -- --maxWorkers=2`: 81/81 files passed (1,427 passed, 9 expected failures — 8 of Codex 109–111 and 1 pre-existing point 74).
- `UI_URL=http://localhost:3003 npx playwright test -c tests/site/playwright.config.ts --workers=1`: 11/11 passed across 6 viewports (`320x568`, `390x844`, `844x390`, `1366x768`, `1536x775`, `1920x1080`), including `/docs/voice`.
- `UI_URL=http://localhost:3003 npx playwright test --workers=1` (`tests/ui`): 112 passed, 3 skipped (`pictures.spec.ts`), 0 failed.
- Local MCP Inspector (`@modelcontextprotocol/inspector@2.20.0` against `http://localhost:3003/mcp`): 9 tools listed, 0 schema errors.
- `playwright-cli` console check across `/`, `/assistants`, `/docs/tools/search_restaurants`, `/docs/voice`, `/privacy`: 0 console errors, 0 warnings.

SITE 2 READY

## Last pass over the site (26 Dec 2026, round 64)

Merged `round-lead` (`c8b41c5`, REPAIR 3 READY) into `launch-antigravity`, ran `npm ci --offline`, and completed Letters A–E of round 64 on branch `launch-antigravity`.

Skills used: `frontend-work`, `impeccable` (layout, typeset, craft-floor), `writing-not-slop`, `break-ui`, `mobile-native`, `playwright-cli`.

Commits on `launch-antigravity` (after `c8b41c5`):
- Letter A (`d576e63`): `fix(site): correct untrue or unproven claims, open-origin docs, and tool hints/fields`
- Letter B (`fe82706`): `fix(site): single-row phone header, optical pill alignment, Genie room, natural wishes, developer tool leads`
- Letter C (`f09fe89`): `feat(site): add Claude Code MCP tab and docs page, read client status from docs/client-status.md`
- Letter D (`74c0343`): `chore(site): update changelog through 26 Dec from commits and read LICENSE directly`
- Letter E (this commit): `test(site): add round-64 site tests, 390px accordion fix, and shots/site-3 screenshots`

Official Claude Code docs URL used: `https://code.claude.com/docs/en/mcp`.

Letter A statements corrected (file and line numbers):
- `src/app/(web)/(site)/safety/page.tsx:22-24,35-38,43-46,74-82` — narrowed food-safety claims to recognized server rules/labels and `unplaced`, marked model prose separate from code receipt `not_known`, added plain-word "What a spoken yes cannot prove" aligned with `docs/voice.md`, and replaced the stale multi-tab ETA gap note (price and `max_eta_minutes` now live on cart).
- `src/app/(web)/(site)/privacy/page.tsx:15-17,20-30,37-46,88-109,115-138,145-155` — replaced `"Version 2.0 ... Every statement below comes directly from this codebase"` with `"Updated 26 December 2026"` and exact scope; added Gmail SMTP password-reset row, 24h keyed HMAC-SHA-256 hashes in `sent_mail`, Better Auth IP/route rate limiter (excluding `/get-session`), direct browser-to-Google (`gemini-4-live`) live voice audio, browser-mic transcript cleaning (`/api/voice/clean`) and local `SpeechRecognition`, `localStorage` keys (`twiggy_language`, `twiggy_language_waits`, `twiggy_voice_agreed`), home `#wish=` submission reaching `/api/chat` and the LLM, and `End this key` vs `End all keys` (shown only with 2+ keys).
- `src/app/(web)/(site)/about/page.tsx:36` — removed `"stock"` and stated availability flags (`is_open`), opening hours, and the 7 allergen labels (no stock counts).
- `src/app/(web)/(site)/how-it-works/page.tsx:75-77` — distinguished `CONFIRMATION_USED` (replayed id) from `CART_CHANGED` (different id for an older cart) and aligned the spoken confirmation rule with `docs/voice.md`.
- `src/app/(web)/(site)/terms/page.tsx:19-30` — updated date to `26 December 2026`, noted 18+ intent without age verification, and described IP/route auth and reset limits.
- `src/components/site/AssistantsClient.tsx:697-711` — updated `End this key` vs `End all keys` (only shown with 2+ keys).
- `src/content/site/docs.ts:44,207-225,242-245,286-295,531-559,897-905,977`, `src/components/site/DocsOrigin.tsx`, `src/components/site/DocsShell.tsx`, `src/app/(web)/(site)/raw/docs/[...slug]/route.ts:6-30`, `src/content/site/tool-examples.ts:74-76,253-260,283-291,311-319` — matched `DEFAULT_DOCS_ORIGIN` (`http://127.0.0.1:3001`) to Quickstart `PORT=3001` and resolved browser/request open origins dynamically across HTML docs and `/raw/docs/[...slug]`; fixed `get-a-token` (`reusable bearer token`, `GET /api/tokens`, `DELETE /api/tokens/{id}`, `DELETE /api/tokens`), `questions-and-problems` (`510 duplicate dish names ... out of 739` computed from catalog), `limits` (Better Auth IP/route counters), `update_cart_item`/`place_order` (`open` safety questions survive empty cart/order), and `quickstart` (removed 1-minute claim); added `destructiveHint` and `idempotentHint` on all 9 tool pages and surfaced `sort`, `dishes[].eta_minutes` (`get_menu`), and `status_history`.

MCP Quickstart walkthrough (built server at `http://127.0.0.1:3003` using minted token from `/api/eval/token` and cached `@modelcontextprotocol/inspector@2.20.0`):
- `tools/list`: returned 9 tools matching documented annotations.
- `search_restaurants` -> `true 5 D2114`.
- `add_to_cart` -> `true 272`.
- `preview_order` -> returned confirmation id `conf_p_Jvv...`.
- `place_order` -> returned order id `ord_BGXFsA...`.
- `track_order` -> `true PLACED 272 1`.

Final checks on committed code:
- `npm run lint`: exited 0.
- `npm run typecheck`: exited 0.
- `npm run build`: exited 0 (74 routes built).
- `npm test -- --maxWorkers=2`: 97/99 files passed (2,092 passed, 9 expected failures). The 2 file failures were:
  1. `tests/review/round56-docs.test.ts` (3 tests failed with `Error: Expect test to fail` because our Letter A docs fixes made all 3 `it.fails` assertions pass; left untouched as `tests/review/` is outside owned paths).
  2. `tests/web/words.test.ts` inside sandbox (`git ls-files` blocked from reading the main `.git/worktrees` path).
- `npx vitest run tests/web/words.test.ts` (unsandboxed so `git ls-files` runs): 14/14 passed in 2.03s.
- `UI_URL=http://127.0.0.1:3003 npx playwright test -c tests/site/playwright.config.ts --workers=1`: 15/15 passed in 14.0s across 6 viewports (`320x568`, `390x844`, `844x390`, `1366x768`, `1536x775`, `1920x1080`).
- `MAIL_USER=test@example.com MAIL_APP_PASSWORD=test UI_URL=http://127.0.0.1:3003 npx playwright test --workers=1` (`tests/ui`): 144 passed, 3 skipped (`pictures.spec.ts`), 1 pre-existing failure (`tests/ui/web-fixes.spec.ts:374`, outside `(site)` paths).
- `shots/site-3`: captured 19 PNG screenshots (`home`, `assistants`, `assistants-claude-code`, `docs`, `docs-tool`, `how-it-works`, `safety`, `privacy`, `about` at `1536x775` and `390x844`, plus `home-menu-390x844.png`) on port 3003.

SITE 3 READY

## Round 74, Part A: Phone on its side (26 Dec 2026)

Skills used: `mobile-native`, `frontend-work`, `playwright-cli`.

Merged `round-lead` (`bcd76a4`, which had already merged `9200317` and `launch-codex`) into `launch-antigravity`.

What changed (all gated to `@media (max-height: 340px)`; upright phone, `844x390`, and laptop remain unchanged via `.sheet-scroll { display: contents }`, `.low-bar { display: contents }`, and `.low-only { display: none }`):
- `src/app/(web)/(app)/styles/frame.css`, `sheet.css`, `road.css`, `ask.css`, `fit.css`, `say.css`, `pages.css`:
  - Single vertical scroll area (`.sheet-scroll`) from kitchen heading through lines/people/notes; inner `.scroll` / `.lines` / `.rule-list` / `.road` stop scrolling independently (`overflow: visible; flex: none; mask: none`).
  - Fixed non-overlapping footer (`.foot` with `.low-bar`) below the scroll area: total on the left (`.low-total`), checks summary toggle button (`.low-checks-btn`, `min-height: 3rem`) on the left, and action button (`.live` / `.btn`, `min-height: 3rem`) on the right.
  - Failed checks always render in words in `.low-fail` (`role="alert"`), never only as a number; tapping `"{passed} of {total} checks passed"` opens `.low-checks-panel` inside `.sheet-scroll` showing all 5 checks.
  - Line price (`.line .price { margin-left: auto }`, `.line` wrapping cleanly) never clips on the right.
  - Genie's answer stage (`.v-fit`) scrolls as a single container (`overflow-y: auto`), `.talk` never clips lines (`overflow: visible; mask-image: none`), `.fan` cards sit below `.talk` with `touch-action: pan-x pan-y`, and compact `.say[data-small] textarea` avoids overlapping the mic/send controls at `667x250`.
  - Scrollable compact `.nav` rail (`overflow-y: auto`) keeps all 5 navigation links at `48px` height even at `230px` viewport height.
- `src/components/order/BillSheet.tsx`, `CartSheet.tsx`, `RoadSheet.tsx`, `RulesSheet.tsx`, `src/components/group/People.tsx`, `src/components/orders/OrdersPage.tsx`: wrapped sheet body in `.sheet-scroll` and added `.low-bar` / `.low-checks-btn` / `.low-checks-panel` / `.low-fail`.
- `src/components/words/hi.ts`, `src/components/words/te.ts`: added `'{passed} of {total} checks passed'` (`'{total} में से {passed} जाँच सही'` / `'{total}లో {passed} తనిఖీలు సరిపోయాయి'`).

New dictionary sentence for the lead (`docs/language-check.md` left untouched per prompt):
- `'{passed} of {total} checks passed'` -> hi: `'{total} में से {passed} जाँच सही'`, te: `'{total}లో {passed} తనిఖీలు సరిపోయాయి'`

Checks on the Part A build (port 3003, no model keys):
- `npm run typecheck`: exited 0.
- `npm run lint`: exited 0.
- `npm run build`: exited 0.
- `npm test -- --maxWorkers=2`: 108/109 files passed (2,216 passed, 16 expected fail); `tests/web/words.test.ts` failed in sandbox (`git ls-files` blocked on worktree path). Unsandboxed `npx vitest run tests/web/words.test.ts`: 13/14 passed (3/3 dictionary checks, 10/10 Hindi/Telugu bill checks), 1 expected difference on `docs/language-check.md holds what the code says today` because `docs/language-check.md` is not edited here.
- `UI_URL=http://127.0.0.1:3003 npx playwright test tests/ui/low-window.spec.ts --workers=1` (with `hasTouch: true` at `880x255`, `844x260`, `740x230`, `667x250`, `932x300`, 1 dish + failed check, 8 dishes + notes, cart sheet, group of 5, second question, running order, English & Telugu): 6/6 passed.
- `UI_URL=http://127.0.0.1:3003 npx playwright test tests/ui/low-window.spec.ts tests/ui/details.spec.ts tests/ui/web-fixes.spec.ts --workers=1`: 28/29 passed (1 pre-existing failure `tests/ui/web-fixes.spec.ts:374`).
- `UI_URL=http://127.0.0.1:3003 npx playwright test tests/ui/ratios.spec.ts tests/ui/details.spec.ts tests/ui/worst.spec.ts tests/ui/web-fixes.spec.ts tests/ui/states.spec.ts tests/ui/language.spec.ts --workers=1`: 80/82 passed on the prior build (`details.spec.ts:80` fixed and re-verified 7/7 in the run above; `web-fixes.spec.ts:374` pre-existing).
- `UI_URL=http://127.0.0.1:3003 npx playwright test tests/ui/by-hand.spec.ts tests/ui/contradictions.spec.ts tests/ui/journeys.spec.ts tests/ui/kept.spec.ts tests/ui/wish.spec.ts --workers=1`: 29/29 passed.
- Screenshots saved and inspected in `shots/round-74/`: `low-bill-880x255.png`, `low-bill-844x260.png`, `low-bill-740x230.png`, `low-bill-667x250.png`, `low-bill-932x300.png`.
- Not run: `tests/ui/reset.spec.ts` (requires mail settings), `tests/ui/checklist.spec.ts`, `tests/ui/pictures.spec.ts` (skipped without `SHOTS`), real Android Chrome hardware test.

LOW WINDOW READY

## Round 74, Part B: The way of the food on a map (26 Dec 2026)

Merged `round-lead` (`e706105`) into `launch-antigravity` (`2937ee2`) before building Part B.
Skills used: `frontend-work`, `emil-design-eng`, `break-ui`, `playwright-cli`, `mobile-native`.

Implemented:
- `package.json`, `package-lock.json`: added `maplibre-gl` (`6.23.1`). `docs/third-party-licences.md` was left untouched (lead should run `npm run licences` when merging).
- `next.config.ts`: added `https://tiles.openfreemap.org` (`img-src`, `connect-src`) and `blob:` workers (`worker-src`, `child-src`) to CSP for lead review.
- `src/components/track/geometry.ts`, `dark-style.ts`, `use-track.ts`, `TiffinMark.tsx`, `FallbackMap.tsx`, `TileMap.tsx`, `OrderMap.tsx`:
  - Lazy-loads `TileMap` + `maplibre-gl` (`dynamic(..., { ssr: false })` and dynamic `import('maplibre-gl')`) only when an active or past non-cancelled order with `places` coordinates is opened (`0 KB` loaded on the initial `/order` view).
  - Configures MapLibre worker URL explicitly for Next.js Turbopack (`maplibregl.setWorkerUrl(...)`), enables `AttributionControl({ compact: false })` (keeping `OpenFreeMap © OpenMapTiles Data from OpenStreetMap` visible and clickable), renders the kitchen marker, `You` / `Middle of {city}` / `City middle` destination marker, curved direct arc, tiffin SVG positioned strictly by contract share (`tiffinShare`, hidden before `OUT_FOR_DELIVERY` and held at `1.0` on `DELIVERED`), `"Direct line, not the road. Simulated ride."`, `"Why {minutes} minutes"` two-part emptying bar (`cook` + `way`), `"Shown faster than real life: {eta} minutes in {shown}."`, and `role="status"` single-sentence screen reader line updated only on status/order changes.
  - Falls back to `FallbackMap` dark SVG route drawing when tiles time out after 5s or error, WebGL is missing, `prefers-reduced-motion: reduce` is active, or `navigator.connection.saveData` is enabled.
  - Hides the map completely on cancelled orders, old orders without `places` coordinates, and the group friend page.
- `src/app/(web)/(app)/styles/track.css`, `src/app/(web)/(app)/app.css`, `src/components/order/Talk.tsx`, `src/components/orders/OrderTicket.tsx`: integrated map card on `Order` talk stage and compact map card inside `OrderTicket` (flex column layout for `.stack:has(.track-card)` so `.track-card` never collapses or overlaps `.facts-grid`).
- `src/components/words/hi.ts`, `src/components/words/te.ts`: added the 10 Part B dictionary keys (`docs/language-check.md` left untouched for the lead):
  - `'Middle of {city}'` -> hi: `'{city} का बीच'`, te: `'{city} మధ్య భాగం'`
  - `'City middle'` -> hi: `'शहर का बीच'`, te: `'నగరం మధ్య భాగం'`
  - `'Direct line, not the road. Simulated ride.'` -> hi: `'सीधी रेखा, सड़क नहीं। नकली सफ़र।'`, te: `'నేరుగా ఉన్న గీత, రోడ్డు కాదు. అనుకరణ ప్రయాణం.'`
  - `'Why {minutes} minutes'` -> hi: `'{minutes} मिनट क्यों'`, te: `'{minutes} నిమిషాలు ఎందుకు'`
  - `'{minutes} min cooking'` -> hi: `'{minutes} मिनट पकने में'`, te: `'వండడానికి {minutes} నిమి.'`
  - `'{minutes} min on the way, {km} km'` -> hi: `'{minutes} मिनट रास्ते में, {km} कि.मी.'`, te: `'దారిలో {minutes} నిమి., {km} కి.మీ.'`
  - `'Shown faster than real life: {eta} minutes in {shown}.'` -> hi: `'असल से तेज़ दिखाया है: {eta} मिनट {shown} में।'`, te: `'నిజం కంటే వేగంగా చూపిస్తున్నాం: {eta} నిమిషాలు {shown}లో.'`
  - `'{status}: {km} km, {minutes} min left.'` -> hi: `'{status}: {km} कि.मी., {minutes} मिनट बाकी।'`, te: `'{status}: {km} కి.మీ., {minutes} నిమి. మిగిలాయి.'`
  - `'Order route map'` -> hi: `'ऑर्डर का नक्शा'`, te: `'ఆర్డర్ మార్గం మ్యాప్'`
  - `'{km} km'` -> hi: `'{km} कि.मी.'`, te: `'{km} కి.मी.'`
- `tests/ui/track.spec.ts`: added 12 Playwright tests covering lazy loading, stepped clock progression across 5 timestamps with mid-ride reload, two-part bar, screen reader status updates, attribution visibility, tile-block / no-WebGL / reduced-motion fallbacks, hidden-map cases, viewport fit (`1536x775`, `1366x650`, `390x844`, `844x390`) with `Cancel` in reach, Hindi/Telugu labels, and worst-case long kitchen name + Telugu.

Map bundle chunks added on `.next/static/chunks/` (async-only when opening an order with coordinates):
- `2hcdew9ywjnql.js` (`maplibre-gl`): `1004.2 KB` raw (`266.3 KB` gzip)
- `2jhwthw-wq2lq.css` (`maplibre-gl` stylesheet): `69.5 KB` raw (`9.9 KB` gzip)
- `2c_p9p_6wl4h0.js` (`TileMap` wrapper): `8.0 KB` raw (`2.9 KB` gzip)

Checks on the final Part B build (port 3003, no model keys):
- `npm run typecheck`: exited 0.
- `npm run lint`: exited 0.
- `npm run build`: exited 0 (74 routes built).
- `UI_URL=http://127.0.0.1:3003 npx playwright test tests/ui/track.spec.ts --workers=1`: 12/12 passed.
- `UI_URL=http://127.0.0.1:3003 npx playwright test tests/ui/low-window.spec.ts tests/ui/ratios.spec.ts tests/ui/details.spec.ts tests/ui/worst.spec.ts tests/ui/language.spec.ts tests/ui/states.spec.ts tests/ui/kept.spec.ts --workers=1`: 83/83 passed.
- `npm test -- --maxWorkers=2`: 111/112 files passed (2,336 passed, 16 expected fail); `tests/web/words.test.ts` failed inside sandbox on `git ls-files`.
- `npx vitest run tests/web/words.test.ts` (unsandboxed): 13/14 passed (3/3 dictionary checks, 10/10 Hindi/Telugu checks), 1 expected diff on untouched `docs/language-check.md`.
- Live OpenFreeMap & fallback screenshots saved and visually inspected in `shots/round-74/` (zero CSP or page errors):
  - `map-placed-1536x775.png`, `map-placed-390x844.png`
  - `map-cooking-1536x775.png`, `map-cooking-390x844.png`
  - `map-halfway-1536x775.png`, `map-halfway-390x844.png`
  - `map-delivered-1536x775.png`, `map-delivered-390x844.png`
  - `map-fallback-1536x775.png`, `map-fallback-390x844.png`
- Not run on final Part B build: `tests/ui/web-fixes.spec.ts`, `tests/ui/by-hand.spec.ts`, `tests/ui/contradictions.spec.ts`, `tests/ui/journeys.spec.ts`, `tests/ui/wish.spec.ts`, `tests/ui/reset.spec.ts`, `tests/ui/checklist.spec.ts`, `tests/ui/pictures.spec.ts`, real hardware test.

MAP READY
