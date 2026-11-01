// Fixtures shared by the pending-actions widget tests for both paths (PER_VIEW_DATA off and on), so both are
// held to the same expected actions (perf/adr/0002 step 2). Not to be edited during the migration.
import { screen, within } from '@testing-library/react';

const market = (stage: string, signedByST: boolean, budgetApproved: boolean | null) => ({
  id: `m-${stage}-${signedByST}-${budgetApproved}`,
  stage,
  contract: { signedByST, budgetApproved },
});

// Shaped like /api/projects items (only the fields the widget reads, plus noise it must ignore)
export const FIXTURE_PROJECTS = [
  { id: 'p1', name: 'Validation SM', stage: 'VALIDATION_SM', directionId: 'dir-a', markets: [] },
  { id: 'p2', name: 'Elaboration', stage: 'ELABORATION', directionId: 'dir-a', markets: [] },
  { id: 'p3', name: 'Validation CE', stage: 'VALIDATION_CE', directionId: 'dir-b', markets: [] },
  { id: 'p4', name: 'Estimation SB', stage: 'VALIDATION_ESTIMATION_SB', directionId: 'dir-unknown', markets: [] },
  {
    id: 'p5',
    name: 'Contrat ST',
    stage: 'CONTRACTING',
    directionId: 'dir-a',
    markets: [market('CONTRACTING', true, true), market('CONTRACTING', false, null)],
  },
  {
    id: 'p6',
    name: 'Budget SB',
    stage: 'CONTRACTING',
    directionId: 'dir-b',
    markets: [market('CONTRACTING', true, null)],
  },
  {
    id: 'p7',
    name: 'Contrat signé',
    stage: 'CONTRACTING',
    directionId: 'dir-a',
    markets: [market('CONTRACTING', true, true), market('EXECUTION', false, null)],
  },
  { id: 'p8', name: 'Sans marché', stage: 'CONTRACTING', directionId: 'dir-a', markets: [] },
  { id: 'p9', name: 'Publication', stage: 'TENDERING', directionId: 'dir-a', markets: [] },
  {
    id: 'p10',
    name: 'Réception attendue',
    stage: 'RECEPTION',
    directionId: 'dir-a',
    markets: [],
    execution: { status: 'En attente de réception' },
  },
  {
    id: 'p11',
    name: 'Réception provisoire',
    stage: 'RECEPTION',
    directionId: 'dir-b',
    markets: [],
    execution: { status: 'x', receptionCommission: ['u'], receptionReport: null },
  },
  {
    id: 'p12',
    name: 'Paiement SM',
    stage: 'LIQUIDATION',
    directionId: 'dir-a',
    markets: [],
    execution: { invoice: { isCertified: true } },
    payment: { status: 'À traiter' },
  },
  {
    id: 'p13',
    name: 'Paiement SOR',
    stage: 'LIQUIDATION',
    directionId: 'dir-a',
    markets: [],
    payment: { status: 'En examen SOR' },
  },
  {
    id: 'p14',
    name: 'Paiement TP',
    stage: 'LIQUIDATION',
    directionId: 'dir-b',
    markets: [],
    payment: { status: 'En examen TP' },
  },
  {
    id: 'p15',
    name: 'Liquidation calme',
    stage: 'LIQUIDATION',
    directionId: 'dir-b',
    markets: [],
    payment: { status: 'Payé' },
  },
];

export const DIRECTIONS = [
  { id: 'dir-a', name: 'Direction A', abbreviation: 'DA' },
  { id: 'dir-b', name: 'Direction B', abbreviation: 'DB' },
];

// [role badge, direction abbreviation shown, action text, project name, link]
export const EXPECTED_ACTIONS = [
  ['SM', 'DA', 'Valider le DAO', 'Projet: Validation SM', '/dao/p1'],
  ['CE', 'DB', "Évaluer l'appel d'offres", 'Projet: Validation CE', '/dao/p3'],
  ['SB', '', "Valider l'estimation", 'Projet: Estimation SB', '/dao/p4'],
  ['ST', 'DA', 'Signer le(s) contrat(s) (technique)', 'Projet: Contrat ST', '/dao/p5'],
  ['SB', 'DB', 'Approuver le(s) budget(s)', 'Projet: Budget SB', '/dao/p6'],
  ['ST', 'DA', 'Désigner la commission', 'Projet: Réception attendue', '/dao/p10'],
  ['ST', 'DB', 'Valider la réception provisoire', 'Projet: Réception provisoire', '/dao/p11'],
  ['SM', 'DA', 'Initier le dossier de paiement', 'Projet: Paiement SM', '/dao/p12'],
  ['SOR', 'DA', 'Examiner le dossier de paiement', 'Projet: Paiement SOR', '/dao/p13'],
  ['TP', 'DB', 'Approuver le paiement final', 'Projet: Paiement TP', '/dao/p14'],
];

export function renderedActions() {
  const items = screen.getAllByRole('link').map(a => a.closest('div.flex.items-start') as HTMLElement);
  return items.map(item => {
    const badgeCol = item.firstElementChild as HTMLElement;
    const textCol = item.lastElementChild as HTMLElement;
    return [
      badgeCol.firstElementChild?.textContent ?? '',
      badgeCol.children[1]?.textContent ?? '',
      textCol.querySelector('p')?.textContent ?? '',
      within(textCol).getByRole('link').textContent,
      within(textCol).getByRole('link').getAttribute('href'),
    ];
  });
}
