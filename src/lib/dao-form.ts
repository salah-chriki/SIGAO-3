import type { Lot, Nature, PassationMode, Priority } from '@/lib/types';
import { amountError, parseAmount } from '@/lib/format-amount';

/** A lot as edited in the DAO form: the amount stays the text the user typed until it is saved. */
export interface FormLot {
  id?: string;
  lotNumber: string;
  title: string;
  description: string;
  estimatedBudget: string;
}

/** The fields of the DAO form, shared by "Créer un DAO" and the ST's elaboration form. */
export interface DaoFormValues {
  title: string;
  description: string;
  lots: FormLot[];
  projectMasterId?: string;
  launchDate?: Date;
  priority: Priority;
  nature: Nature;
  passationMode: PassationMode;
}

export const PRIORITIES: Priority[] = ['Faible', 'Moyenne', 'Élevée'];
export const NATURES: Nature[] = ['Services', 'Travaux', 'Fournitures'];
export const PASSATION_MODES: PassationMode[] = ['AO', 'BC'];

/** Same limit as the API (CreateDaoDto / ProjectService). */
export const DAO_TITLE_MAX = 200;

export const lotName = (lot: FormLot, count: number) => (count === 1 ? 'Lot unique' : `Lot ${lot.lotNumber}`);

/** Per-field lot errors keyed by input id (`lot-title-0`, `lot-budget-0`…). */
export function getLotErrors(lots: FormLot[]): Record<string, string> {
  const errors: Record<string, string> = {};
  lots.forEach((lot, i) => {
    const name = lotName(lot, lots.length);
    if (!lot.title.trim()) errors[`lot-title-${i}`] = `${name} – le titre est obligatoire.`;
    const budget = amountError(lot.estimatedBudget, { label: 'le montant estimé' });
    if (budget) errors[`lot-budget-${i}`] = `${name} – ${budget.charAt(0).toLowerCase()}${budget.slice(1)}`;
  });
  return errors;
}

export const areLotsValid = (lots: FormLot[]) => lots.length > 0 && Object.keys(getLotErrors(lots)).length === 0;

/** Sum of the amounts that read as numbers (the total shown under the lots). */
export const computeTotalBudget = (lots: FormLot[]) =>
  lots.reduce((sum, lot) => {
    const value = parseAmount(lot.estimatedBudget);
    return sum + (Number.isNaN(value) ? 0 : value);
  }, 0);

/**
 * Every field error of the DAO form keyed by field id, in screen order (the error summary reads top to bottom).
 * The same rules as the API, so a form that passes here is not refused there.
 */
export function getDaoFormErrors(v: DaoFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!v.title.trim()) errors['project-title'] = 'Le titre de l’appel d’offres est obligatoire.';
  else if (v.title.trim().length > DAO_TITLE_MAX)
    errors['project-title'] = `Le titre ne peut pas dépasser ${DAO_TITLE_MAX} caractères.`;
  if (!v.projectMasterId) errors['project-master'] = 'Sélectionnez le projet associé.';
  Object.assign(errors, getLotErrors(v.lots));
  if (!v.launchDate) errors['launch-date'] = 'Saisissez la date prévue pour le lancement (jj/mm/aaaa).';
  return errors;
}

/** The lots as the API stores them: trimmed text, the amount as a number, numbered 1..n. */
export function toModelLots(lots: FormLot[]): Lot[] {
  return lots.map((lot, i) => ({
    ...(lot.id ? { id: lot.id } : {}),
    lotNumber: lot.lotNumber || String(i + 1),
    title: lot.title.trim(),
    description: lot.description.trim(),
    estimatedBudget: parseAmount(lot.estimatedBudget) || 0,
  })) as Lot[];
}

/** A saved amount back into the form, written the French way ("1250000,5"), no grouping so it stays editable. */
export const amountToFormText = (value: number | null | undefined) =>
  value === null || value === undefined || Number.isNaN(value) ? '' : String(value).replace('.', ',');
