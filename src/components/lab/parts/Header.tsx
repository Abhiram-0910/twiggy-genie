import { cn } from 'cn';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import type { Direction } from '../LabDesk';

const LINKS = [['/orders', 'Orders'], ['/group', 'Group order'], ['/profile', 'Profile']] as const;

export function Header({ direction, onHome }: { direction: Direction; onHome: () => void }) {
  return (
    <header className={cn('sticky top-0 z-30 h-(--head) border-b bg-card', direction === 'express' && 'border-b-2 border-foreground')}>
      <nav aria-label="Primary" className="mx-auto flex h-full max-w-[1440px] items-center gap-2 px-4 md:px-8">
        <button
          type="button" onClick={onHome}
          className={cn('mr-auto min-h-12 text-xl', direction === 'express' ? 'font-extrabold tracking-tight md:text-2xl' : 'font-semibold', direction === 'table' && 'text-primary md:text-2xl')}
        >
          Twiggy Genie
        </button>
        <div className="hidden gap-2 md:flex">
          {LINKS.map(([href, label]) => <Button key={href} variant="ghost" className="px-4" asChild><a href={href}>{label}</a></Button>)}
        </div>
        <Sheet>
          <SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Menu" className="md:hidden"><Menu /></Button></SheetTrigger>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Menu</SheetTitle>
            {LINKS.map(([href, label]) => <Button key={href} variant="ghost" size="lg" className="justify-start px-4" asChild><a href={href}>{label}</a></Button>)}
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
