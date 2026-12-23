import { isFriendLine } from '@/components/lib/till-state';
import { many, rupees } from '@/components/lib/words';
import { FoodMark } from '@/components/parts/FoodMark';
import { QtyStepper } from '@/components/parts/QtyStepper';
import type { Line, PersonBill } from '@/contract';

type LinesProps = {
  items: Line[];
  /** Set for a group: the lines stand below the person who eats them. */
  people?: PersonBill[] | null;
  busy: boolean;
  onChange: (line: Line, quantity: number) => void;
};

/** The dishes of a cart or a bill. Only the host's own lines can be changed here. */
export function Lines({ items, people, busy, onChange }: LinesProps) {
  const line = (item: Line, own: boolean) => (
    <div className="line" key={item.dish_id + item.name}>
      <div><b><FoodMark type={item.veg_type} />{item.name}</b><span className="soft extra">{rupees(item.unit_price)} each</span></div>
      {own ? <QtyStepper dish={item.name} quantity={item.quantity} disabled={busy} onChange={(quantity) => onChange(item, quantity)} /> : <span className="soft">{many(item.quantity, 'piece')}</span>}
      <b className="price">{rupees(item.line_total)}</b>
    </div>
  );
  if (!people || people.length < 2) return <div className="lines scroll">{items.map((item) => line(item, !isFriendLine(item.name)))}</div>;
  return (
    <div className="lines scroll">
      {people.filter(({ lines }) => lines.length > 0).map((person) => (
        <div key={person.number}>
          <p className="person"><span>{person.number === 0 ? 'You' : person.name ?? person.label}</span><span>{rupees(person.total)}</span></p>
          {person.lines.map((item) => line(item, person.number === 0))}
        </div>
      ))}
    </div>
  );
}
