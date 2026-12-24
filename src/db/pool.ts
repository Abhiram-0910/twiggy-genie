import { Client, Pool, type PoolClient } from '@neondatabase/serverless';
import { attachDatabasePool } from '@vercel/functions';
import { kindOf } from '@/server/fault';

/** Our own limits, because the driver waits for ever on a socket that never opens. Shorter only in tests. */
export const LIMITS = { idle: 5_000, connect: 5_000, query: 10_000 };

class PatientClient extends Client {
  override connect(): Promise<void>;
  override connect(callback: (error: Error) => void): void;
  override connect(callback?: (error: Error) => void): Promise<void> | void {
    if (!callback) return super.connect();
    let isOver = false;
    const once = (error?: Error) => {
      if (isOver) return;
      isOver = true;
      clearTimeout(timer);
      callback(error as Error);
    };
    // The driver closes the socket itself at this moment, but reports it only when the other side answers.
    const timer = setTimeout(once, this.limit, Object.assign(new Error('no connection in time'), { code: 'ETIMEDOUT' }));
    super.connect(once);
  }
  private get limit() { return (this.config as { connectionTimeoutMillis: number }).connectionTimeoutMillis; }
}

/** Every statement and every transaction gets its connection here, so nothing was sent yet when a second one is tried. */
class PatientPool extends Pool {
  override Client = PatientClient;
  private freedAt = new WeakMap<object, number>();

  constructor(connectionString: string | undefined, private limits: typeof LIMITS) {
    super({
      connectionString, max: 5, idleTimeoutMillis: limits.idle, connectionTimeoutMillis: limits.connect,
      query_timeout: limits.query, // without it a statement on a connection that died silently never ends
    });
    this.on('error', (error: Error) => console.error('database connection lost:', kindOf(error)));
    this.on('release', (_error: unknown, client: object) => this.freedAt.set(client, Date.now()));
  }

  override connect(): Promise<PoolClient>;
  override connect(callback: (error: Error | undefined, client: PoolClient | undefined, done: (release?: Error | boolean) => void) => void): void;
  override connect(callback?: (error: Error | undefined, client: PoolClient | undefined, done: (release?: Error | boolean) => void) => void) {
    const got = this.usable();
    if (!callback) return got;
    got.then((client) => callback(undefined, client, client.release), (error: Error) => callback(error, undefined, () => undefined));
  }

  private async usable(): Promise<PoolClient> {
    let hasFailed = false;
    for (;;) {
      try {
        const client = await super.connect() as PoolClient;
        if (this.isAlive(client)) return client;
        client.release(true);
      } catch (error) {
        if (hasFailed) throw error;
        hasFailed = true;
      }
    }
  }

  /** The idle timer stands still while Vercel suspends the function, the clock does not. And a transaction gives a silent connection back. */
  private isAlive(client: PoolClient): boolean {
    const idle = Date.now() - (this.freedAt.get(client) ?? Date.now());
    return idle <= this.limits.idle && (client as unknown as { readyForQuery: boolean }).readyForQuery;
  }
}

export function openPool(connectionString: string | undefined, limits = LIMITS): Pool {
  const pool = new PatientPool(connectionString, limits);
  // Keeps the function awake until the idle connections are closed.
  attachDatabasePool(pool);
  return pool;
}
