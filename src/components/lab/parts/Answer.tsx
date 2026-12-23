import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChatErrorNotice } from '@/components/ChatNotices';
import type { LabView } from '../use-lab-view';

/** Genie's own words: the sentence, or the step it is at, then a question or a fault. */
export function Answer({ view, className }: { view: LabView; className?: string }) {
  const { newest, busy, genie, outdated, order } = view;
  const answer = newest?.answer;
  const running = answer?.steps.findLast(({ state }) => state === 'running')?.says;
  const { chat } = genie;
  const fault = chat.parsedHttpError?.message ?? (chat.error && 'The answer stopped before it was finished. Your cart and your orders are safe on the server.');
  return (
    <div className="grid gap-4" aria-live="polite">
      {outdated && !busy
        ? <p className={className}>{!order ? 'You changed the bill by hand. It is checked again with the same rules.'
          : order.status === 'CANCELLED' ? 'Your order is cancelled. Ask for something else when you like.' : 'Your order is placed. Its status moves on the bill.'}</p>
        : answer?.text
        ? <p className={cn('whitespace-pre-line text-pretty', className)} data-testid="genie-sentence">{answer.text}</p>
        : busy && <p className={cn('text-muted-foreground', className)}>{running ?? 'Reading your request'}</p>}
      {answer?.questions.map(({ question, options }) => (
        <section key={question} aria-label="Question from Genie" className="grid gap-3">
          <p className={cn('font-semibold', className)}>{question}</p>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <Button key={option} variant="outline" disabled={busy} onClick={() => genie.send(option)} className="h-auto min-h-12 py-2 text-left whitespace-normal">{option}</Button>
            ))}
          </div>
        </section>
      ))}
      {answer?.errors.map((error) => (
        <Card key={error.code} state="error" role="alert" className="p-4 [&_button]:mt-3 [&_button]:min-h-12 [&_button]:font-semibold [&_button]:underline">
          <ChatErrorNotice error={error} busy={busy} onRetry={() => void chat.retryLast()} onManual={() => genie.manual.setOpen(true)} />
        </Card>
      ))}
      {fault && (
        <Card state="error" role="alert" className="grid gap-3 p-4">
          <p>{fault}</p>
          {chat.canRetryHttp && <Button variant="outline" className="w-fit" onClick={() => void genie.retryAfterDrop()}>Try again</Button>}
        </Card>
      )}
      {genie.dropNote && <p role="status">{genie.dropNote}</p>}
    </div>
  );
}
