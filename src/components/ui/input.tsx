import { cn } from 'cn';
import type { ComponentProps } from 'react';

/** Shared with the textarea. The error state is `aria-invalid`, loading is `aria-busy`. */
export const fieldStyles = [
  'w-full min-w-0 rounded-md border border-input bg-card text-base text-foreground placeholder:text-muted-foreground',
  'transition-[border-color,box-shadow] duration-150 hover:border-foreground',
  'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
  'aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive',
  'disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground aria-busy:animate-pulse',
];

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn(fieldStyles, 'h-12 px-4', className)} {...props} />;
}
