'use client';

import { CircleCheck, CircleX, LoaderCircle } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

export { toast } from 'sonner';

export function Toaster() {
  return (
    <Sonner
      position="top-center"
      icons={{
        success: <CircleCheck className="size-5 text-ok" />,
        error: <CircleX className="size-5 text-destructive" />,
        loading: <LoaderCircle className="size-5 animate-spin" />,
      }}
      toastOptions={{
        classNames: {
          toast: '!flex-wrap !justify-end !p-4',
          content: '!flex-[1_1_calc(100%-40px)]',
          title: '!text-base !font-semibold',
          description: '!text-base !text-muted-foreground',
          actionButton: '!ml-0 !h-12 !rounded-md !bg-primary !px-4 !text-base',
          cancelButton: '!h-12 !rounded-md !bg-muted !px-4 !text-base !text-foreground',
        },
      }}
      style={{
        '--normal-bg': 'var(--card)', '--normal-text': 'var(--foreground)', '--normal-border': 'var(--input)',
        '--border-radius': 'var(--radius)', '--width': '440px', fontFamily: 'inherit',
      } as CSSProperties}
    />
  );
}
