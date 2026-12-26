# Release steps: foundation to the live link

**This release is done.** The live link runs commit 063a081, pushed on 26 December 2026 at 13:12 UTC, with both migrations and without the two mail variables. The list says what changed on the server since 6988170, and in which order to act. It is kept as the pattern for the next one. No step happens without the owner's yes.

## What the next release needs

| Question | Answer | How to check |
| --- | --- | --- |
| Database migrations | Two: `0005_user_language` (one column on `user`) and `0006_sent_mail` (one table). Both only add, so the version that is live now keeps working with them | `git diff --stat 6988170 -- drizzle` |
| Change of the seeded data | None | the same with `data/twiggy_genie_v1` |
| Environment variables on Vercel | The same five, and two new ones, Production only: `MAIL_USER`, `MAIL_APP_PASSWORD`. Without the two, "Forgot your password?" does not appear and all else works | `.env.example` |
| Saved chats and carts | Stay as they are | the new field on a cart row may be missing, `src/domain/guard.ts` |
| Addresses | The order page moves from `/` to `/order`. `/` and the old `/chat` lead there; group links, `/mcp` and all API routes stay | `tests/ui/wish.spec.ts` |

**`npm run db:setup` must run before the push**, with the address of the live database. The new code reads the column `language` for every logged-in user, so without the migration the chat fails.

## Order

1. All checks ran on the commit that will be pushed, and `log/claude.md` holds their results. The working tree is clean. The owner says yes to the push.
2. Merge `foundation` into `main` and push `main` once. Vercel builds and deploys it.
3. In Vercel, see that the deployment is ready and shows the pushed commit.
4. Look by hand: choose a city as a stranger, one order with its yes, tracking, the profile page. In the Vercel log a fault shows the route, a request id and the kind of the error.
5. The hidden tests, once, on the live link, eleven minutes. They leave test users and orders there, so the address must be named twice:
   `L=https://twiggy-genie-abhiram.vercel.app; HIDDEN_BASE_URL=$L HIDDEN_ALLOW_LIVE=$L node --test tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs`
6. Three test logins with a password that is used nowhere else, because it will stand in the public README:
   `DEMO_URL=https://twiggy-genie-abhiram.vercel.app DEMO_PASSWORD='<password>' npm run demo:accounts`
   A second run is safe. It puts the food rules back after visitors changed them.
7. The addresses and the password stand in the README, section "Test logins". If they are added after step 2, that is one more push with its own yes.
8. Test users. `npm run testusers` counts them and changes nothing. `npm run testusers -- --delete --yes` deletes those with a clear mark of our tests, never the ones it is not sure about. The owner decides.

Two checks are only for changes of the database code, and both write to the live database. The live link gives one address 120 test users in ten minutes, so run them one after the other: `BASE_URL=https://twiggy-genie-abhiram.vercel.app npm run blackbox -- --maxWorkers=1` (ten minutes), and `BASE_URL=https://twiggy-genie-abhiram.vercel.app BETTER_AUTH_SECRET=$(openssl rand -hex 32) npm run neon:check` (nine minutes, six of them without any other visit). It deletes its own users.

## Make the repository public

Only the owner does this, after the push and its live checks. The commands need `gh`, logged in as the owner of the repository.

1. Description and topics. This changes nothing about who can see the repository:

   ```sh
   gh repo edit Abhiram-0910/twiggy-genie \
     --description "Order food by chat from any AI assistant over MCP. Diet, allergy and budget rules are checked in code before every order. A demo: no real food is delivered." \
     --homepage "https://twiggy-genie-abhiram.vercel.app" \
     --add-topic mcp,mcp-server,ai-agent,food-ordering,nextjs,typescript,postgres,guardrails
   ```

2. The switch. From here on everybody can read the code, all commits with the mail address of their author, and the logs of GitHub Actions:

   ```sh
   gh repo edit Abhiram-0910/twiggy-genie --visibility public --accept-visibility-change-consequences
   ```

3. See that it worked. The first line must say `PUBLIC`, the second `200`, without any login:

   ```sh
   gh repo view Abhiram-0910/twiggy-genie --json visibility -q .visibility
   curl -s -o /dev/null -w '%{http_code}\n' https://github.com/Abhiram-0910/twiggy-genie
   ```

To take it back: `gh repo edit Abhiram-0910/twiggy-genie --visibility private --accept-visibility-change-consequences`. Copies that somebody made in between stay public.

## If something is wrong

Promote the last good deployment again: today that is the one of 6988170, before it d3eb800 (the old id of 0c8b070, [why the ids changed](evals.md#old-and-new-commit-ids)). The two migrations only added a column and a table, so the old code works with the same database.
