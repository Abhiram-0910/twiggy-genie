import { GroupTools } from './GroupTools';
import type { OrderDesk } from './lib/use-order-desk';

/** The limits of this order, the preview and the group link. */
export function CartTools({ desk, main }: { desk: OrderDesk; main: boolean }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Max rupees
          <input
            type="number" min={1} inputMode="numeric" placeholder="Optional" className="field-input"
            value={desk.maxTotal} disabled={desk.previewing} onChange={(e) => desk.setMaxTotal(e.target.value)}
          />
        </label>
        <label>
          Max minutes
          <input
            type="number" min={1} inputMode="numeric" placeholder="Optional" className="field-input"
            value={desk.maxEta} disabled={desk.previewing} onChange={(e) => desk.setMaxEta(e.target.value)}
          />
        </label>
      </div>
      <button
        type="button" disabled={desk.previewing} aria-busy={desk.previewing} onClick={() => void desk.runPreview()}
        className={`w-full ${main ? 'btn-primary' : 'btn-quiet'}`}
      >
        {desk.previewing ? 'Checking the bill…' : 'Preview order'}
      </button>
      <GroupTools desk={desk} />
    </>
  );
}
