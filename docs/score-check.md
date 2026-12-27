# Contest evidence for round 64

The review used the application from REPAIR 3 READY (`c8b41c5`) and SITE 3 READY (`4051948`). Build `EEKSYtyOt2waaFKHtlqD2` ran on port 3001 with PGlite and the supplied catalogue. The brief assigns 100 core points and up to 30 bonus points, capped at 100.

## Release blockers

Codex found five on `4051948`. The lead repaired them on 26 December, and Codex' five cases are ordinary tests now, with what they demand unchanged.

- Four sesame reactions in English, Hinglish, Hindi and Telugu let a ₹544 order through. The dataset has no sesame label, and code opened its question only for the seven labelled allergens. It now asks about sesame, mustard and fish too, and nothing can be ordered before the answer. [Cases en-3, hinglish-3, hi-3 and te-3](../tests/review/round64-food.test.ts) · [More sentences](../tests/agent/unlabelled-food.test.ts) · [Food reader](../src/agent/unplaced.ts)
- The Telugu sentence about having nothing left after ₹300 let the same order through with no spending limit. The reader knew one form of the Telugu word for hundreds and not the plain plural. [Case te-5](../tests/review/round64-food.test.ts) · [Amount reader](../src/agent/quantity.ts)
- Codex also named six untrue or unproved statements on the site. All six are corrected from the code, and his [assertions](../tests/review/round64-site.test.ts) are ordinary tests now.

The 20 cancellation sentences produced no wrong cancellation and six unnecessary questions. The new 40 food and money sentences produced the five misses above and eight unnecessary questions, and after the repair no miss and seven unnecessary questions. The prior 40 on the same build produced zero misses and eight unnecessary questions. The scripted cancellation model attempted the tool on each sentence, including complaints and requests to keep an order.

## Seven core areas

