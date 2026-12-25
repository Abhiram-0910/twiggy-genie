import { isClearYes } from '../src/agent/clear-yes';
import { clean } from '../src/voice/clean';
import { LIVE_MODEL, liveToken } from '../src/voice/live';
import { readBoth } from '../src/voice/rules';
import { MESSAGES, type Spoken } from '../tests/voice/messages';

// npm run voice:check [live|clean]: 40 spoken messages as text through both ways that clean a sentence, with free Gemini only.
// live: the instruction and the functions of the voice session itself. clean: the step without the live voice, 12 calls a minute.
const LANGUAGES = ['English', 'Hinglish', 'Hindi', 'Telugu'] as const;
/** Below this a language is called weak. */
const GOOD = 8;
type Result = { spoken: Spoken; understood: string | null; faults: string[] };

function judge(spoken: Spoken, understood: string | null): Result {
  const { heard, has = [], not = [], foods = [], nothing, yes } = spoken;
  if (nothing) return { spoken, understood, faults: understood === null ? [] : ['nothing was said'] };
  if (understood === null) return { spoken, understood, faults: ['no sentence'] };
  const { bans } = readBoth(understood, heard);
  const read = [...bans?.allergens ?? [], ...bans?.unlabelled_allergies ?? []].sort();
  return {
    spoken, understood, faults: [
      ...has.filter((one) => !one.test(understood)).map((one) => `lost ${one.source.split('|')[0]}`),
      ...not.filter((one) => one.test(understood)).map((one) => `kept ${one.source.split('|')[0]}`),
      ...(read.join() === [...foods].sort().join() ? [] : [`rules read: ${read.join() || 'none'}`]),
      ...((isClearYes(understood) && isClearYes(heard)) === Boolean(yes) ? [] : [yes ? 'the yes was lost' : 'became a yes']),
    ],
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function byStep(): Promise<Result[]> {
  return Promise.all(MESSAGES.map(async (spoken, index) => {
    await wait(index * 5_200);
    try {
      return judge(spoken, await clean(spoken.heard));
    } catch (error) {
      return { spoken, understood: null, faults: [`error ${(error as Error).message.slice(0, 60)}`] };
    }
  }));
}

type Message = { setupComplete?: object; toolCall?: { functionCalls: { id: string; name: string; args: { understood?: string } }[] }; serverContent?: { turnComplete?: boolean } };

/** One session for each language, as one user would talk. The text takes the place of the sound. */
async function live(language: Spoken['language']): Promise<Result[]> {
  const mine = MESSAGES.filter((one) => one.language === language);
  const results: Result[] = [];
  let socket: WebSocket | undefined;
  try {
    const line = socket = new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${await liveToken('Bengaluru')}`);
    line.binaryType = 'arraybuffer';
    const send = (message: object) => line.send(JSON.stringify(message));
    let understood: string | null = null;
    let next = Promise.withResolvers<void>();
    line.onopen = () => send({ setup: { model: `models/${LIVE_MODEL}` } });
    line.onclose = ({ code, reason }) => next.reject(new Error(`closed ${code} ${reason}`));
    line.onmessage = ({ data }) => {
      const { setupComplete, toolCall, serverContent } = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data as ArrayBuffer)) as Message;
      if (toolCall) {
        for (const { name, args } of toolCall.functionCalls) if (name === 'ask_genie') understood = args.understood ?? '';
        send({ toolResponse: { functionResponses: toolCall.functionCalls.map(({ id, name }) => ({ id, name, response: { say: 'Okay.' } })) } });
      }
      if (setupComplete || serverContent?.turnComplete) next.resolve();
    };
    await next.promise;
    for (const spoken of mine) {
      understood = null;
      next = Promise.withResolvers();
      send({ realtimeInput: { text: spoken.heard } });
      await Promise.race([next.promise, wait(15_000)]);
      results.push(judge(spoken, understood));
    }
  } catch (error) {
    console.log(`live, ${language}: ${(error as Error).message}`);
    results.push(...mine.slice(results.length).map((spoken) => ({ spoken, understood: null, faults: ['not asked'] })));
  }
  if (socket) socket.onclose = null;
  socket?.close();
  return results;
}

function report(way: string, results: Result[]) {
  console.log(`\n${way}`);
  for (const { spoken, understood, faults } of results) if (faults.length) console.log(`  ${spoken.language}: "${spoken.heard}"\n    -> ${understood === null ? 'nothing' : `"${understood}"`}: ${faults.join('; ')}`);
  for (const language of LANGUAGES) {
    const good = results.filter(({ spoken, faults }) => spoken.language === language && !faults.length).length;
    console.log(`  ${language.padEnd(9)} ${good} of 10 understood${good < GOOD ? '   WEAK' : ''}`);
  }
  console.log(`  Together  ${results.filter(({ faults }) => !faults.length).length} of ${results.length}`);
}

const way = process.argv[2];
await Promise.all([
  way !== 'clean' && Promise.all(LANGUAGES.map(live)).then((all) => report(`The live voice (${LIVE_MODEL})`, all.flat())),
  way !== 'live' && byStep().then((all) => report('The cleaning step without the live voice', all)),
]);
