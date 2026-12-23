'use client';

import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid content-start gap-4 border-t pt-4"><h2 className="text-xl">{title}</h2>{children}</section>
);
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

/** Every part of the foundation with its states. Hover, focus and pressed: use the mouse and the Tab key. */
export function PartsSheet() {
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 md:px-8 lg:py-12">
      <h1 className="text-3xl md:text-4xl">Parts and their states</h1>
      <div className="mt-8 grid gap-x-16 gap-y-10 lg:grid-cols-2">
        <Part title="Button">
          <Row><Button size="lg">Main action, 56</Button><Button>Normal, 48</Button><Button variant="outline">Outline</Button><Button variant="secondary">Secondary</Button><Button variant="ghost">Ghost</Button><Button variant="link">Link</Button><Button variant="destructive">Cancel order</Button></Row>
          <Row><Button loading>Loading</Button><Button disabled>Disabled</Button><Button variant="outline" aria-invalid>Error</Button><Button variant="outline" size="icon" aria-label="Less"><Minus /></Button><Button variant="outline" size="icon" aria-label="More"><Plus /></Button></Row>
        </Part>
        <Part title="Badge"><Row><Badge>Neutral</Badge><Badge variant="accent">On the bill</Badge><Badge variant="ok">Passed</Badge><Badge variant="warn">Ask once more</Badge><Badge variant="error">Refused</Badge></Row></Part>
        <Part title="Input">
          <Input aria-label="Normal" placeholder="Normal" /><Input aria-label="Disabled" disabled value="Disabled" readOnly /><Input aria-label="Loading" aria-busy value="Loading" readOnly />
          <div><Input aria-label="Budget" aria-invalid aria-describedby="budget-fault" defaultValue="-20" /><p id="budget-fault" className="mt-1 text-destructive">The budget must be above 0.</p></div>
        </Part>
        <Part title="Textarea"><Textarea aria-label="Normal text" placeholder="Grows with the text" /><Textarea aria-label="Wrong text" aria-invalid defaultValue="With an error" /><Textarea aria-label="Closed text" disabled defaultValue="Disabled" /></Part>
        <Part title="Card">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="grid gap-3"><p>With an action</p><Button variant="outline">Choose</Button></Card><Card state="error">Error</Card>
            <Card state="disabled">Disabled</Card><Card state="loading"><Skeleton className="h-6 w-1/2" /><Skeleton className="mt-3 h-12" /></Card>
          </div>
        </Part>
        <Part title="Tabs and accordion">
          <Tabs defaultValue="one"><TabsList><TabsTrigger value="one">First</TabsTrigger><TabsTrigger value="two">Second</TabsTrigger><TabsTrigger value="three" disabled>Disabled</TabsTrigger></TabsList><TabsContent value="one" className="py-3">First text</TabsContent><TabsContent value="two" className="py-3">Second text</TabsContent></Tabs>
          <Accordion type="single" collapsible><AccordionItem value="a"><AccordionTrigger>Opens and closes</AccordionTrigger><AccordionContent>220 ms to open, 180 ms to close.</AccordionContent></AccordionItem><AccordionItem value="b" disabled><AccordionTrigger>Disabled</AccordionTrigger></AccordionItem></Accordion>
        </Part>
        <Part title="Dialog, sheet, tooltip">
          <Row>
            <Dialog><DialogTrigger asChild><Button variant="outline">Dialog</Button></DialogTrigger><DialogContent><DialogTitle>One question</DialogTitle><DialogDescription>It stops everything else until it has an answer.</DialogDescription><DialogFooter><DialogClose asChild><Button size="lg">Understood</Button></DialogClose></DialogFooter></DialogContent></Dialog>
            <Sheet><SheetTrigger asChild><Button variant="outline">Sheet</Button></SheetTrigger><SheetContent aria-describedby={undefined}><SheetTitle>From the right</SheetTitle></SheetContent></Sheet>
            <Tooltip><TooltipTrigger asChild><Button variant="outline">Tooltip</Button></TooltipTrigger><TooltipContent>A short help text</TooltipContent></Tooltip>
          </Row>
        </Part>
        <Part title="Toast and skeleton">
          <Row><Button variant="outline" onClick={() => toast.success('Saved')}>Success</Button><Button variant="outline" onClick={() => toast.error('Not possible', { description: 'With the reason of the server.' })}>Error</Button><Button variant="outline" onClick={() => toast.loading('Working', { duration: 2000 })}>Loading</Button></Row>
          <Skeleton className="h-12" /><Skeleton className="h-6 w-2/3" />
        </Part>
      </div>
    </main>
  );
}
