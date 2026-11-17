/**
 * "Documents du DAO" v2: the pieces of the dossier, in one place (ux-audit/documents-du-dao-phase3-metrics-policy.md).
 * The server holds the same rules in SIGAO-API/Services/DossierPolicy.cs: change both together.
 *
 * The required list is a HYPOTHESIS until the procurement decree article is known (phase 3 doc §2): today's config
 * (Avis, RC, CPS) plus the Note de présentation (decision 4).
 */
import type { DocumentCategory, ProjectStage } from './types';
import { PROJECT_STAGES } from './organization';

export interface DossierPiece {
  category: DocumentCategory;
  /** backend enum value */
  backend: string;
  /** full label, as a slot title */
  label: string;
  /** "Ajouter …" */
  addLabel: string;
  /** must be present before the ST submits to the SM */
  requiredToSubmit: boolean;
  /** a validator must read it (current file version) before moving the DAO on */
  mustRead: boolean;
  /** optional piece the stage's editor is expected to add: its empty slot is shown to them there, not hidden */
  expectedAt?: ProjectStage[];
}

/** In dossier order. Every category is a slot; required ones come first in the UI. */
export const DOSSIER_PIECES: DossierPiece[] = [
  {
    category: 'Avis de l’appel d’offre',
    backend: 'AvisDeLAppelDOffre',
    label: "Avis de l’appel d’offres",
    addLabel: "Ajouter l’avis",
    requiredToSubmit: true,
    mustRead: true,
  },
  {
    category: 'RC',
    backend: 'Rc',
    label: 'Règlement de consultation (RC)',
    addLabel: 'Ajouter le RC',
    requiredToSubmit: true,
    mustRead: true,
  },
  {
    category: 'CPS',
    backend: 'Cps',
    label: 'Cahier des prescriptions spéciales (CPS)',
    addLabel: 'Ajouter le CPS',
    requiredToSubmit: true,
    mustRead: true,
  },
  {
    category: 'Note de présentation',
    backend: 'NoteDePresentation',
    label: 'Note de présentation',
    addLabel: 'Ajouter la note',
    requiredToSubmit: true,
    mustRead: true,
  },
  { category: 'Accord du DG', backend: 'AccordDg', label: 'Accord du DG', addLabel: "Ajouter l’accord", requiredToSubmit: false, mustRead: false, expectedAt: [PROJECT_STAGES.READY_FOR_PUBLICATION] },
  { category: 'Marché', backend: 'Marche', label: 'Marché', addLabel: 'Ajouter le marché', requiredToSubmit: false, mustRead: false, expectedAt: [PROJECT_STAGES.CONTRACTING] },
  { category: 'OS', backend: 'Os', label: 'Ordre de service (OS)', addLabel: "Ajouter l’OS", requiredToSubmit: false, mustRead: false, expectedAt: [PROJECT_STAGES.EXECUTION] },
  { category: 'Autre', backend: 'Autre', label: 'Autres documents', addLabel: 'Ajouter un document', requiredToSubmit: false, mustRead: false },
];

/**
 * A piece of the dossier is ONE document whose file can have several versions (2026-11-17): a new file for a piece that
 * already has its document is a new version of it, never a second document. « Autres documents » alone gathers several
 * unrelated files. The server holds the same rule (DocumentManagementService.HoldsOneDocument).
 */
export const holdsOneDocument = (category: DocumentCategory): boolean => category !== 'Autre';

export const pieceOf = (category: DocumentCategory | undefined): DossierPiece =>
  DOSSIER_PIECES.find(p => p.category === category) ?? DOSSIER_PIECES[DOSSIER_PIECES.length - 1];

/** Required pieces are checked when the DAO leaves ELABORATION (submission to the SM). */
export function requiredToSubmit(stage: ProjectStage): DocumentCategory[] {
  return stage === PROJECT_STAGES.ELABORATION ? DOSSIER_PIECES.filter(p => p.requiredToSubmit).map(p => p.category) : [];
}

/** Stages at which the person validating must have read the mustRead pieces. */
export const READING_STAGES: ProjectStage[] = [
  PROJECT_STAGES.EXAMEN_SM,
  PROJECT_STAGES.VALIDATION_CE,
  PROJECT_STAGES.VALIDATION_ESTIMATION_SB,
];

/**
 * File-name based guess for the category, used only to pre-select the piece when a file is added from the general
 * "Ajouter des documents" button. Whole words or prefixes only: "marche.pdf" used to match RC ("ma-rc-he").
 */
export function guessCategory(fileName: string): DocumentCategory {
  const words = fileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\.[a-z0-9]+$/, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const has = (...w: string[]) => w.some(x => words.includes(x));
  const starts = (p: string) => words.some(x => x.startsWith(p));
  if (has('cps') || (has('cahier') && has('prescriptions'))) return 'CPS';
  if (has('rc') || (has('reglement') && has('consultation'))) return 'RC';
  if (has('avis')) return 'Avis de l’appel d’offre';
  if (has('note') && (has('presentation') || words.length <= 3)) return 'Note de présentation';
  if (has('accord') && has('dg')) return 'Accord du DG';
  if (has('os') || (has('ordre') && has('service'))) return 'OS';
  if (starts('marche')) return 'Marché';
  return 'Autre';
}
