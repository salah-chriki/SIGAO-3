/**
 * A deterministic "click everything" crawler for action panels (cleanup Phase 3). For each enabled button of a
 * freshly rendered panel it records what happens: the dialog it opens (outline), what confirming that dialog
 * does (callback calls with their arguments, requests sent, toasts), or that nothing happens. A second pass
 * first types into every empty field of the panel, which reaches the actions that need a comment.
 *
 * Results are keyed by button label, so they don't depend on markup order. Fixed inputs: text fields get
 * TEXT, number fields NUMBER; the date pickers keep the default date the dialog proposes (frozen clock).
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { backend } from './fake-backend';
import { clearToasts, toastLog } from './toast-log';
import { outline, patchDiff } from './dao-harness';
import type { Project } from '@/lib/types';

export const TEXT = 'Texte de test';
export const NUMBER = '1000';

const DATE_LABEL = /^(\d{1,2} \S+ \d{4}|Choisir une date|Sélectionner une date|Pick a date)$/i;
const DISMISS = /^(Annuler|Fermer|Close|Retour)$/i;
/** the dialog's primary action, when several buttons are enabled (pick lists, toggles) */
const CONFIRM =
  /^(Confirmer|Valider|Enregistrer|Envoyer|Transmettre|Signer|Approuver|Oui|Marquer|Retourner|Soumettre|Publier|Démarrer|Clôturer|Rejeter|Émettre|Déclarer|Passer)/i;
export const DIGITS = '001234567000089';

export type Calls = Record<string, unknown[][]>;

/** Wrap callback props so their calls are recorded (dates as ISO strings) */
export function spyCallbacks<P extends Record<string, unknown>>(props: P, calls: Calls): P {
  const out: Record<string, unknown> = { ...props };
  for (const [k, v] of Object.entries(props)) {
    if (typeof v !== 'function') continue;
    out[k] = (...args: unknown[]) => {
      (calls[k] ??= []).push(args.map(a => (a instanceof Date ? `Date(${a.toISOString()})` : a)));
      return (v as (...a: unknown[]) => unknown)(...args);
    };
  }
  return out as P;
}

const label = (b: HTMLElement) => (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim();

function enabledButtons(root: HTMLElement) {
  return within(root)
    .queryAllByRole('button')
    .filter(
      b =>
        !(b as HTMLButtonElement).disabled && b.getAttribute('aria-disabled') !== 'true' && !DATE_LABEL.test(label(b))
    );
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  });
}

async function fill(root: HTMLElement) {
  for (const el of within(root)
    .queryAllByRole('textbox')
    .concat(within(root).queryAllByRole('spinbutton')) as HTMLInputElement[]) {
    if (el.disabled || el.readOnly || el.value) continue;
    // amounts and counts are text fields with a numeric keyboard (so "1 250 000,50" is kept): numbers too
    const numeric = el.type === 'number' || el.inputMode === 'decimal' || el.getAttribute('inputmode') === 'decimal';
    await userEvent.type(el, numeric ? NUMBER : TEXT);
    if (!el.value) await userEvent.type(el, DIGITS); // fields that only accept digits (ICE)
  }
}

const openDialog = () => document.querySelector('[role="dialog"], [role="alertdialog"]') as HTMLElement | null;

export interface CrawlStep {
  dialog?: string;
  confirm?: string;
  confirmDisabled?: string[];
  calls: Calls;
  sent: unknown[];
  toasts: string[];
}

/**
 * Crawl one rendering. `mount` must render the panel (with spied callbacks writing into `calls`) and return the
 * panel's container. Each button is exercised on a fresh mount.
 */
export async function crawl(
  mount: (calls: Calls) => HTMLElement | Promise<HTMLElement>,
  opts: { prefill?: boolean; before?: Project } = {}
) {
  clearToasts();
  const probeCalls: Calls = {};
  const probe = await mount(probeCalls);
  if (opts.prefill) await fill(probe);
  const labels = enabledButtons(probe).map(label);
  const initial = outline(probe);
  cleanup();

  const steps: Record<string, CrawlStep> = {};
  const seen: Record<string, number> = {};
  for (const name of labels) {
    const n = (seen[name] = (seen[name] ?? 0) + 1);
    const key = n > 1 ? `${name} #${n}` : name;
    backend.calls = [];
    clearToasts();
    const calls: Calls = {};
    const root = await mount(calls);
    if (opts.prefill) await fill(root);
    const target = enabledButtons(root).filter(b => label(b) === name)[n - 1];
    const step: CrawlStep = { calls, sent: [], toasts: [] };
    if (target) {
      await userEvent.click(target);
      await settle();
      const dlg = openDialog();
      if (dlg) {
        await fill(dlg);
        step.dialog = outline(dlg);
        const candidates = enabledButtons(dlg).filter(
          b => !DISMISS.test(label(b)) && b.getAttribute('aria-label') !== 'Close'
        );
        const disabled = within(dlg)
          .queryAllByRole('button')
          .filter(b => (b as HTMLButtonElement).disabled)
          .map(label);
        if (disabled.length) step.confirmDisabled = disabled;
        const confirm =
          [...candidates].reverse().find(b => CONFIRM.test(label(b))) ?? candidates[candidates.length - 1];
        if (confirm) {
          step.confirm = label(confirm);
          await userEvent.click(confirm);
          await settle();
        }
      }
    } else {
      step.dialog = '(button not found on a fresh render)';
    }
    step.sent = backend
      .writes()
      .map(w =>
        opts.before && w.method === 'PATCH' && /^projects\/[^/]+$/.test(w.path)
          ? { PATCH: w.path, ...patchDiff(opts.before, w.body as Record<string, unknown>) }
          : { [w.method]: w.path, body: w.body }
      );
    step.toasts = [...toastLog];
    steps[key] = step;
    cleanup();
  }
  return { initial, steps };
}

/**
 * Render helper that returns the panel's wrapper. No <Toaster />: the toast store is module-global, so a
 * rendered Toaster shows earlier tests' toasts; toasts are read from toast-log.ts instead.
 */
export function mountWith(ui: ReactElement) {
  const { container } = render(<div data-panel>{ui}</div>);
  return container.querySelector('[data-panel]') as HTMLElement;
}

export { screen };
