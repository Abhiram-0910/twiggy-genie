import type { ChatError, ChatQuestion } from '@/contract';

type QuestionProps = { question: ChatQuestion; disabled: boolean; onAnswer: (text: string) => void };

export function Question({ question, disabled, onAnswer }: QuestionProps) {
  const second = question.kind === 'second_yes';
  return (
    <section aria-label={second ? 'Second confirmation question' : 'Clarifying question'} className={second ? 'once-more my-3' : ''}>
      <p className={second ? 'text-lg' : 'say'}>{question.question}</p>
      {question.options.length > 0 && (
        <div className="options mt-3">
          {question.options.map((option) => (
            <button key={option} type="button" disabled={disabled} onClick={() => onAnswer(option)} className="btn-quiet">{option}</button>
          ))}
        </div>
      )}
    </section>
  );
}

const TITLES: Record<ChatError['code'], string> = {
  DAILY_LIMIT: 'No messages left for today',
  CHAT_BUSY: 'One moment',
  RECEIPT_OUTDATED: 'An older bill',
  MODEL_UNAVAILABLE: 'Genie is away',
  TIME_LIMIT: 'Genie stopped',
  STEP_LIMIT: 'Genie stopped',
  TEMPORARY_ERROR: 'Something went wrong',
};

type ChatErrorNoticeProps = { error: ChatError; busy: boolean; onRetry: () => void; onManual: () => void };

export function ChatErrorNotice({ error, busy, onRetry, onManual }: ChatErrorNoticeProps) {
  const byHand = error.code === 'MODEL_UNAVAILABLE' || error.code === 'DAILY_LIMIT';
  return (
    <div role="alert" className="notice">
      <b>{TITLES[error.code]}</b>
      <p>{error.message}</p>
      {(error.can_retry || byHand) && (
        <div>
          {error.can_retry && <button type="button" disabled={busy} onClick={onRetry} className="btn-quiet">Try again</button>}
          {byHand && <button type="button" onClick={onManual} className="btn-quiet">Order by hand</button>}
        </div>
      )}
    </div>
  );
}
