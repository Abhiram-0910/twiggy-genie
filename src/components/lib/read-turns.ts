import type { ChatError, ChatQuestion, ChatStep, ChatUsage, GenieMessage, SearchResult } from '@/contract';

export type Answer = {
  id: string;
  text: string;
  steps: ChatStep[];
  searches: { id: string; result: SearchResult }[];
  questions: ChatQuestion[];
  errors: ChatError[];
  /** A bill, a question, an order or an error is there: the counter must not hold it up. */
  settled: boolean;
  /** The last text has no end. When the answer is over, the stream broke in the middle of it. */
  half: boolean;
  usage?: ChatUsage;
};
export type Turn = { id: string; asked: string; answer: Answer | null };

const textOf = ({ parts }: GenieMessage, between: string) => (
  parts.flatMap((part) => (part.type === 'text' && part.text.trim() ? [part.text.trim()] : [])).join(between)
);

function readAnswer(message: GenieMessage): Answer {
  const { parts } = message;
  const questions = parts.flatMap((part) => (part.type === 'data-question' ? [part.data] : []));
  const text = textOf(message, '\n').replace(/\s*\n\s*/g, '\n');
  // A question that code asks comes without text. The model mostly writes its own question into the answer too.
  const asks = questions.filter(({ kind, question }) => kind === 'clarify' && !text.includes(question)).map(({ question }) => question);
  return {
    id: message.id,
    text: [text, ...asks].filter(Boolean).join('\n'),
    steps: parts.flatMap((part) => (part.type === 'data-step' ? [part.data] : [])),
    searches: parts.flatMap((part, i) => (part.type === 'data-search' ? [{ id: part.id ?? `search-${i}`, result: part.data }] : [])),
    questions,
    errors: parts.flatMap((part) => (part.type === 'data-error' ? [part.data] : [])),
    settled: parts.some(({ type }) => ['data-receipt', 'data-question', 'data-order', 'data-error'].includes(type)),
    half: parts.findLast((part) => part.type === 'text')?.state === 'streaming',
    usage: message.metadata,
  };
}

/** One turn is a message of the user with the answer to it. */
export function readTurns(messages: GenieMessage[]): Turn[] {
  const turns: Turn[] = [];
  for (const message of messages) {
    if (message.role === 'user') turns.push({ id: message.id, asked: textOf(message, ' '), answer: null });
    else if (turns.length) turns.at(-1)!.answer = readAnswer(message);
  }
  return turns;
}
