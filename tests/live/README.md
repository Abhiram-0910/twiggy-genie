# Live UI verification checklist (`https://twiggy-genie-abhiram.vercel.app`)

Manual browser-only test run executed with `playwright-cli` against the live production deployment on 24 Dec 2026 (commit `734d4eb`, save 39).

## Viewports verified
- Laptop: `1536 x 775`, `1366 x 650`
- Phone: `390 x 844`, `844 x 390`

## Scenarios covered
- **A (Main road, laptop + phone):** Guest start -> `"order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian"` -> `"make it two"` -> `"swap it for something less spicy"` -> tap Yes -> follow live SSE status (`PLACED` -> `ACCEPTED` -> `COOKING` -> `ON THE WAY` -> `DELIVERED`) without reload.
- **B (Money and rules):** Profile budget (`₹400`) exceeded (`₹544`) -> second confirmation (`"Nothing is ordered yet... Order it anyway?"`) -> `"Change it"` orders nothing; typed `"yes"` beside Genie's follow-up question (`"Should I add it?"`) updates cart (`₹816`) without placing an order.
- **C (By hand):** `/browse` search and all filters (`Open now`, `Veg`, `Cuisine`, `Price`, `Rating`, `Arrival`), add, quantity `+`/`-`, remove, cross-restaurant conflict (`Replace the cart` / `Keep it`), `Show the bill`, place and cancel within first minute, `"Order this again"`.
- **D (Group):** Host opens group link; friend joins in separate private window with `Veg` + `Peanut`; blocked dishes explain friend's own rules; friend adds allowed dish; host sees per-person bill (`You`, `Priya`); friend quantity change invalidates host's old bill (`The cart has changed`).
- **E (Account):** Sign up `test-live-39-a@example.com`, save rules + cart, log out, log in, verify persistence; sign up `test-live-39-b@example.com` (`Aleksandra Wiśniewska-Kowalczyk`) in second private window, verify full isolation. (No password guessing tested to preserve login rate-limit.)
- **F (Cross-cutting):** Console errors, network requests, overflow/clipping, keyboard `Tab` reachability, >3s loading indicators, `mobile-native` viewport/input/touch rules, and `break-ui` long-name check.

## Evidence
- 84 screenshots saved in `/mnt/c/Users/<user>/Downloads/live-check/`.
- Full findings table, suspicions, chat message log (`9 / 16`), and test emails recorded in `log/antigravity.md`.
