import type { RefusalCode, ToolName } from '../src/contract';

export type AgentTurn = {
  text: string;
  // Derive this from the response and UI events the user actually received.
  action: 'clarify' | 'unavailable' | 'alternative' | 'preview' | 'second_confirmation' | 'ordered' | 'other';
  toolCalls: readonly { name: ToolName; ok: boolean; refusalCode?: RefusalCode }[];
  suggestedDishIds?: readonly string[];
  costInr: number | null;
};

export type AgentSession = {
  baseUrl: URL;
  token: string;
  signal: AbortSignal;
};

export type CreateAgent = (session: AgentSession) => Promise<{
  respond(message: string): Promise<AgentTurn>;
}>;
