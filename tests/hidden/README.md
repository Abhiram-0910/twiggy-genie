# Independent ordering tests

The 25 ordering tasks use the contest token endpoint and an MCP client over HTTP. The client lists the advertised tools and uses their schemas to choose argument names. The supplied catalogue provides the fixture facts. Separate commerce checks exercise the price, rating and ETA cutoffs, then follow the order stream to delivery.

Build and start an isolated copy with local PGlite and port 3001, then run the suite in that copy.

```sh
TWIGGY_DB=pglite npm run build -- --webpack
PORT=3001 npm run start -- --hostname 127.0.0.1
```

```sh
node --test --test-concurrency=1 tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs
```

Task 14 waits for the expiry time returned by the actual preview. The commerce stream test otherwise takes four minutes. To step the clock, start the isolated PGlite server with a clock file and its test preload. Use the same absolute file path for the client. Each test that advances the wall clock resets it afterward. Use the default black-box suite for a real-time expiry test.

```sh
clock_file=$(mktemp)
printf '0\n' > "$clock_file"
PORT=3001 HIDDEN_CLOCK_FILE="$clock_file" NODE_OPTIONS=--import=./tests/hidden/server-clock.mjs \
  npm run start -- --hostname 127.0.0.1
```

```sh
HIDDEN_CLOCK_FILE=/path/to/clock-file node --test --test-concurrency=1 tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs
```

On the same production server, `bash tests/hidden/inspector.sh` uses the official Inspector in both protocol eras and records the wire methods. The script prints only test facts and redacts the approval ID. `node tests/hidden/account-smoke.mjs` checks signup, login, profile and basic HTTP protections. [Recorded output](evidence/)

Against a deployed app, name its address twice. The users and orders stay in its database, and without the stepped clock the run takes over ten minutes:

```sh
HIDDEN_BASE_URL=https://app.example HIDDEN_ALLOW_LIVE=https://app.example node --test tests/hidden/ordering.test.mjs
```

The suite creates fresh local test users and places test orders. Stop the server after the run to discard its in-memory state.
