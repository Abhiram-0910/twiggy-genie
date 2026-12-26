# What broke, and how it was fixed

Facts from the first two days, 22 and 23 December 2026, written down by Claude Code while it worked. What later reviews found stands in [ai-usage.md](ai-usage.md) and in the [evals](evals.md).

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

23. **The bill slipped out of view from the second message on.** The page scrolled to the new message at the moment of sending, when nothing stood below it yet. So it could not scroll far enough, and the answer then grew downwards. The UI tests used one message only. A real browser with a real model showed it. Fix: it scrolls again when the bill comes and when the answer ends.
24. **Genie said "the data lists no dairy or gluten" about a gulab jamun whose data lists both.** Nobody had asked. My own rule in the prompt told it to say "the data lists no peanut" and did not say when. Measured with Gemini: 1 false claim in 7 answers. Fix: it speaks of allergens only when the user avoids one or asks. After that 0 of 7. This is a request to the model and no lock; the bill was right all the time.
25. **One lost request threw a friend out of the group for good.** The page deleted the friend's key at any error, and the server gives that key only once. The dishes stayed on the bill of the host. Fix: only "this group is over" deletes it.
26. **A spoken yes could not answer a question.** The page stopped every spoken yes and pointed to a button that was not always there. Fix: it stops it only when a bill is on the page. (That was the rule of that day. Since 26 December spoken words can order: [which ones, and when](voice.md#when-a-spoken-answer-orders).)
27. **Eleven more findings of the review of the web branch**, all fixed: an old group link shown as if it worked, a bill that stayed after a friend left, a voice result that came back into the box after sending, and others.

## Round "merge and connect", 23 December

28. **Genie asked a question and nobody could read it.** Code asks some questions without a model and sends them without text. The new pages drew only the text and the answer buttons, so "something nice" got an empty page. The UI test sent the question as text too and hid the fault. Found by the review. Fix: the question is part of the answer, also when it is read aloud.
29. **"Get me biryani from a good restaurant" was answered with: I couldn't find "a good restaurant".** Everything after "from" counted as the name of a kitchen. "From the same restaurant" failed too. Fix: words that describe a kitchen are no name.
30. **Genie went back to one piece to save money.** No code held the number that the user had named. Fix: code holds it, and above the budget the second question comes. My first version put the same number on two dishes when the message named one for each; the review found that.
31. **"Order this again" could empty a full cart without a question,** and counted on top of the same dish. Fix: it asks first, then brings that order and nothing else.
32. **The rules of a guest could get lost at sign-up.** The page did not look at the answer of the server and threw the guest away. Fix: the guest stays until the rules have arrived.
33. **"Log out" looked done when it had failed.** Fix: the page says that you are still logged in.
34. **Sign-up was refused at 127.0.0.1, the address in our own README.** Next.js calls that address localhost, and the login service refuses a foreign address. My change of the build command in the README brought it out, the last check found it. Fix: a local run trusts both names, the live server does not.
35. **"I cannot reach the server" although it was there.** The login limiter counted the harmless question "who is logged in?", 100 in ten seconds for one address. Many people in one network would have met it. Fix: that question is not counted, guessing a password still is.

## In the owner's words

**What broke that you remember best? How did you notice it, and how was it fixed?**

During evaluations, Genie added an alternative dish without the user's consent. Improving the prompt initially worked, but the issue resurfaced with another model. We replaced prompt-dependent behaviour with deterministic code-level enforcement, making user approval mandatory regardless of the AI model used.

[His four other answers](../README.md#how-ai-was-used) · [The records of this fault, intent 33](../ARCHITECTURE.md#an-eval-failure)
