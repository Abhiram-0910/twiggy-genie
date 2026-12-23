# What broke, and how it was fixed

Facts from the lead session, night of 22 to 23 December 2026. Abhi adds his own words under each part.

## Found by Codex in its review of the lead's code

Codex wrote a failing test for each. All seven tests are in `tests/review/` and pass now.

1. **A cart from the old city could be previewed.** After a move from Bengaluru to Mumbai in the profile, preview still gave a confirmation id. Fix: preview and order compare the city of the restaurant with the profile and refuse with `OUT_OF_AREA`.
2. **An undone profile edit brought an old yes back to life.** Diet changed and changed back gave the same fingerprint, so the old id placed an order. Fix: every save of the profile raises the version of the cart.
3. **The time limit was forgotten between preview and order.** Only the price limit was stored with the id. When a kitchen became slower, the order went through above the limit. Fix: a new column `max_eta_minutes`, checked again when the order is placed.
4. **A food rule was lost when the dish id was wrong.** "No peanuts" together with an unknown dish answered `NOT_FOUND` before the rule was stored. Fix: store the rule first, then look at the dish.
5. **"Peanut and sesame" became only "peanut".** Sesame is not labelled in the data, and the warning about it disappeared. Fix: one entry with several foods is split, and each food is looked up alone.
6. **`ingredient_restrictions` was ignored as harmless.** Fix: more words count as a food rule, for example ingredient, restriction, preference, halal.
7. **`/api/eval/token` dropped unknown fields such as `allergy_notes`.** Fix: a field that looks like a rule gets a 400. Harmless extra fields are still ignored, so that another caller is not locked out.

## Found by the lead's own tests

8. **The black-box suite tested the wrong server.** Vitest replaces `BASE_URL` inside tests with `/`. Fix: the config reads the address first and hands it on under another name.
9. **No test noticed a loosened diet.** I broke seven new rules on purpose. Six were caught. A jain user who asks for "veg" was not covered. Fix: a test for exactly that.
10. **"No peanuts, paneer please" was read as "no paneer".** Fix: after a comma, a dish word followed by another word is the wish, not one more food to avoid.
11. **A UI test only passed because search was unfinished.** After the merge search worked and the error it waited for was gone. Fix: the test makes the error itself. What the page must show is unchanged.

## Building

12. **The build stopped without a login secret.** Next.js loads every route while building. Fix: the check lets the build pass and still stops a live server.
13. **The local database was loaded on the live server too.** Fix: it has its own file and is imported only when it is used.
14. **No security headers.** security-check reported it. Fix: headers in `next.config.ts`.

## Neon

15. **The app did not start against Neon.** The local settings hold the database address but no `BETTER_AUTH_SECRET`. The stop is wanted. The test used a random secret that was not stored.
16. **Two orders at the same moment.** Nothing broke in the real code. As a control I took the lock on the cart out: two ids of one cart gave two orders in 10 of 10 rounds. The local database has one connection and could never show this. With the lock, 20 races gave 20 single orders.
17. **The first call after a pause is slow.** After 6 idle minutes it took 1.24 s, later calls about 0.24 s. Neon stops the database when nobody uses it. Nothing was changed.

## Round "extras", 23 December

18. **An order status moved after 82 s instead of 60, and one connection closed.** Seen once on the live link. Eight streams watched for 110 s on the same link were all on time, so it is rare. What could be repeated: one lookup in the database that never answers silences the whole stream. No status, no sign of life, no end. The Neon driver has no time limit of its own. Fix: a limit of 5 s for each lookup in the stream and 10 s for every query; the stream then closes and the page connects again. Not proven: that exactly this happened in that one run. A dead line between the browser and Vercel looks the same, so the page gets a limit of 12 s too.
19. **Genie said that an order did not exist, although it was placed.** A yes right after a receipt is carried out by code, without the model. The model saw only the sentence "Your order is placed", found no tool call of its own and "corrected" it. A real run with Haiku showed it; the tests with a fake model could not. Fix: the newest order stands in the facts for the model.
20. **The rules said "nonveg" for "mujhe kuch teekha veg chahiye".** The reader knew "veg food" and "I am veg" only. Fix: "veg" together with a word of wishing. The first version also took "veg dish"; I took that back, because "one veg dish and one chicken" would then refuse the chicken.
21. **In Hindi, Gemini said that a dosa "has no peanut".** The data only does not list it. Fix: the rule in the prompt names this wording and holds for every language. This is a request to the model and no lock.
22. **A test that could not fail.** I broke nine rules on purpose. Seven were noticed. One test looked for "dairy" anywhere in the facts and found it in another line. Fix: it looks in the right list. The other one is a second lock behind a first, which no test can reach.

## My words

(Abhi)
