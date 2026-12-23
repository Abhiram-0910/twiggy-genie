import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import type { LabView } from '../use-lab-view';

/** Above the budget or 2,000 rupees the server orders nothing on the first yes and asks once more. */
export function SecondYes({ view: { desk, genie, bill, total } }: { view: LabView }) {
  const asked = desk.secondQuestion;
  const id = asked?.confirmation_id;
  if (!asked || !id) return null;
  // The first yes has used the bill up, so "Hold on" fetches a new one.
  const hold = () => void desk.runPreview();
  return (
    <Dialog open onOpenChange={(open) => !open && hold()}>
      <DialogContent>
        <DialogTitle>Order for ₹{total.toLocaleString('en-IN')} anyway?</DialogTitle>
        <DialogDescription>Nothing is ordered yet. {bill?.receipt.second_question.reasons.join(' ')}</DialogDescription>
        <DialogFooter>
          <Button variant="outline" size="lg" disabled={desk.placing} onClick={hold}>Hold on</Button>
          <Button size="lg" loading={desk.placing} onClick={() => void genie.confirmByHand(id, bill?.receipt ?? null)}>Yes, order it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
