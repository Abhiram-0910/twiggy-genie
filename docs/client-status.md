# Which clients we have tried

The site reads the second column of this table. A client that is not listed shows as "not tried yet".

| Client | Status | How |
| --- | --- | --- |
| MCP Inspector | tried by us, 26 Dec 2026 | Version 2.20.0 against a local build: nine tools found, one order placed and tracked in both protocol eras. `tests/hidden/inspector.sh` |
| Claude Code | tried by us, 27 Dec 2026 | With sign-in: version 2.1.358 on the live link (`c028f8f`), a new account, food rules, Allow, then Claude Code reported Twiggy as connected. With a key, on 26 Dec 2026 (`063a081`): found a dish, showed the bill, ordered after the yes, tracked the order and cancelled it |
| Claude (claude.ai) | tried by us, 27 Dec 2026 | The owner added a custom connector on the live link (`c028f8f`), signed in and ordered one dish for ₹272 at 10:11 pm, then tracked it. The same chat made 25 more calls. A peanut dish, an egg dish, a closed kitchen, a made-up bill id, a cart changed after the bill, a total above ₹300, an allergy sent as a kitchen request and somebody else's order were all refused. The desktop app was not tried |
| ChatGPT (web) | tried by us, 27 Dec 2026 | The owner added a custom MCP server with OAuth on the live link (`c028f8f`), signed in and ordered one dish for ₹272 at 10:17 pm, then tracked it |
| Gemini CLI | tried by us, 27 Dec 2026 | The owner used it on the live link (`c028f8f`) with a Gemini API key of the owner's own: search, cart, bill, one dish ordered for ₹272 at 10:30 pm, then tracked. A late cancel was refused. After the bill Gemini called `place_order` without asking in words. Gemini CLI may go straight from the bill to the order. Do not allow place_order before you have read the bill, and never choose to always allow it. |
| Twiggy web chat | tried by us, 26 Dec 2026 | On the live link (`063a081`) as a new guest: the brief's sentence, a bill for one dosa at ₹272, "make it two" for ₹544, yes by the button, order placed |
