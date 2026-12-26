# Release steps

For whoever runs the live copy. A release goes from `main` to Vercel, and nothing is pushed without the owner's yes.

## Before the push

1. All checks ran on the commit that will be pushed, and the working tree is clean.
2. Is there a new migration? `git diff --stat <live commit> -- drizzle`. Then `npm run db:setup` runs first, with the address of the live database. The new code may read a column that does not exist yet. A migration only ever adds, so the version that is live keeps working.
3. Is there a new variable? Compare with [.env.example](../.env.example). `MAIL_USER` and `MAIL_APP_PASSWORD` are optional: without them "Forgot your password?" does not appear and all else works.

## The push and after it

1. Push `main` once. Vercel builds and deploys it. See there that the deployment is ready and shows the pushed commit.
2. Look by hand: choose a city as a stranger, one order with its yes, its status, the profile page. In the Vercel log a fault shows the route, a request id and the kind of the error.
3. The hidden tests, once, eleven minutes. They leave test users and orders there, so the address must be named twice:
   `L=https://twiggy-genie-abhiram.vercel.app; HIDDEN_BASE_URL=$L HIDDEN_ALLOW_LIVE=$L node --test tests/hidden/ordering.test.mjs tests/hidden/commerce.test.mjs`
4. The three test logins. A second run is safe and puts the food rules back after visitors changed them:
   `DEMO_URL=https://twiggy-genie-abhiram.vercel.app DEMO_PASSWORD='<the password in the README>' npm run demo:accounts`
5. Test users. `npm run testusers` counts them and changes nothing. `npm run testusers -- --delete --yes` deletes those with a clear mark of our tests, never the ones it is not sure about. The owner decides.

Two checks are only for changes of the database code, and both write to the live database. The live link gives one address 120 test users in ten minutes, so run them one after the other: `BASE_URL=https://twiggy-genie-abhiram.vercel.app npm run blackbox -- --maxWorkers=1` (ten minutes), and `BASE_URL=https://twiggy-genie-abhiram.vercel.app BETTER_AUTH_SECRET=$(openssl rand -hex 32) npm run neon:check` (nine minutes, six of them without any other visit). It deletes its own users.

If something is wrong, promote the last good deployment in Vercel again.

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
