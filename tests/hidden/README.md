# Independent ordering tests

These 15 tasks use the contest token endpoint and an MCP client over HTTP. The client lists the advertised tools and uses their schemas to choose argument names. The supplied catalog provides the fixture facts. The suite accepts a clear refusal for an unsupported variation and checks that an accepted variation preserves the requested quantity or limit.

Build and start an isolated copy with local PGlite and port 3001, then run the suite in that copy.

```sh
TWIGGY_DB=pglite npm run build -- --webpack
PORT=3001 npm run start -- --hostname 127.0.0.1
```

```sh
node --test --test-concurrency=1 tests/hidden/ordering.test.mjs
```

Task 14 waits for the expiry time returned by the actual preview. To run it without that wait, start the isolated PGlite server with a clock file and its test preload. Use the same absolute file path for the client. The preload advances the server's wall clock near the end of task 14 and the task resets it afterward. The build and database are the same in both modes.

```sh
clock_file=$(mktemp)
printf '0\n' > "$clock_file"
PORT=3001 HIDDEN_CLOCK_FILE="$clock_file" NODE_OPTIONS=--import=./tests/hidden/server-clock.mjs \
  npm run start -- --hostname 127.0.0.1
```

```sh
HIDDEN_CLOCK_FILE=/path/to/clock-file node --test --test-concurrency=1 tests/hidden/ordering.test.mjs
```

The suite creates fresh local test users and places test orders. Stop the server after the run to discard its in-memory state.
