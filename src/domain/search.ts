import type { Catalog, Profile, SearchInput, SearchResult } from '@/contract';

// Contract stub. Owner: Codex. Rules in docs/core-contract.md, section 5.
export function searchCatalog(_catalog: Catalog, _profile: Profile, _input: SearchInput): SearchResult {
  throw new Error('search.ts is not written yet');
}
