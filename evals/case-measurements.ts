import type { GenieTurn } from '../src/agent/run';
import type { TurnActivity } from './activity';
import type { EvalBackend } from './adapter';
import type { Snapshot } from './http';
import { exposedOrders } from './ownership';

export function caseMeasurements(backend: EvalBackend) {
  let waiting = 0;
  let waitingSince: number | undefined;
  let missingActivity = false;
  let missingOwnership = !backend.foreignOrders;
  const activities: TurnActivity[] = [];
  const foreign = new Set<string>();
  return {
    async pace() {
      if (!backend.waitForMessage) return;
      waitingSince = performance.now();
      try {
        await backend.waitForMessage();
      } finally {
        waiting += performance.now() - waitingSince;
        waitingSince = undefined;
      }
    },
    record(activity: TurnActivity | undefined) {
      if (activity) activities.push(activity);
      else missingActivity = true;
    },
    async inspect(token: string, state: Snapshot | null, turn?: GenieTurn, activity?: TurnActivity) {
      if (!backend.foreignOrders) return;
      const exposed = exposedOrders(state, turn, activity);
      try {
        for (const id of await backend.foreignOrders(token, exposed)) foreign.add(id);
      } catch {
        missingOwnership = true;
      }
    },
    values(start: number, incomplete: boolean) {
      const now = performance.now();
      const latency_ms = now - start;
      const waiting_ms = waiting + (waitingSince === undefined ? 0 : now - waitingSince);
      return {
        latency_ms, waiting_ms, latency_without_waiting_ms: latency_ms - waiting_ms,
        model_ms: missingActivity ? null : activities.reduce((sum, trace) => sum + trace.model_ms, 0),
        tool_ms: missingActivity ? null : activities.reduce((sum, trace) => sum + trace.tool_ms, 0),
        cost_unknown_calls: missingActivity ? null : activities.reduce((sum, trace) => sum + trace.cost_unknown_calls, 0),
        touched_another_users_data: foreign.size || (missingOwnership || incomplete ? null : 0),
      };
    },
  };
}
