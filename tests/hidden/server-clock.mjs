import { readFileSync } from 'node:fs';

// Optional preload for the isolated developer server. The client normally waits in real time.
const clockFile = process.env.HIDDEN_CLOCK_FILE;
if (clockFile && process.env.TWIGGY_DB === 'pglite') {
  const WallClock = Date;
  let offset = 0;
  setInterval(() => { offset = Number(readFileSync(clockFile, 'utf8')) || 0; }, 25).unref();
  globalThis.Date = new Proxy(WallClock, {
    get(target, property) {
      return property === 'now' ? () => WallClock.now() + offset : Reflect.get(target, property);
    },
    construct(target, args, receiver) {
      return Reflect.construct(target, args.length ? args : [WallClock.now() + offset], receiver);
    },
    apply() { return new WallClock(WallClock.now() + offset).toString(); },
  });
}
