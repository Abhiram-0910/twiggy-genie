'use client';

import { cn } from 'cn';
import { Tooltip as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';

export const TooltipProvider = Primitive.Provider;
export const Tooltip = Primitive.Root;
export const TooltipTrigger = Primitive.Trigger;

export function TooltipContent({ className, sideOffset = 8, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        sideOffset={sideOffset}
        collisionPadding={16}
        className={cn(
          'z-50 max-w-72 origin-(--radix-tooltip-content-transform-origin) rounded-sm bg-foreground px-3 py-2 text-sm text-background',
          // Only the first one moves. The next ones open at once.
          'data-[state=delayed-open]:animate-pop-in',
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}
