import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { fieldStyles } from './input';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldStyles, 'field-sizing-content min-h-24 resize-none px-4 py-3', className)} {...props} />;
}
