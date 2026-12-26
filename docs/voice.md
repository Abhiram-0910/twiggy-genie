# The voice of Genie

A visitor presses one button and talks. Genie answers aloud, changes the cart, opens pages and orders. Everything about food, prices,
bills and orders comes from the same Genie that answers typed messages. The voice model is only the ears and the mouth.

## How a spoken message travels

1. The page asks `POST /api/voice/session` for a key. The server makes one that works for a single conversation of at most 15 minutes. Model,
   instruction and functions are fixed in it; a browser that sends other instructions is ignored (tried on 25 Dec 2026).
2. The browser talks to Google's Live API (`gemini-4-live`, the name stands only in `src/voice/live.ts`) over one WebSocket.
3. The model has three functions: `ask_genie`, `open_page` with a fixed list of pages, and `stop_listening`. It has none for dishes, prices,
   carts or orders.
4. `ask_genie` brings one clean sentence. The page sends it to `/api/chat` like a typed message, together with the transcript.
5. The chat answers as always. One extra part, `data-say`, holds what is read aloud. For a bill that is a sentence written by code.

| Text | What it is | What it decides |
|---|---|---|
| `message` | "I'm in the mood for biryani." | The wish. The page shows it |
| `heard` | "okay now i am in mood to buy a dosa no no i want biriyani" | Food rules and limits, together with `message`. The stricter one holds |

If a rule was heard that the clean sentence lacks, Genie names it aloud. "What I heard" on the page shows the transcript.

For the eyes there is a third text, the clean sentence in the language that was spoken. Before the page shows it, code compares it with
`message` (`src/voice/shown.ts`): the same dishes, each with the same number, the same other numbers, the same foods to avoid. If they
differ, or a word stands there that code does not know, the page shows `heard`.

## When a spoken answer orders

All of this is checked on the server (`src/voice/yes.ts`, `src/voice/read.ts`). Only words that he was heard to say count, never the clean
sentence of the voice model alone. Any other word in them makes it no yes: "place the order for two" is a change.

| He says | It orders when | Otherwise |
|---|---|---|
| "Place the order", "order it", "confirm the order", "order kar do", "ऑर्डर कर दो", "ఆర్డర్ చేయండి" | The newest bill of this chat stands unchanged on his screen and no other question is open. He may interrupt the reading, and there is no time limit | Without a bill on the screen Genie shows it and asks |
| "Yes", "haan", "हाँ", "అవును" | The same, and Genie has read the bill to its end, right, in the last 20 seconds | Genie reads the question once more, with the dishes, the numbers and the total, and takes the next yes |
| Either, above the budget or ₹2,000 | Never at once. Genie asks a second question aloud and names the words. Only "place the order" answers it | A bare yes brings the second question again |
| Either, after Genie has read the bill wrong | Never. Genie says so, and only a tap orders | |

How the server knows that a bill was read right: the page sends the transcript of the voice to `/api/voice/read`. The server looks in it for
every dish with its number, from three dishes on also for how many there are, for the total, and for the closing question at the end. After a
question in between only the closing question is read again; from three dishes on it names how many there are, and then that is enough. A
number that the sentence does not have counts as wrong.

The confirmation id is still used once, and every other check of an order still runs.

## What leaves the browser

- While the microphone is on, the sound goes from the browser to Google. We do not record or store it. On the free tier Google may use it to improve its
  products, and people may read it. The page says so before the first use.
- Google also gets the names of dishes, and of the kitchens in the city, so that it hears them right, and the answers it reads aloud. It gets no account, no id,
  no text written by a restaurant, and no address, except one that you say yourself ("change my address to ..."). Genie then reads the new one
  back and calls the one before it only "the old one".
- Our server gets the two texts, not the sound. The clean sentence is kept in the chat like a typed message.
- The microphone turns off with the button, with "stop" or "bas", after a minute of silence, and when the tab is hidden.

## Without the live voice

