'use client';

import type { ButtonHTMLAttributes, PointerEvent, ReactNode } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; children: ReactNode };

/** The light on the button follows the pointer. */
function light(event: PointerEvent<HTMLButtonElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--x', `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty('--y', `${event.clientY - box.top}px`);
}

/** While `busy` the words give way to a spinner, and a second press does nothing. */
export function Button({ busy = false, className = '', children, onClick, type = 'button', ...rest }: Props) {
  return (
    <button type={type} className={`btn ${className}`} aria-busy={busy || undefined} onClick={busy ? (event) => event.preventDefault() : onClick} {...rest}>
      <span className="lbl">{children}</span>
      <i className="spin" aria-hidden="true" />
    </button>
  );
}

/** The one button with heat. Grey until it can do something. */
export const LiveButton = ({ ready, className = '', ...rest }: Props & { ready: boolean }) => (
  <Button className={`live ${ready ? 'ready' : ''} ${className}`} onPointerMove={light} {...rest} />
);
