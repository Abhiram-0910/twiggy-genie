import { randomUUID } from 'node:crypto';
import type { Page, WebSocketRoute } from '@playwright/test';
import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { answerIn } from '@/agent/answer';
import { single } from '@/agent/models';
import type { GenieMessage, ProfileInput } from '@/contract';
import { listOrders } from '@/server/orders';
import { loadProfile } from '@/server/users';
import { messageSchema } from '@/voice/input';
import { markRead, readSchema } from '@/voice/read';
import { fakeModel, type Script } from '../agent/fake';
import { must, newUser } from '../server/helpers';

type Call = { understood: string; heard?: string; shown?: string; language?: string };

/**
 * A Live server of our own, in the shape of the messages that gemini-4-live sent on 25 Dec 2026. It hears what the test says and reads
 * aloud what it is given, with 200 ms of sound. The agent with a scripted model, the rules and the database are the real ones.
 */
export async function liveWorld(page: Page, scripts: Script[], over: Partial<ProfileInput> = {}) {
  const user = await newUser(over);
  const profile = (await loadProfile(user.id))!;
  const sent: object[] = [];
  const reads: { read: boolean }[] = [];
  const said: string[] = [];
  let google: WebSocketRoute | null = null;
  let closed = 0;
  let sound = 0;
  /** How the voice says what it was given, and whether it gets to the end. `long`: Google is done, and the sound still plays for 4 s. */
  const voice = { says: (text: string) => text, holds: false, late: false, long: false };
  let later = () => {};
  const tell = (message: object) => google!.send(JSON.stringify(message));

  await page.addInitScript(() => localStorage.setItem('twiggy_voice_agreed', 'yes'));
  await page.route('**/api/voice/session', (route) => route.fulfill({ json: route.request().method() === 'GET' ? { ok: true, live: true } : { ok: true, token: 'auth_tokens/test', model: 'gemini-4-live' } }));
  await page.route('**/api/voice/read', async (route) => {
    const result = must(await markRead(user.id, readSchema.parse(route.request().postDataJSON())));
    reads.push(result);
    return route.fulfill({ json: result });
  });
  await page.route('**/api/chat', async (route) => {
    const input = messageSchema.parse(route.request().postDataJSON());
    sent.push(input);
    const taken = await answerIn({ userId: user.id, profile, input, brain: single(fakeModel(scripts.shift() ?? [])) });
    if (!taken.ok) throw new Error(JSON.stringify(taken));
    const response = createUIMessageStreamResponse({
      stream: createUIMessageStream<GenieMessage>({
        async execute({ writer }) {
          writer.write({ type: 'start', messageId: randomUUID() });
          const turn = await taken.play((part) => writer.write(part));
          if (turn.say) writer.write({ type: 'data-say', data: turn.say, transient: true } as never);
          writer.write({ type: 'finish', messageMetadata: turn.usage });
        },
      }),
    });
    return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });

  function read(text: string) {
    said.push(text);
    const words = voice.says(text);
    tell({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(24_000 * (voice.holds || voice.long ? 4 : 0.2) * 2, 1).toString('base64') } }] } } });
    tell({ serverContent: { outputTranscription: { text: words.slice(0, 20) } } });
    tell({ serverContent: { outputTranscription: { text: words.slice(20) } } });
    if (voice.holds) return;
    tell({ serverContent: { generationComplete: true } });
    tell({ serverContent: { turnComplete: true } });
  }
  await page.routeWebSocket(/generativelanguage\.googleapis\.com/, (socket) => {
    google = socket;
    socket.onMessage((data) => {
      const message = JSON.parse(String(data)) as { setup?: object; realtimeInput?: object; toolResponse?: { functionResponses: { response: { say?: string } }[] } };
      if (message.setup) tell({ setupComplete: {} });
      if (message.realtimeInput) sound += 1;
      const say = message.toolResponse?.functionResponses[0]?.response.say;
      if (say && voice.late) later = () => read(say);
      else if (say) read(say);
    });
    socket.onClose(() => { closed += 1; });
  });

  const call = (name: string, args: object) => {
    const id = randomUUID();
    tell({ toolCall: { functionCalls: [{ id, name, args }] } });
    return id;
  };
  return {
    user, sent, reads, said, voice, tell, call,
    closed: () => closed,
    /** With `voice.late`: now the sound of the last answer comes. */
    speakNow: () => later(),
    /** The model answers small talk by itself, without Genie. */
    chats: (heard: string) => {
      tell({ serverContent: { inputTranscription: { text: heard } } });
      tell({ serverContent: { outputTranscription: { text: 'I only help with food.' } } });
      tell({ serverContent: { turnComplete: true } });
    },
    /** Google ends the connection, as it does at a limit. */
    drop: () => google!.close({ code: 1011 }),
    sound: () => sound,
    /** He says something; the voice model cleans it and calls Genie. */
    hears: ({ understood, heard = understood, shown = understood, language = 'English' }: Call) => {
      tell({ serverContent: { inputTranscription: { text: heard } } });
      return call('ask_genie', { understood, shown, language });
    },
    orders: async () => must(await listOrders(user.id)).orders,
  };
}
