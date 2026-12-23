'use client';

import { cn } from 'cn';
import { Dialog as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { CloseButton, overlayStyles } from './dialog';

export const Sheet = Primitive.Root;
export const SheetTrigger = Primitive.Trigger;
export const SheetClose = Primitive.Close;

/** Comes in from the right. We have no use for another side yet. */
export function SheetContent({ className, children, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={overlayStyles} />
      <Primitive.Content
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-[min(360px,100%-48px)] flex-col gap-2 border-l bg-card p-6',
          'data-[state=open]:animate-sheet-in data-[state=closed]:animate-sheet-out',
          className,
        )}
        {...props}
      >
        {children}
        <CloseButton />
      </Primitive.Content>
    </Primitive.Portal>
  );
}

export function SheetTitle({ className, ...props }: ComponentProps<typeof Primitive.Title>) {
  return <Primitive.Title className={cn('mb-4 pr-12 text-2xl', className)} {...props} />;
}
