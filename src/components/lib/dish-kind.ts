import kinds from '../../../data/dish-kinds.json';

const KINDS: Record<string, string> = kinds;

/** The kind of drawing for a dish. "(Large)" or "(Friend 1)" at the end of a name says nothing about the kind. */
export function dishKind(name: string): string {
  for (let rest = name; rest; rest = rest.replace(/ ?\([^()]*\)$/, '')) {
    const kind = KINDS[rest];
    if (kind) return kind;
    if (!rest.endsWith(')')) break;
  }
  return 'plate';
}
