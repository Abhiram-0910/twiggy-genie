import { describe, expect, it } from 'vitest';
import { readBans } from '@/agent/bans';
import { readWishes } from '@/agent/requests';

// The Haiku run of 27 December: Genie said that he had told the kitchen, and nothing was on the bill, because code knew only the short word.
describe('"do not put it in", as Telugu says it', () => {
  it.each(['వేయొద్దు', 'వెయ్యొద్దు', 'వేయవద్దు', 'వేయకండి', 'వెయ్యకండి', 'వేయకు', 'veyoddu', 'veyyoddu', 'veyakandi', 'veyaku', 'veyyaku'])('%s', (word) => {
    const latin = /^[a-z]/.test(word);
    const [onion, garlic, peanut] = latin ? ['ullipaya', 'vellulli', 'palli'] : ['ఉల్లిపాయ', 'వెల్లుల్లి', 'పల్లీలు'];
    expect(readWishes(`${onion}, ${garlic} ${word}`).map(({ text }) => text)).toEqual(['No onion', 'No garlic']);
    expect(readBans(`${peanut} ${word}`).exclude_allergens).toEqual(['peanuts']);
  });
  it.each(['ఉల్లిపాయ వేయండి', 'ullipaya veyandi'])('"%s" asks for it', (message) => expect(readWishes(message).filter(({ kind }) => kind === 'leave_out')).toEqual([]));
});