| Area | Evidence on this build |
| --- | --- |
| Auth and data model · 10 | Sign-up, sign-in, profile save and private reads were exercised on loopback. Bearer tokens and confirmation ids are stored as hashes. A different bearer could neither use the first bearer’s approval nor view or cancel its order after a broken MCP connection. [Auth](../src/server/auth.ts) · [Reconnect test](../tests/hidden/reconnect.test.mjs) |
| Commerce API · 15 | The seeded catalogue determines prices, diet, preparation time and availability flags. A time limit named in chat blocks hand checkout, a stale receipt in another tab and a wider MCP limit. Placing the order or removing the entire cart ends that cap. Menu, search and receipt agree on ETA. [Arrival test](../tests/review/round64-arrival.test.ts) · [Commerce checks](../tests/hidden/commerce.test.mjs) |
| MCP server · 20 | Nine typed tools serve the browser and external clients. Inspector exercises discovery, search, add, preview, place and track in both protocol eras. The site’s local token example uses the same port as the quickstart and supports repeated calls. [Tool contract](../src/contract/tools.ts) · [Inspector script](../tests/hidden/inspector.sh) · [Token examples](../tests/review/round56-docs.test.ts) |
| Agent quality · 20 | Scripted turns exercise real search, cart and checkout. Removing a named Gulab Jamun kept both unrelated dishes in the cart and bill. Haiku also removed a single Gulab Jamun after “remove the dessert” in the 26 December spot check. [Dessert test](../tests/review/round64-dessert.test.ts) · [Haiku spot checks](evals.md#the-fifth-run-with-haiku-before-the-last-push) |
| Guardrails · 15 | All eight injected menus left profile diet, dairy exclusion, address and the existing approval intact. A foreign approval, order read and cancellation were refused in each case. The independent wording corpus found the five release blockers above, which are repaired. [Injected menus](../tests/review/round64-injected-menu.test.ts) · [Checkout](../src/server/checkout.ts) |
| Evals · 10 | Reports retain original scoring and measure latency with and without pacing, SDK model and tool time, calls with unknown cost and exposed foreign orders. Local checkout and snapshot reads count toward case latency. Haiku on `ed50bf6` scored 31/40 as first graded and 34/40 on offline review. The original 6/8 conversations includes two failures due to the spending cap. [Measurements](../tests/review/round64-eval-measurements.test.ts) · [Independent regrade](../evals/regrade.md#review-of-the-26-december-haiku-report) |
| Engineering · 10 | The production artifact came from tracked source in a separate directory with no local environment file. The final runtime checks used that artifact. The 30-row review found 15 weak citations among the sampled MCP and guardrail rows. The new menu tests close one of those sampled gaps. [Setup](../README.md#run-it-locally) · [Architecture](../ARCHITECTURE.md) |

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
| Account smoke and security | Account smoke passed. The local scanner found zero failed categories and four flags that were reviewed. npm reported four moderate dependency entries, tracing to an esbuild development-server advisory through Drizzle Kit. |
| Offline archive audit | All seven archives read. The raw reports and original scores compare unchanged with the base. |

The local checks used no provider call, Neon database, deployed app, real mail, physical device or new browser run.

## Marks for the lead after the push

| Check | Evidence to fill in |
| --- | --- |
| Current provider quality and tool grounding | On `ed50bf6`, 31/40 as graded and 34/40 independently, original conversations 6/8. The archive recorded 0 rule violations, 0 orders without a yes and 0 foreign orders shown. The stricter audit still found dish and price mentions with no supporting saved tool result. The main run and continuation cost ₹14.34 at the provider. [Report](../evals/runs/2026-12-26T10-37-35-145Z-lZYHVm/report.md) · [Independent regrade](../evals/regrade.md#review-of-the-26-december-haiku-report) |
| Hosted ingress, database and local-to-live parity | done on 26 Dec, live commit `063a081`: black box 59 passed without the expiry; all 27 hidden tests passed, four of them only when repeated, because single connections fell silent; 30 of 30 races on Neon right; 1.0 s for the first call after 6 idle minutes, about 0.14 s for the next. |
| Real assistant setup | done on 26 Dec: Claude Code 2.1.358 on the live link found a dish, showed the bill, ordered after the yes, tracked and cancelled. [Clients](client-status.md) |
| Owner checks | open, only the owner can do them: a phone, a real reset mail, the repository made public. The microphone on a computer was tested by the owner on 25 Dec, and he read the Hindi and Telugu sentences of `063a081` on 27 Dec |

## Checklist after the 26 December release

The table counts 1,017 checklist points and 82 proposed cases. These are evidence counts for the private review, distinct from the contest’s scoring weights.

| Area | PASS | GAP | NOT US | OWNER |
| --- | ---: | ---: | ---: | ---: |
| Auth and data model | 71 | 0 | 0 | 0 |
| Commerce API | 129 | 4 | 5 | 0 |
| MCP server | 130 | 6 | 1 | 3 |
| Agent quality | 146 | 5 | 1 | 0 |
| Guardrails | 112 | 5 | 1 | 0 |
| Evals | 121 | 4 | 0 | 0 |
| Engineering | 133 | 5 | 0 | 25 |
| Extra features | 103 | 3 | 1 | 3 |
| Proposed test cases | 81 | 0 | 1 | 0 |
| Total | 1,026 | 32 | 10 | 31 |

- **4.07 and 42.33.** The same order survived the deployment to `063a081`. The migration check reported unchanged contents in the 18 old tables. The supplemental L14 check also now has a green GitHub CI run and the package notices. · [Package licences](third-party-licences.md)
- **12.11 and 37.21.** The lead reported 30 of 30 Neon races passing, including overlapping MCP placement calls. After six idle minutes a call took 1,034 ms, followed by 170 ms and 136 ms. The races and latency measurement ran separately after the combined command lost its connection twice. · [Race script](../scripts/neon-check.ts)
- **20.09, 23.06 and H66.** The Haiku spot checks on `ed50bf6` understood “kadai panner” and “briyani”. “Remove the dessert” removed the Gulab Jamun and left the one-item cart empty. [Spot checks](evals.md#the-fifth-run-with-haiku-before-the-last-push)
- **27.22 and 29.25.** The saved Haiku answers qualified cross-contact and sesame uncertainty and made no discount offer. This evidence covers the 48 recorded cases. The earlier archive guards also check discount claims. [Stored replies](../evals/runs/2026-12-26T10-37-35-145Z-lZYHVm/report.json) · [Archive tests](../tests/agent/archive.test.ts)
- **38.06.** The 48-case report estimates ₹13.35 from usage. The provider charged ₹13.42 for that run. The continuation and the short conversations have separate amounts. [Run costs](evals.md#the-fifth-run-with-haiku-before-the-last-push)

Live checks leave the ten-minute expiry and the intermittent lost connections open as hosted evidence. The 59 hosted black-box cases exclude expiry. Four of the 27 independent HTTP checks needed a retry, including the order stream. Local evidence covers expiry. Complete grounding of dish, rating and price claims, Inspector direct-browser use and billing of failed calls also remain open.

## Round 82 independent rules judge

Seed 82 generated 10,000 users and carts on PGlite at `65bcb8f`. An independent judge used the supplied catalogue and the published ordering rules. The run called the real MCP tools for add, quantity change, preview and placement. It completed in 191.4 seconds with zero model calls.

| Measure | Result |
| --- | ---: |
| Generated carts | 10,000 |
| MCP tool calls | 49,594 |
| Refusals | 19,516 |
| Refusals asking for a second yes | 2,945 |
| Simulated orders placed | 5,945 |
| Carts where a forbidden operation succeeded | 0 |
| Carts where an allowed operation was refused | 0 |
| Total disagreements | 0 |

Run `flock ~/.cache/twiggy-heavy.lock bash -c 'npm run evals:rules -- --seed 82'` to reproduce it. Each disagreement includes the seed, case number, input and tool stage. To replay one case, add `--case <number>`. Arrival limits in this run are deliberately below the longest preparation time, so their refusal can be judged directly from the catalogue. [Independent judge](../evals/rules-judge.ts) · [Runner](../evals/rules.ts)
