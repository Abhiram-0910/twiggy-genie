import { cn } from 'cn';
import type { ComponentProps } from 'react';

type CardProps = ComponentProps<'div'> & { state?: 'error' | 'loading' | 'disabled' };

/** `has-[button]` gives a card with an action its hover; pressing and focus belong to the button inside. */
export function Card({ className, state, ...props }: CardProps) {
  return (
    <div
      data-state={state}
      aria-busy={state === 'loading' || undefined}
      className={cn(
        'rounded-lg border bg-card p-6 text-foreground transition-colors duration-150 has-[button:not(:disabled)]:hover:border-input',
        'data-[state=error]:border-destructive data-[state=error]:bg-destructive-soft',
        'data-[state=disabled]:bg-muted data-[state=disabled]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
