import { itemsLine, rupees } from '@/components/lib/words';
import { DIET_WORDS, plain } from '@/components/lib/words';
import { Button } from '@/components/parts/Button';
import { Icon } from '@/components/parts/Icon';
import { Roll } from '@/components/parts/Roll';
import type { FriendRules, PersonBill } from '@/contract';

type PeopleProps = {
  people: (PersonBill & { rules?: FriendRules | null })[];
  you: number;
  total: number;
  /** Only the host can take a friend out. */
  onRemove?: (friend: number) => void;
  busy?: number | string | null;
};
const rulesLine = ({ diet, allergens, unlabelled_allergies }: FriendRules) => [
  DIET_WORDS[diet], ...(allergens.length ? [`no ${allergens.map(plain).join(', ')}`] : []), ...(unlabelled_allergies.length ? [`warn about ${unlabelled_allergies.join(', ')}`] : []),
].join(', ');

/** Who ordered what. `name` is the text of a stranger and is shown as text only. */
export function People({ people, you, total, onRemove, busy }: PeopleProps) {
  return (
    <>
      <div className="sheet-scroll">
        <h2>Who ordered what</h2>
        <div className="scroll">
          {people.map(({ number, name, label, lines, total: own, rules }) => (
            <div className="who" key={number}>
              <span className={`av ${number === you ? 'you' : ''}`} aria-hidden="true">{number === 0 ? 'H' : [...(name ?? label)][0]?.toUpperCase()}</span>
              <div>
                <b>{number === 0 ? (you === 0 ? 'You, host' : 'Host') : name ?? label}{number === you && you !== 0 && ', you'}</b>
                <p className="soft">{lines.length ? itemsLine(lines) : 'Still choosing'}</p>
                {rules && <p className="soft">{rulesLine(rules)}</p>}
              </div>
              <b>{own > 0 && rupees(own)}</b>
              {onRemove && number !== 0 && <Button className="round" aria-label={`Take ${name ?? label} out of the group`} busy={busy === number} onClick={() => onRemove(number)}><Icon name="x" /></Button>}
            </div>
          ))}
        </div>
      </div>
      <div className="total"><span>Total for {people.length === 1 ? 'one' : people.length}</span><Roll big>{rupees(total)}</Roll></div>
    </>
  );
}
