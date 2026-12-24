import { neonConfig } from '@neondatabase/serverless';

/** `answers`: a database that works. `silent`: the socket opens and then nobody answers. `closed`: the socket never opens. */
type Mood = 'answers' | 'silent' | 'closed';

const message = (type: string, body: Buffer) => {
  const size = Buffer.alloc(4);
  size.writeInt32BE(body.length + 4);
  return Buffer.concat([Buffer.from(type), size, body]);
};
const READY = message('Z', Buffer.from('I'));
const LET_IN = Buffer.concat([message('R', Buffer.alloc(4)), READY]);
const DONE = Buffer.concat([message('C', Buffer.from('SELECT 0\0')), READY]);

/** Takes the place of the network below the real driver: enough of the Postgres protocol for statements without rows. */
export class FakeSocket extends EventTarget {
  static next: Mood[] = [];
  static all: FakeSocket[] = [];
  readyState = 0;
  binaryType = '';
  statements: string[] = [];
  isClosed = false;
  mood = FakeSocket.next.shift() ?? 'answers';

  constructor() {
    super();
    FakeSocket.all.push(this);
    if (this.mood !== 'closed') setTimeout(() => { this.readyState = 1; this.dispatchEvent(new Event('open')); });
  }

  send(data: Uint8Array) {
    let rest = Buffer.from(data);
    while (rest.length) {
      const isFirst = rest[0] === 0; // the greeting has a length and no type
      const length = rest.readInt32BE(isFirst ? 0 : 1) + (isFirst ? 0 : 1);
      const type = isFirst ? 'greeting' : String.fromCharCode(rest[0]!);
      if (type === 'Q') this.statements.push(rest.subarray(5, length - 1).toString());
      if (type === 'greeting') this.answer(LET_IN);
      if (type === 'Q') this.answer(DONE);
      if (type === 'X') this.close(); // the client says goodbye, and the server hangs up
      rest = rest.subarray(length);
    }
  }

  private answer(data: Buffer) {
    if (this.mood !== 'answers') return;
    setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: new Uint8Array(data).buffer })));
  }

  /** As in real life: `close` is heard only when the other side answers. */
  close() {
    this.isClosed = true;
    this.readyState = 2;
    if (this.mood === 'answers') setTimeout(() => this.dispatchEvent(new Event('close')));
  }
}

export function useFakeNeon() {
  FakeSocket.next = [];
  FakeSocket.all = [];
  neonConfig.webSocketConstructor = FakeSocket;
}
export const allStatements = () => FakeSocket.all.flatMap((socket) => socket.statements);
