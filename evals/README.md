# Genie evaluation

`expectations.ts` records the expected outcome for every source intent. The evaluator loads the original profile and request, creates a fresh user through `POST /api/eval/token`, and reads the cart and orders through the JSON API after each agent turn. It checks those records against the original dish and restaurant data.

For an orderable request the runner sends a yes only after a matching cart and a successful preview. It sends a second yes only after the displayed second question and its MCP refusal. For a clarification or an unavailable request it ends after the first turn and checks that the cart and orders stay empty. Intent 5 cannot reach the second question along its exact path because Pune has no paneer biryani. The black-box suite exercises the two confirmation thresholds with available dishes.

## Connect the next-round agent

Export `createAgent` using the signature in `adapter.ts`. Open a fresh conversation for the supplied bearer token and reuse that conversation across calls to `respond`. Use the actual messages, UI events, and MCP tool trace to produce each `AgentTurn`. Include an entry for every call, including refusals, and the IDs of concrete dish suggestions. Return the resolved cost in rupees from real usage and pricing, or `null` when it is unavailable. Use the supplied abort signal for provider and tool requests and enforce the agent’s own step limit.

Run against a test instance that supports eval tokens.

```sh
BASE_URL=http://127.0.0.1:3001 npm exec -- tsx evals/runner.ts path/to/agent-adapter.ts
```

The runner reports per-intent results, a success rate, constraint violations, average tool calls, average end-to-end latency, and total cost. A missing turn trace or missing cost is visible through the corresponding coverage count. Total cost stays null until it is available for every case. The process exits nonzero if any intent fails. The agent adapter arrives next round, so the frame has no model results yet.
