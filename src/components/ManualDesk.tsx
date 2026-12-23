import type { FormEvent } from 'react';
import { ChatResults } from './ChatResults';
import type { OrderDesk } from './lib/use-order-desk';
import { ToolStepTrace } from './ToolStepTrace';

type ManualDeskProps = { desk: OrderDesk; onSearch: () => void; onAddDish: (dishId: string) => void };

/** Search without a model. The dishes go to the same till as those of Genie. */
export function ManualDesk({ desk, onSearch, onAddDish }: ManualDeskProps) {
  const { diet, exclude_allergens } = desk.rules;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSearch();
  }
  return (
    <section aria-label="Manual search and checkout" className="grid gap-4 border-t-3 border-[var(--plum)] pt-4">
      <form onSubmit={submit}>
        <label htmlFor="manual-prompt" className="font-semibold">Search the menus yourself, without a model</label>
        <div className="reply-row mt-2">
          <input
            id="manual-prompt" type="text" enterKeyHint="search" value={desk.prompt}
            onChange={(e) => desk.setPrompt(e.target.value)} className="field-input"
          />
          <button type="submit" disabled={desk.searching} aria-busy={desk.searching} className="btn-quiet shrink-0">
            {desk.searching ? 'Checking…' : 'Find dishes'}
          </button>
        </div>
      </form>
      {(diet || exclude_allergens) && (
        <p className="text-[15px]">
          Asked for in this order: {[diet, exclude_allergens && `no ${exclude_allergens.join(', ')}`].filter(Boolean).join(', ')}
        </p>
      )}
      {desk.searchResult && (
        <ChatResults
          result={desk.searchResult} activeMenu={desk.activeMenu} menuLoadingId={desk.menuLoadingId} addingDishId={desk.addingDishId}
          onAddDish={onAddDish} onOpenMenu={(id) => void desk.openMenu(id)} onCloseMenu={() => desk.setActiveMenu(null)}
        />
      )}
      <ToolStepTrace steps={desk.steps} />
    </section>
  );
}
