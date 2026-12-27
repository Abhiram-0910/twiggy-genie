'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useTheDesk } from '@/components/frame/DeskProvider';
import { saveProfile } from '@/components/lib/api';
import { refusalWords } from '@/components/lib/refusal-words';
import { useWords } from '@/components/lib/use-language';
import { Button } from '@/components/parts/Button';
import { RulePicker, wordsOf, type EatingRules } from '@/components/parts/RulePicker';
import { ALLERGENS, MAX_REQUEST_LENGTH, MAX_REQUESTS } from '@/contract';

const PRESETS = [
  'No onion',
  'No garlic',
  'Less oil',
  'Less spicy',
  'Extra spicy',
  'Gravy separate',
] as const;

const ALLERGY_RE = new RegExp(
  `\\b(${[...ALLERGENS, 'peanut', 'peanuts', 'nut', 'nuts', 'milk', 'lactose', 'wheat', 'celiac', 'soya', 'shrimp', 'prawn', 'crab', 'lobster', 'mustard', 'sesame', 'fish', 'allergy', 'allergic', 'intolerant'].join('|').replaceAll('_', '[ _]')})\\b`,
  'i',
);

export function looksLikeAllergyRequest(text: string): boolean {
  return ALLERGY_RE.test(text);
}

type KitchenRequestPickerProps = {
  dishName: string;
  requests: string[];
  compact?: boolean;
  disabled?: boolean;
  onChange: (next: string[]) => Promise<string | null | void> | void;
};