| Case | What happens |
|---|---|
| European Economic Area, United Kingdom, Switzerland (country header of Vercel) | No key, no cleaning step, and no free spare model in the chat: the terms of the free tier do not allow it there |
| Limit reached (12 sessions an hour for a user, 40 for an address), no key, connection fails | The microphone of the browser writes the words down. The free text model turns them into one clean sentence in the field, and the visitor sends it |
| The cleaning step fails as well | The words stay in the field as they were heard |
| The browser has no microphone for the page at all | The button is not there, or one line says so |

In all of these nobody reads the bill aloud. So a bare yes orders nothing, and Genie names the words that do: "place the order" orders the bill
on the screen, as with the live voice.

## What it cannot do

- The server cannot know three things: that the sound was played, who spoke, and that the person meant it. It has a transcript, which
  Google's model writes and the page of the user sends. In a test on 26 Dec with ten bills in four languages this transcript repeated the
  sentence of the code almost letter by letter, so it shows what the model meant to say, not what came out of the loudspeaker.
- So somebody else in the room can order by saying "place the order" while a bill is open. What limits the harm: it must be the whole
  message, it orders only the newest bill, above the budget or ₹2,000 it must be said a second time, and an order can be cancelled for one
  minute. The browser is asked to take the sound of its own loudspeaker out of the microphone.
- The report comes from the page of the logged-in user. Somebody who changes his own page can send a false one, and orders with his own
  account, as he could by tapping.
- The first sound of an answer comes after about six seconds, nearly all of it Genie's own thinking. Two soft notes say at once that he was
  heard.
- Names of dishes can be heard wrong: in one of the two runs below "kadai paneer" became "Chilli Paneer". The bill is read aloud for this reason.
- Code does not read every way to name an allergy. Such a sentence is left to the model, spoken or typed. The known ones stand as expected
  failures in `tests/review/checklist-reading.test.ts`.
- A limit that the transcript has in words ("five hundred") cannot raise an earlier, lower one. The stricter one stays until he types it.
- Free limits: five live sessions at the same time for the whole site, by Google's page. The sixth visitor gets the way without the live voice.
- Pages outside the app, such as the documentation, end the conversation. The cart stays.

## Checks

| Command | What it does |
|---|---|
| `npx vitest run tests/voice` | Rules from both texts, each row of the table above in four languages, the countries, the routes |
| `TWIGGY_DB=pglite NODE_OPTIONS=--import=tsx UI_URL=<app> npx playwright test -c tests/voice/playwright.config.ts` | Whole orders in the browser with a Live server of our own |
| `npm run voice:check` | 40 spoken messages in four languages through the free models. Takes four minutes |

## Measured on 25 Dec 2026

A spoken order in the real page, twice, with a computer voice as the visitor, `gemini-4-live` on the free tier, Claude Haiku as Genie and a
database in memory. He said "a very good dosa, no, no, I want one plate of kadai paneer, and no peanuts please".

| From | To | Seconds |
|---|---|---|
| Start button | listening | 2.5 |
| End of his sentence | two soft notes | 0.2 |
| Wish sent to Genie | bill on the page | 4.0 to 7.2 |
| Bill on the page | first sound of the voice | 0.5 |
| First sound | bill read to its end | 8 to 9 |
| "Yes" understood | order placed | 0.1 to 0.3 |

`npm run voice:check`, free Gemini. The models answer a little differently each time.

| Understood of 10 | English | Hinglish | Hindi | Telugu |
|---|---|---|---|---|
| Live voice | 10 | 9 | 9 | 10 |
| Cleaning step | 10 | 9 | 10 | 10 |

This is the second of two runs. The first gave 36 and 37 of 40; one rule that code missed and three wrong patterns of the check itself were
corrected in between. "Bees nahi tees minute" (twenty, no, thirty minutes) failed three times out of four: the correction stays in the
sentence. The other two misses were a "yes" in mixed script, after which Genie asks again, and a call that ran into its time limit. The check
sends text, not sound, so it says nothing about how well an accent or a noisy room is heard.
