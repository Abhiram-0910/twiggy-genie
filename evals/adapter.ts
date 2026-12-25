import type { runGenie } from '../src/agent/run';
import type { Intent } from './expectations';
import type { Snapshot } from './http';

export type EvalBackend = {
  start(profile: Intent['profile']): Promise<string>;
  run(conversation: Parameters<typeof runGenie>[0]): Promise<Awaited<ReturnType<typeof runGenie>> & { model_calls?: number }>;
  snapshot(token: string): Promise<Snapshot>;
};