export function KitchenRequestPicker({
  dishName,
  requests,
  compact = false,
  disabled = false,
  onChange,
}: KitchenRequestPickerProps) {
  const { account, rulesChanged } = useTheDesk();
  const t = useWords();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [allergyMode, setAllergyMode] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [savingRules, setSavingRules] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [rulesSaved, setRulesSaved] = useState(false);
  const [editingRules, setEditingRules] = useState<EatingRules>(() => ({
    diet: account.profile?.diet ?? 'veg',
    allergens: account.profile?.allergens ?? [],
    words: (account.profile?.unlabelled_allergies ?? []).join(', '),
  }));

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  function openDialog(asAllergy = false) {
    setServerError(null);
    setRulesError(null);
    setRulesSaved(false);
    setAllergyMode(asAllergy);
    if (account.profile) {
      setEditingRules({
        diet: account.profile.diet,
        allergens: account.profile.allergens,
        words: account.profile.unlabelled_allergies.join(', '),
      });
    }
    setOpen(true);
  }

  async function applyNext(next: string[]) {
    setServerError(null);
    const err = await onChange(next);
    if (typeof err === 'string' && err) {
      setServerError(err);
    }
  }

  async function addRequest(raw: string) {
    const clean = raw.trim().slice(0, MAX_REQUEST_LENGTH);
    if (!clean || disabled) return;
    if (looksLikeAllergyRequest(clean)) {
      setAllergyMode(true);
      return;
    }
    if (requests.includes(clean) || requests.length >= MAX_REQUESTS) return;
    setDraft('');
    await applyNext([...requests, clean]);
  }

  async function togglePreset(preset: string) {
    if (disabled) return;
    if (requests.includes(preset)) {
      await applyNext(requests.filter((r) => r !== preset));
    } else if (requests.length < MAX_REQUESTS) {
      await applyNext([...requests, preset]);
    }
  }

  async function removeRequest(text: string) {
    if (disabled) return;
    await applyNext(requests.filter((r) => r !== text));
  }

  async function saveUpdatedRules() {
    if (!account.profile || savingRules) return;
    setSavingRules(true);
    setRulesError(null);
    setRulesSaved(false);
    const res = await saveProfile({
      city: account.profile.city,
      diet: editingRules.diet,
      allergens: [...editingRules.allergens, ...wordsOf(editingRules.words)],
      budget: account.profile.budget,
      address: account.profile.address,
    });
    setSavingRules(false);
    if (!res.ok) {
      setRulesError(refusalWords(res.refusal, t));
      return;
    }
    rulesChanged(res.profile);
    setRulesSaved(true);
  }

  return (
    <div className={`kitchen-ask ${compact ? 'compact' : ''}`}>
      <button
        type="button"
        className={`btn ${compact ? 'kitchen-ask-compact' : 'bare kitchen-ask-toggle'}`}
        aria-label={t('Ask the kitchen for {dish}', { dish: dishName })}
        onClick={() => openDialog(false)}
      >
        {compact
          ? (requests.length > 0 ? t('Ask ({count})', { count: requests.length }) : t('Ask the kitchen'))
          : (requests.length > 0 ? t('Ask the kitchen ({count})', { count: requests.length }) : t('Ask the kitchen'))}
      </button>

      {!compact && requests.length > 0 && (
        <ul className="kitchen-req-tags" aria-label={t('Kitchen requests for {dish}', { dish: dishName })}>
          {requests.map((req) => (
            <li key={req} className="kitchen-req-chip">{req}</li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        className="kitchen-dialog night"
        aria-label={allergyMode ? t('Your rules') : t('Kitchen requests for {dish}', { dish: dishName })}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
      >
        <div className="kitchen-dialog-inner">
          <div className="kitchen-dialog-head">
            <h2>{allergyMode ? t('Your rules') : `${t('Ask the kitchen')}: ${dishName}`}</h2>
            <Button onClick={() => setOpen(false)}>{t('Close')}</Button>
          </div>

          {allergyMode ? (
            <div className="stack">
              <p className="f-problem" role="alert">
                {t('An allergy belongs to your food rules, not a kitchen request. Your rules are open.')}
              </p>
              {account.profile ? (
                <>
                  <RulePicker city={account.profile.city} value={editingRules} onChange={setEditingRules} />
                  {rulesError && <p className="f-problem" role="alert">{rulesError}</p>}
                  {rulesSaved && <p className="soft" role="status">{t('Saved. It counts from the next bill.')}</p>}
                  <div className="actions">
                    <Button className="firm" busy={savingRules} onClick={() => void saveUpdatedRules()}>
                      {t('Save my rules')}
                    </Button>
                    <Button onClick={() => setAllergyMode(false)}>{t('Ask the kitchen')}</Button>
                  </div>
                </>
              ) : (
                <div className="actions">
                  <Link className="btn firm" href="/profile">{t('Profile')}</Link>
                  <Button onClick={() => setAllergyMode(false)}>{t('Ask the kitchen')}</Button>
                </div>
              )}
            </div>
          ) : (
            <div className="stack">
              <div className="chips wrap" role="group" aria-label={t('Kitchen requests for {dish}', { dish: dishName })}>
                {PRESETS.map((preset) => {
                  const active = requests.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      className="chip"
                      aria-pressed={active}
                      disabled={disabled || (!active && requests.length >= MAX_REQUESTS)}
                      onClick={() => void togglePreset(preset)}
                    >
                      {t(preset)}
                    </button>
                  );
                })}
              </div>

              <div className="kitchen-custom-row">
                <input
                  type="text"
                  maxLength={MAX_REQUEST_LENGTH}
                  value={draft}
                  disabled={disabled || requests.length >= MAX_REQUESTS}
                  aria-label={t('Own words for {dish} (up to {max} characters)', { dish: dishName, max: MAX_REQUEST_LENGTH })}
                  placeholder={t('Own words (80 characters max)')}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void addRequest(draft);
                    }
                  }}
                />
                <Button
                  className="firm"
                  disabled={disabled || !draft.trim() || requests.length >= MAX_REQUESTS}
                  onClick={() => void addRequest(draft)}
                >
                  {t('Add')}
                </Button>
              </div>

              {serverError && <p className="f-problem" role="alert">{serverError}</p>}

              {requests.length > 0 && (
                <ul className="kitchen-req-tags">
                  {requests.map((req) => (
                    <li key={req} className="kitchen-req-chip">
                      <span>{req}</span>
                      <button
                        type="button"
                        className="kitchen-req-remove"
                        aria-label={t('Remove {request}', { request: req })}
                        disabled={disabled}
                        onClick={() => void removeRequest(req)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <p className="soft">
                {t('At most {max} requests per dish.', { max: MAX_REQUESTS })}
              </p>
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}
