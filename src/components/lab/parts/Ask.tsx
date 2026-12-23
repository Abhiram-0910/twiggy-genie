'use client';

import { cn } from 'cn';
import { ArrowUp, Mic, Square } from 'lucide-react';
import type { FormEvent } from 'react';
import { MAX_MESSAGE_CHARS } from '@/contract';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { LabView } from '../use-lab-view';

/** The reply to Genie. The first request has its own, larger form on the home page. */
export function Ask({ view, className }: { view: LabView; className?: string }) {
  const { genie, busy, placing } = view;
  const { composer, voice } = genie;
  function submit(e: FormEvent) {
    e.preventDefault();
    composer.onSubmit();
  }
  return (
    <form onSubmit={submit} className={cn('grid gap-2', className)}>
      <div className="flex gap-2">
        <label htmlFor="chat-prompt" className="sr-only">Reply to Genie</label>
        <Input
          id="chat-prompt" value={composer.value} maxLength={MAX_MESSAGE_CHARS} autoComplete="off" enterKeyHint="send"
          placeholder={view.stage === 'order' ? 'Ask for something else' : 'Make it two, or swap it'} onChange={(e) => composer.onChange(e.target.value)}
        />
        {voice.mounted && voice.hasInput && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={voice.listening ? 'default' : 'outline'} size="icon" aria-label={voice.listening ? 'Stop listening' : 'Speak'}
                onClick={voice.listening ? voice.stopListening : voice.startListening}
              >
                <Mic />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Speak. A spoken yes never orders.</TooltipContent>
          </Tooltip>
        )}
        {busy
          ? <Button variant="outline" size="icon" aria-label="Stop" disabled={placing} onClick={composer.onStop}><Square /></Button>
          : <Button type="submit" variant="outline" size="icon" aria-label="Send" disabled={!composer.value.trim()}><ArrowUp /></Button>}
      </div>
      {(composer.spokenNotice ?? voice.notice) && <p role="status">{composer.spokenNotice ?? voice.notice}</p>}
    </form>
  );
}
