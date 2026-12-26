/** The live conversation in the browser: microphone to Google, voice back, and three functions. It knows nothing of the page. */

const ADDRESS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
/** Google sends sound with this many samples a second. */
const VOICE_RATE = 24_000;
const SILENCE_MS = 60_000;
/** The transcript comes in pieces with no fixed place beside the call. It counts as whole after a short quiet. */
const TRANSCRIPT_MS = 1_000;
const QUIET_MS = 200;
const READY_MS = 10_000;

export type LivePhase = 'listening' | 'thinking' | 'speaking';
/** `stop`: the user said so. `silence`: nothing for a minute. `lost`: the connection broke or a limit was reached. */
export type LiveEnd = 'stop' | 'silence' | 'lost';
export type LiveHooks = {
  /** One spoken message. Resolves with the words to read aloud, or null when it was not sent, because `wanted` had turned false: he went on talking or ended the talk. */
  ask: (message: { understood: string; heard: string; /** Only for the eyes. It never reaches the server. */ shown: string; language: string }, wanted: () => boolean) => Promise<string | null>;
  open: (page: string) => void;
  phase: (phase: LivePhase) => void;
  /** What was said since the last answer, while it is said. */
  hearing: (text: string) => void;
  /** How loud he speaks right now, 0 to 1. */
  level: (loud: number) => void;
  /** An answer was read to its end, and nobody interrupted it. */
  read: (said: string) => void;
  end: (why: LiveEnd) => void;
};

type Call = { id: string; name: string; args?: Record<string, unknown> };
type FromGoogle = {
  setupComplete?: object;
  toolCall?: { functionCalls?: Call[] };
  toolCallCancellation?: { ids?: string[] };
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data: string } }[] };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    interrupted?: boolean;
    turnComplete?: boolean;
  };
};

export const canTalkLive = () => typeof window !== 'undefined' && 'AudioWorkletNode' in window && 'WebSocket' in window && Boolean(navigator.mediaDevices?.getUserMedia);

function toBase64(samples: Int16Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)));
}
function toSound(context: AudioContext, data: string): AudioBuffer | null {
  const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
  const samples = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
  if (samples.length < 3) return null; // Google sometimes begins with an empty piece
  const sound = context.createBuffer(1, samples.length, VOICE_RATE);
  sound.getChannelData(0).set(Float32Array.from(samples, (sample) => sample / 32768));
  return sound;
}

type Start = { token: string; model: string; context: AudioContext; microphone: MediaStream; hooks: LiveHooks };

/** 0 for a quiet room, 1 for a loud voice. */
function loudness(samples: Int16Array): number {
  const mean = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length) / 32768;
  return Math.min(1, Math.max(0, (20 * Math.log10(mean + 1e-6) + 50) / 35));
}

