import type { runGenie } from '../src/agent/run';
import type { ObserveActivity, TurnActivity } from './activity';
import type { Intent } from './expectations';
import type { Snapshot } from './http';

export type EvalBackend = {
  start(profile: Intent['profile']): Promise<string>;
  run(conversation: Parameters<typeof runGenie>[0], observe?: ObserveActivity):
    Promise<Awaited<ReturnType<typeof runGenie>> & { model_calls?: number; activity?: TurnActivity }>;
  waitForMessage?: () => Promise<void>;
  foreignOrders?: (token: string, ids: string[]) => Promise<string[]>;
  snapshot(token: string): Promise<Snapshot>;
};
