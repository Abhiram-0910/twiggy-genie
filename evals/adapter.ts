import type { runGenie } from '../src/agent/run';
import type { Intent } from './expectations';
import type { Snapshot } from './http';

export type EvalBackend = {
  start(profile: Intent['profile']): Promise<string>;
  run: typeof runGenie;
  snapshot(token: string): Promise<Snapshot>;
};
