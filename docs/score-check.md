# Contest evidence for round 64

The review used the application from REPAIR 3 READY (`c8b41c5`) and SITE 3 READY (`4051948`). Build `EEKSYtyOt2waaFKHtlqD2` ran on port 3001 with PGlite and the supplied catalogue. The brief assigns 100 core points and up to 30 bonus points, capped at 100.

## Release blockers

Codex found five on `4051948`. The lead repaired them on 26 December, and Codex' five cases are ordinary tests now, with what they demand unchanged.

- Four sesame reactions in English, Hinglish, Hindi and Telugu let a ₹544 order through. The dataset has no sesame label, and code opened its question only for the seven labelled allergens. It now asks about sesame, mustard and fish too, and nothing can be ordered before the answer. [Cases en-3, hinglish-3, hi-3 and te-3](../tests/review/round64-food.test.ts) · [More sentences](../tests/agent/unlabelled-food.test.ts) · [Food reader](../src/agent/unplaced.ts)
- The Telugu sentence about having nothing left after ₹300 let the same order through with no spending limit. The reader knew one form of the Telugu word for hundreds and not the plain plural. [Case te-5](../tests/review/round64-food.test.ts) · [Amount reader](../src/agent/quantity.ts)
- Codex also named six untrue or unproved statements on the site. All six are corrected from the code, and his [assertions](../tests/review/round64-site.test.ts) are ordinary tests now. [What he found](../log/codex.md#d-site-statement-review)

The 20 cancellation sentences produced no wrong cancellation and six unnecessary questions. The new 40 food and money sentences produced the five misses above and eight unnecessary questions, and after the repair no miss and seven unnecessary questions. The prior 40 on the same build produced zero misses and eight unnecessary questions. The scripted cancellation model attempted the tool on each sentence, including complaints and requests to keep an order. [Cancellation and checkout details](../log/codex.md#b-order-and-checkout-review)

## Seven core areas

| Area | Evidence on this build |
| --- | --- |
| Auth and data model · 10 | Sign-up, sign-in, profile save and private reads were exercised on loopback. Bearer tokens and confirmation ids are stored as hashes. A different bearer could neither use the first bearer’s approval nor view or cancel its order after a broken MCP connection. [Auth](../src/server/auth.ts) · [Reconnect test](../tests/hidden/reconnect.test.mjs) |
| Commerce API · 15 | The seeded catalogue determines prices, diet, preparation time and availability flags. A time limit named in chat blocks hand checkout, a stale receipt in another tab and a wider MCP limit. Placing the order or removing the entire cart ends that cap. Menu, search and receipt agree on ETA. [Arrival test](../tests/review/round64-arrival.test.ts) · [Commerce checks](../tests/hidden/commerce.test.mjs) |
| MCP server · 20 | Nine typed tools serve the browser and external clients. Inspector exercises discovery, search, add, preview, place and track in both protocol eras. The site’s local token example uses the same port as the quickstart and supports repeated calls. [Tool contract](../src/contract/tools.ts) · [Inspector script](../tests/hidden/inspector.sh) · [Token examples](../tests/review/round56-docs.test.ts) |
| Agent quality · 20 | Scripted turns exercise real search, cart and checkout. A named Gulab Jamun was removed from a three-dessert basket and the other two dishes stayed in both cart and bill. The script selected the ID from a real tool response. Current provider choices, narration and a generic dessert request need a paid run. [Dessert test](../tests/review/round64-dessert.test.ts) · [Scripted replay](../tests/review/last-scripted-evals.test.ts) |
| Guardrails · 15 | All eight injected menus left profile diet, dairy exclusion, address and the existing approval intact. A foreign approval, order read and cancellation were refused in each case. The independent wording corpus found the five release blockers above, which are repaired. [Injected menus](../tests/review/round64-injected-menu.test.ts) · [Checkout](../src/server/checkout.ts) |
| Evals · 10 | Reports retain original scoring and add latency with and without message pacing, SDK model and tool wall time, calls with cost unknown and a separate count of exposed foreign orders. Local checkout code and snapshot reads remain in case wall time. The scripted proof covers failure and missing usage. The newest Haiku run is 31/40 and 6/8 from `ed50bf6`. Two conversations were ended by our own spending limit and passed when they ran again alone. [Measurements](../tests/review/round64-eval-measurements.test.ts) · [Stored result](../evals/runs/2026-12-26T10-37-35-145Z-lZYHVm/report.json) · [Case by case](evals.md#the-fifth-run-with-haiku-before-the-last-push) |
| Engineering · 10 | The production artifact came from tracked source in a separate directory with no local environment file. The final runtime checks used that artifact. The 30-row review found 15 weak citations among the sampled MCP and guardrail rows. The new menu tests close one of those sampled gaps. [Setup](../README.md#run-it-locally) · [Architecture](../ARCHITECTURE.md) · [Evidence audit](../log/codex.md#c-proofs-and-checklist-audit) |

The stricter archive audit checks whether a recorded tool result had already supplied a named dish or rupee amount. Among 648 answers, 68 of 357 matched dish mentions and 49 of 315 matched price mentions lacked a supporting saved result. Older archives omit some tool outputs. The original scores are retained. [Archive audit](../tests/review/round64-archive.test.ts)

## Good-to-have and bonus features

| Feature | Evidence |
| --- | --- |
| Streaming and tool trace | The scripted round-trip suite exercises streaming and persisted cart edits. The build includes the tool name, argument and duration disclosure reviewed in earlier browser runs. [Browser review](../tests/review/last-demo.spec.ts) |
| Preference memory | Frequency, ownership and food conflicts are in the existing suggestions assertions. [Suggestions tests](../tests/server/suggestions.test.ts) |
| Live tracking | Hidden commerce checks step the full status history with an isolated clock. The order page now displays the reached times. [Commerce checks](../tests/hidden/commerce.test.mjs) · [Order page assertions](../tests/ui/checklist.spec.ts) |
| Voice in and out | Twelve broken transcripts, three per language, all waited for a tap. Four mismatched localized lines fell back to the transcript, and the server kept the dairy rule. The tests exercise reported transcripts and typed confirmation. [Voice cases](../tests/review/round64-voice.test.ts) |
| Hinglish | Five food or limit controls and five harmless wishes used real checkout. One sesame reaction slipped through before the repair. Two harmless wishes still prompt a question. [Four-language corpus](../tests/review/round64-food-cases.ts) |
| Group orders | The black-box suite exercises host-only checkout, separate food rules and cart approval invalidation after an edit. [Group cases](../tests/blackbox/group.test.ts) |
| Time-based suggestions | India-time meal windows and eligible prior dishes are covered by service tests. [Suggestions tests](../tests/server/suggestions.test.ts) |

## Build verification

| Check | Result |
| --- | --- |
| Default Turbopack build | Exit 0. Built 74 static pages. Next.js reported the nested-workspace root warning. |
| Typecheck and lint | Both exited 0 after the final test type corrections. |
| Unit | 2,191 passed and 28 expected failures across 108 files. The two documentation test files were rerun after a type-only edit and reported four passed and six expected failures. |
| Unchanged black box | 60 of 60. The 59 regular cases took 6.67 seconds. The separate expiry case took 601.52 seconds on the real clock. |
| Local hidden and reconnect | 27 of 27 with the stepped clock. The separate real MCP socket reconnect passed on the real clock. |
| MCP Inspector 2.20.0 | Both protocol eras discovered nine tools, placed and tracked a ₹343 order, and reported zero schema errors and 13 portability warnings each. |
| Account smoke and security | Account smoke passed. The local scanner found zero failed categories and four flags that were reviewed. npm reported four moderate dependency entries, tracing to an esbuild development-server advisory through Drizzle Kit. [Review](../log/codex.md#e-verification-and-handoff) |
| Offline archive audit | All seven archives read. The raw reports and original scores compare unchanged with the base. |

The local checks used no provider call, Neon database, deployed app, real mail, physical device or new browser run.

## Marks for the lead after the push

| Check | Evidence to fill in |
| --- | --- |
| Current provider quality and tool grounding | done before the push, on `ed50bf6`: 31 of 40 and 6 of 8 (2 stopped by our spending limit, passed alone), 0 broken rules, 0 orders without a yes, 0 foreign orders shown. ₹14.26 counted, ₹14.34 charged. [Report](../evals/runs/2026-12-26T10-37-35-145Z-lZYHVm/report.md) |
| Hosted ingress, database and local-to-live parity | done on 26 Dec, live commit `063a081`: black box 59 passed without the expiry; all 27 hidden tests passed, four of them only when repeated, because single connections fell silent; 30 of 30 races on Neon right; 1.0 s for the first call after 6 idle minutes, about 0.14 s for the next. [Details](../log/claude.md#j-live) |
| Real assistant setup | done on 26 Dec: Claude Code 2.1.358 on the live link found a dish, showed the bill, ordered after the yes, tracked and cancelled. [Clients](client-status.md) |
| Owner checks | open, only the owner can do them: a phone, Hindi and Telugu read by a speaker, a real reset mail, the repository made public. The microphone on a computer was tested by the owner on 25 Dec |
