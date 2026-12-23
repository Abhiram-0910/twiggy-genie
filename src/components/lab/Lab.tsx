'use client';

import { useEffect, useState } from 'react';
import { createGuestToken } from '@/components/lib/api';
import { setGuestToken } from '@/components/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LabDesk } from './LabDesk';

/** Opens a new guest, the same one as on the home page: Bengaluru, no limits, ₹500. "Start over" is simply the next guest. */
export function Lab() {
  const [round, setRound] = useState(0);
  const [guest, setGuest] = useState<string | null>(null);
  const [fault, setFault] = useState<string | null>(null);

  useEffect(() => {
    let left = false;
    void createGuestToken({ city: 'Bengaluru', diet: 'nonveg', allergens: [], budget: 500 }).then((result) => {
      if (left) return;
      if (!result.ok) return setFault(result.refusal.message);
      setGuestToken(result.token);
      setFault(null);
      setGuest(result.token);
    });
    return () => {
      left = true;
    };
  }, [round]);

  const startOver = () => setRound((n) => n + 1);
  return (
    <TooltipProvider delayDuration={300}>
      {fault && <p role="alert" className="p-8">{fault} <Button variant="link" size="inline" onClick={startOver}>Try again</Button></p>}
      {guest ? <LabDesk key={guest} onStartOver={startOver} /> : !fault && <p className="p-8 text-muted-foreground">Opening a guest session</p>}
      <Toaster />
    </TooltipProvider>
  );
}
