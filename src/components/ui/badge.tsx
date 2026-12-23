import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const badgeVariants = cva('inline-flex w-fit shrink-0 items-center gap-1.5 rounded-sm px-2 py-1 text-sm font-medium [&_svg]:size-4', {
  variants: {
    variant: {
      neutral: 'bg-muted text-foreground',
      accent: 'bg-primary-soft text-primary-pressed',
      ok: 'bg-ok-soft text-ok',
      warn: 'bg-warn-soft text-warn',
      error: 'bg-destructive-soft text-destructive',
    },
  },
  defaultVariants: { variant: 'neutral' },
});

export function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
