# Release steps: foundation to the live link

The live link runs commit f160893. This list says what changes on the server between that commit and `foundation`, and in which order to act. Nothing here happens without the owner's yes.

## What the release needs

| Question | Answer | How it was checked |
| --- | --- | --- |
| Database migrations since f160893 | None. The newest one, `0004_group_order.sql`, is older than f160893 | `git diff --stat f160893..foundation -- drizzle src/db/schema.ts` prints nothing |
| Change of the seeded data | None. Restaurants and dishes are the same files | the same command with `data/twiggy_genie_v1/dishes.json` and `restaurants.json` |
| New environment variables on Vercel | None. The five names stay: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `AICREDITS_API_KEY`, `GEMINI_API_KEY` | every variable name in the code of both commits compared |
| New variables for scripts, typed in front of the command | `DEMO_PASSWORD` and `DEMO_URL` for `npm run demo:accounts`. `SHOTS`, `HIDDEN_BASE_URL`, `HIDDEN_CLOCK_FILE` and `TWIGGY_INSPECTOR_WIRE` for tests only | the same comparison |
| Saved chats from before the release | Stay readable. The state of a chat got optional fields only | `src/agent/state.ts` |
| Login routes | Only sign-up, sign-in, sign-out and get-session are left under `/api/auth`. The rest answers 404 | `tests/server/api.test.ts` |

`npm run db:setup` is therefore not needed for this release.

## Order

1. The owner says yes to the push. The working tree is clean and the checks of `log/claude.md` belong to the commit that is pushed.
2. Merge `foundation` into `main` and push `main` once. Vercel builds and deploys it.
3. In Vercel, see that the deployment is ready and shows the pushed commit. Open the live link once, because Neon sleeps after five idle minutes.
4. Look by hand: guest, one order with its yes, tracking, the profile page. In the Vercel log a fault now shows the route, a request id and the kind of the error.
5. Black-box suite on the live link, about ten minutes because of the real expiry. It leaves test users and orders in the live database:
   `BASE_URL=https://twiggy-genie-abhiram.vercel.app npm run blackbox -- --maxWorkers=1`
6. Race check on Neon. It writes to the live database and removes only the users that it made. In one terminal the built app against Neon on a free port, in the other `BASE_URL=http://localhost:<port> npm run neon:check`. Both need any random value as `BETTER_AUTH_SECRET`.
7. Test logins, with a password that the owner chooses:
   `DEMO_URL=https://twiggy-genie-abhiram.vercel.app DEMO_PASSWORD='<password>' npm run demo:accounts`
   A second run is safe. It puts the food rules back after visitors changed them.
8. Put the three addresses and the password into the README, section "Test logins", commit and push. This is a second push and needs its own yes.
9. Before submission: decide whether the test users of steps 5 and 6 leave the live database. No real user may be deleted.

## If something is wrong

Promote the deployment of f160893 again in Vercel. No migration ran, so the old code works with the same database.
