# Release steps: foundation to the live link

The live link runs commit 0c8b070, deployed on 24 December 2026 at 15:46 UTC. Vercel shows it under its old id, d3eb800; [why the ids changed](evals.md#old-and-new-commit-ids). This list says what changes on the server between that commit and `foundation`, and in which order to act. No step happens without the owner's yes.

## What the next release needs

| Question | Answer | How to check |
| --- | --- | --- |
| Database migrations | None | `git diff --stat 0c8b070..foundation -- drizzle` prints nothing |
| Change of the seeded data | None | the same with `data/twiggy_genie_v1` |
| Environment variables on Vercel | The same five: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `AICREDITS_API_KEY`, `GEMINI_API_KEY` | the code since 0c8b070 reads no new name |
| Saved chats and carts | Stay readable. The price limit of a chat is one more field in the JSON of `cart.asked_for` | `src/domain/guard.ts`, `splitRules` |

`npm run db:setup` is not needed for this release.

## Order

1. All checks ran on the commit that will be pushed, and `log/claude.md` holds their results. The working tree is clean. The owner says yes to the push.
2. Merge `foundation` into `main` and push `main` once. Vercel builds and deploys it.
3. In Vercel, see that the deployment is ready and shows the pushed commit.
4. Look by hand: choose a city as a stranger, one order with its yes, tracking, the profile page. In the Vercel log a fault shows the route, a request id and the kind of the error.
5. The hidden tests, once, on the live link. They leave test users and orders there. [How to run them](../tests/hidden/README.md)
6. Three test logins with a password that is used nowhere else, because it will stand in the public README:
   `DEMO_URL=https://twiggy-genie-abhiram.vercel.app DEMO_PASSWORD='<password>' npm run demo:accounts`
   A second run is safe. It puts the food rules back after visitors changed them.
7. The addresses and the password stand in the README, section "Test logins". If they are added after step 2, that is one more push with its own yes.
8. Test users. `npm run testusers` counts them and changes nothing. `npm run testusers -- --delete --yes` deletes those with a clear mark of our tests, never the ones it is not sure about. The owner decides.

Two checks are only for changes of the database code, and both write to the live database: `BASE_URL=https://twiggy-genie-abhiram.vercel.app npm run blackbox -- --maxWorkers=1` (ten minutes), and `npm run neon:check` with the built app on the same database, `BASE_URL=http://localhost:<port>`.

## If something is wrong

Promote the deployment that Vercel shows as d3eb800 again. No migration ran, so the old code works with the same database.
