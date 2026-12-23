import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

const buttonVariants = cva(
  [
    'inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-md border border-transparent text-base font-semibold select-none',
    'transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.98]',
    'disabled:cursor-not-allowed disabled:active:scale-100 aria-invalid:border-destructive',
    // Locked for a moment, but still in the tab order.
    'aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground aria-disabled:active:scale-100',
    // Busy is not the same as impossible: a loading button keeps its colour.
    'not-aria-busy:disabled:border-transparent not-aria-busy:disabled:bg-muted not-aria-busy:disabled:text-muted-foreground',
    '[&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-pressed active:bg-primary-pressed',
        outline: 'border-input bg-card text-foreground hover:border-foreground hover:bg-muted active:bg-border',
        secondary: 'bg-muted text-foreground hover:bg-border active:bg-border',
        ghost: 'text-foreground hover:bg-muted active:bg-border',
        link: 'text-primary underline underline-offset-4 hover:text-primary-pressed',
        destructive: 'border-destructive bg-card text-destructive hover:bg-destructive-soft active:bg-destructive-soft',
      },
      size: {
        default: 'h-12 px-6',
        lg: 'h-14 px-8 text-lg',
        icon: 'size-12',
        inline: 'min-h-12 px-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }: ButtonProps) {
  const styles = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot.Root className={styles} {...props}>{children}</Slot.Root>;
  return (
    <button type="button" className={styles} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
