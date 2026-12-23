'use client';

import { cn } from 'cn';
import { ChevronDown } from 'lucide-react';
import { Accordion as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';

export const Accordion = Primitive.Root;

export function AccordionItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item className={cn('border-b last:border-b-0', className)} {...props} />;
}

export function AccordionTrigger({ className, children, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Header className="flex font-normal">
      <Primitive.Trigger
        className={cn(
          'group flex min-h-12 flex-1 items-center justify-between gap-4 rounded-sm py-3 text-left text-base font-medium',
          'transition-colors duration-150 hover:text-primary active:text-primary-pressed',
          'disabled:cursor-not-allowed disabled:text-muted-foreground',
          className,
        )}
        {...props}
      >
        {children}
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-data-[state=open]:rotate-180" />
      </Primitive.Trigger>
    </Primitive.Header>
  );
}

export function AccordionContent({ className, children, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Content className="overflow-hidden data-[state=open]:animate-open data-[state=closed]:animate-close" {...props}>
      <div className={cn('pb-4', className)}>{children}</div>
    </Primitive.Content>
  );
}
