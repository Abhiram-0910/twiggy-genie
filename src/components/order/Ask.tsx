import Link from 'next/link';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { itemsLine, isRunning, statusWords } from '@/components/lib/words';
import { Genie } from '@/components/parts/Genie';

/** Genie follows a line of text with his eyes. After this many letters he looks at its end. */
const LINE = 70;

export function Ask() {
  const { draft, history } = useTheDesk();
  const typed = draft.text.length;
  const running = history.orders?.find(isRunning);
  return (
    <section className="view v-ask">
      <h1 className="big">What do you want to eat?</h1>
      <Genie reads={typed ? Math.min(1, typed / LINE) : null} happy={typed > 0} />
      {running ? (
        <p role="status"><i className="dot" />{statusWords(running.status).word}: {itemsLine(running.items)}. <Link href="/orders">Follow it</Link></p>
      ) : <p>Say it your way. You see the bill first, and nothing is ordered until you say yes.</p>}
    </section>
  );
}
