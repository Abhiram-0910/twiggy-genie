import { describe, expect, it } from 'vitest';
import { readWish, wishLink } from '@/components/lib/wish';

const hashOf = (link: string) => new URL(link, 'https://example.com').hash;

describe('a wish in the address of the order page', () => {
  it.each([
    "order something spicy under ₹300, no peanuts, I'm vegetarian", 'dosa & chai + 2 idli = 100% #1', 'मुझे कुछ तीखा चाहिए', '<img src=x onerror=alert(1)>', 'one\ntwo',
  ])('comes back as it was: %s', (wish) => expect(readWish(hashOf(wishLink(wish)))).toBe(wish));

  it('stands after the #, so no server sees it', () => {
    const { pathname, search } = new URL(wishLink('no dairy'), 'https://example.com');
    expect([pathname, search]).toEqual(['/order', '']);
  });

  it('is left out when it is empty or longer than the field, and other hashes are no wish', () => {
    expect(readWish(`#wish=${'a'.repeat(500)}`)).toHaveLength(500);
    for (const hash of ['', '#', '#wish=', '#wish=%20', `#wish=${'a'.repeat(501)}`, '#abc123', '#wish=%']) {
      expect(readWish(hash)).toBe(hash === '#wish=%' ? '%' : null);
    }
  });
});