/** Resolves when Google listens. After `end`, or `close()`, the microphone is off and nothing plays. `hush` ends only what is being read. */
export async function openLive({ token, model, context, microphone, hooks }: Start): Promise<{ close: () => void; hush: () => void }> {
  await context.audioWorklet.addModule('/voice-mic.js');
  const socket = new WebSocket(`${ADDRESS}?access_token=${encodeURIComponent(token)}`);
  socket.binaryType = 'arraybuffer';
  const mic = new AudioWorkletNode(context, 'voice-mic', { numberOfOutputs: 0 });
  const source = context.createMediaStreamSource(microphone);

  const playing = new Set<AudioBufferSourceNode>();
  /** Calls that Genie still works on. */
  const open = new Set<string>();
  let playUntil = 0;
  let heard = '';
  let heardAt = 0;
  let said = '';
  /** Google has an answer to read, and no sound of it is here yet. */
  let toRead = false;
  /** This turn of the model called a function. */
  let called = false;
  let turnOver = false;
  /** The rest of this answer is not played any more. */
  let mute = false;
  let done = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  /** The last message that went to Genie, and its answer, until that was read to its end. */
  let last: { understood: string; say: Promise<string | null> } | undefined;
  /** The message whose answer Google has, and the one whose answer sounds. An older answer can still sound while a new message is under way. */
  let given: typeof last;
  let sounding: typeof last;

  const send = (message: object) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
  const showPhase = () => { if (!done) hooks.phase(playing.size ? 'speaking' : open.size ? 'thinking' : 'listening'); };
  const awake = () => {
    clearTimeout(quiet);
    // Never in the middle of an answer that Genie prepares or reads.
    quiet = setTimeout(() => (open.size || playing.size ? awake() : finish('silence')), SILENCE_MS);
  };
  function hush() {
    for (const sound of playing) {
      sound.onended = null;
      sound.stop();
    }
    playing.clear();
    playUntil = 0;
  }
  function close() {
    if (done) return;
    done = true;
    clearTimeout(quiet);
    hush();
    source.disconnect();
    mic.port.onmessage = null;
    for (const track of microphone.getTracks()) track.stop();
    socket.close(1000);
    void context.close();
  }
  function finish(why: LiveEnd) {
    if (done) return;
    close();
    hooks.end(why);
  }
  const readToEnd = () => {
    if (!turnOver || playing.size) return;
    turnOver = false;
    if (said.trim()) {
      hooks.read(said.trim());
      if (last === sounding) last = undefined; // he has heard the answer, so the same words are a new message
      sounding = undefined;
    }
    said = '';
  };
  function play(data: string) {
    const sound = toSound(context, data);
    if (!sound) return;
    const node = context.createBufferSource();
    node.buffer = sound;
    node.connect(context.destination);
    playUntil = Math.max(playUntil, context.currentTime + 0.06);
    node.start(playUntil);
    playUntil += sound.duration;
    playing.add(node);
    node.onended = () => {
      playing.delete(node);
      awake();
      showPhase();
      readToEnd();
    };
  }
  /** Two soft notes: "I have heard you", until Genie has looked. */
  function chime() {
    for (const [at, pitch] of [[0, 520], [0.13, 660]] as const) {
      const note = context.createOscillator();
      const volume = context.createGain();
      const from = context.currentTime + at;
      note.frequency.value = pitch;
      volume.gain.setValueAtTime(0, from);
      volume.gain.linearRampToValueAtTime(0.05, from + 0.03);
      volume.gain.exponentialRampToValueAtTime(0.0001, from + 0.32);
      note.connect(volume).connect(context.destination);
      note.start(from);
      note.stop(from + 0.34);
    }
  }
  async function answer({ id, name, args = {} }: Call) {
    const respond = (response: object) => { if (open.delete(id)) send({ toolResponse: { functionResponses: [{ id, name, response }] } }); };
    open.add(id);
    if (name === 'stop_listening') return finish('stop');
    if (name === 'open_page') {
      hooks.open(String(args.page));
      heard = '';
      return respond({ done: true });
    }
    chime();
    showPhase();
    const wanted = () => !done && open.has(id);
    for (const from = Date.now(); Date.now() - from < TRANSCRIPT_MS && !(heard && Date.now() - heardAt >= QUIET_MS);) await new Promise((resolve) => setTimeout(resolve, 50));
    if (!wanted()) return;
    const understood = String(args.understood ?? '').trim();
    // The model asks again by itself, as after "I had to stop": the user has said nothing since then. A message goes out once, and gets its one answer.
    let message = !heard.trim() && last?.understood === understood ? last : undefined;
    let say = message ? await message.say : null;
    // `null`: nothing was sent for it. The call before this one was taken back while it waited, and gave its words back.
    if (say === null && wanted()) {
      const words = heard;
      heard = '';
      const asked = message = { understood, say: hooks.ask({ understood, heard: words.trim(), shown: String(args.shown ?? ''), language: String(args.language ?? '') }, wanted) };
      last = asked;
      say = await asked.say;
      if (say === null && last === asked) last = undefined;
      if (say === null) heard = `${words} ${heard}`; // never sent: a rule in it must go along with the next message
    }
    if (done) return;
    if (say !== null && wanted()) {
      toRead = true;
      given = message;
      // The answer before it may still sound. Its words must not be reported as a reading of this one.
      said = '';
      turnOver = false;
      respond({ say });
    }
    showPhase();
  }

  mic.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
    send({ realtimeInput: { audio: { data: toBase64(data), mimeType: 'audio/pcm;rate=16000' } } });
    hooks.level(loudness(data));
  };

  function take({ toolCall, toolCallCancellation, serverContent }: FromGoogle) {
    // A cancelled call: he has gone on talking. Genie still finishes, but nobody reads that answer aloud.
    for (const id of toolCallCancellation?.ids ?? []) open.delete(id);
    if (serverContent) {
      const { modelTurn, inputTranscription, outputTranscription, interrupted, turnComplete } = serverContent;
      if (inputTranscription?.text) {
        heard += inputTranscription.text;
        heardAt = Date.now();
        hooks.hearing(heard.trim());
      }
      if (interrupted) {
        hush();
        toRead = false;
        said = '';
      }
      if (outputTranscription?.text) said += outputTranscription.text;
      for (const { inlineData } of modelTurn?.parts ?? []) {
        if (!inlineData) continue;
        if (toRead) sounding = given;
        toRead = false;
        if (!mute) play(inlineData.data);
      }
      if (turnComplete) {
        // Small talk that the model answered by itself is no part of the next message to Genie.
        if (!called && !interrupted && !open.size) {
          heard = '';
          hooks.hearing('');
        }
        called = false;
        toRead = false;
        if (mute) said = '';
        mute = false;
        turnOver = !interrupted;
        readToEnd();
      }
      if (inputTranscription || modelTurn || interrupted) awake();
    }
    for (const call of toolCall?.functionCalls ?? []) {
      called = true;
      void answer(call);
    }
    showPhase();
  }

  await new Promise<void>((resolve, reject) => {
    const late = setTimeout(() => fail(), READY_MS);
    const fail = () => {
      clearTimeout(late);
      close();
      reject(new Error('the live voice did not start'));
    };
    socket.onopen = () => send({ setup: { model: `models/${model}` } });
    socket.onclose = fail;
    socket.onmessage = ({ data }: MessageEvent<ArrayBuffer | string>) => {
      const message = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data)) as FromGoogle;
      if (!message.setupComplete) return;
      clearTimeout(late);
      socket.onclose = () => finish('lost');
      socket.onmessage = ({ data: next }: MessageEvent<ArrayBuffer | string>) => take(JSON.parse(typeof next === 'string' ? next : new TextDecoder().decode(next)) as FromGoogle);
      resolve();
    };
  });
  source.connect(mic);
  // The device for the sound is gone, as when a headset is taken off on some systems.
  context.addEventListener('error', () => finish('lost'));
  awake();
  showPhase();
  return {
    close,
    hush: () => {
      if (!playing.size && !toRead) return;
      hush();
      mute = !turnOver; // the rest of it, or all of it, is still on its way
      toRead = false;
      turnOver = false;
      said = '';
      showPhase();
    },
  };
}
