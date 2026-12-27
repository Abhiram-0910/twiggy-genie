import { isFriendLine } from '@/components/lib/till-state';
import { useWords } from '@/components/lib/use-language';
import { rupees } from '@/components/lib/words';
import { FoodMark } from '@/components/parts/FoodMark';
import { QtyStepper } from '@/components/parts/QtyStepper';
import type { Line, PersonBill } from '@/contract';
import { KitchenRequestPicker } from './KitchenRequestPicker';

type LinesProps = {
  items: Line[];
  /** Set for a group: the lines stand below the person who eats them. */
  people?: PersonBill[] | null;
  busy: boolean;
  onChange: (line: Line, quantity: number) => void;
  onRequests?: (line: Line, next: string[]) => Promise<string | null | void>;
};

/** The dishes of a cart or a bill. Only the host's own lines can be changed here. */
export function Lines({ items, people, busy, onChange, onRequests }: LinesProps) {
  const t = useWords();
  const line = (item: Line, own: boolean) => (
    <div className="line" key={item.dish_id + item.name}>
      <div className="line-main">
        <b><FoodMark type={item.veg_type} />{item.name}</b>
        <div className="line-sub">
          <span className="soft extra">{t('{price} each', { price: rupees(item.unit_price) })}</span>
          {own && onRequests ? (
            <KitchenRequestPicker
              dishName={item.name}
              requests={(item.kitchen_requests ?? []).map((r) => r.text)}
              disabled={busy}
              onChange={(next) => onRequests(item, next)}
            />
          ) : (item.kitchen_requests?.length ?? 0) > 0 && (
            <ul className="kitchen-req-tags">
              {item.kitchen_requests!.map((r) => <li key={r.id} className="kitchen-req-chip">{r.text}</li>)}
            </ul>
          )}
        </div>
      </div>
      {own ? <QtyStepper dish={item.name} quantity={item.quantity} disabled={busy} onChange={(quantity) => onChange(item, quantity)} /> : <span className="soft">{t.count(item.quantity, '{count} piece', '{count} pieces')}</span>}
      <b className="price">{rupees(item.line_total)}</b>
    </div>
  );
  if (!people || people.length < 2) return <div className="lines scroll">{items.map((item) => line(item, !isFriendLine(item.name)))}</div>;
  return (
    <div className="lines scroll">
      {people.filter(({ lines }) => lines.length > 0).map((person) => (
        <div key={person.number}>
          <p className="person"><span>{person.number === 0 ? t('You') : person.name ?? person.label}</span><span>{rupees(person.total)}</span></p>
          {person.lines.map((item) => line(item, person.number === 0))}
        </div>
      ))}
    </div>
  );
}
