import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DataTable, type DataTableColumn } from './data-table';
import { StageBadge, StatusBadge } from './status-badge';
import type { ProjectStage } from '@/lib/types';
import { formatMAD } from '@/lib/format-amount';

interface Row {
  id: string;
  reference: string;
  title: string;
  stage: ProjectStage;
  budget: number;
  waitingDays: number;
}

const rows: Row[] = [
  {
    id: '1',
    reference: 'AO-2026-014',
    title: 'Rénovation du réseau informatique',
    stage: 'VALIDATION_CE',
    budget: 1250000,
    waitingDays: 9,
  },
  {
    id: '2',
    reference: 'AO-2026-009',
    title: 'Équipement des laboratoires régionaux',
    stage: 'TENDERING',
    budget: 4800000,
    waitingDays: 2,
  },
  {
    id: '3',
    reference: 'AO-2026-021',
    title: 'Maintenance des véhicules de service',
    stage: 'ELABORATION',
    budget: 320000,
    waitingDays: 0,
  },
  {
    id: '4',
    reference: 'AO-2025-117',
    title: 'Fourniture de réactifs',
    stage: 'LIQUIDATION',
    budget: 760000,
    waitingDays: 15,
  },
];

const columns: DataTableColumn<Row>[] = [
  {
    id: 'reference',
    header: 'Référence',
    cell: r => <span className="font-mono">{r.reference}</span>,
    sortValue: r => r.reference,
  },
  { id: 'title', header: 'Intitulé', cell: r => r.title, sortValue: r => r.title },
  { id: 'stage', header: 'Étape', cell: r => <StageBadge stage={r.stage} /> },
  {
    id: 'budget',
    header: 'Montant estimé',
    align: 'right',
    cell: r => `${formatMAD(r.budget)}`,
    sortValue: r => r.budget,
  },
  {
    id: 'waiting',
    header: 'En attente depuis',
    cell: r =>
      r.waitingDays >= 7 ? (
        <StatusBadge tone="warning">{r.waitingDays} jours</StatusBadge>
      ) : (
        `${r.waitingDays} jour${r.waitingDays > 1 ? 's' : ''}`
      ),
    sortValue: r => r.waitingDays,
  },
];

const meta = {
  title: 'Design system/DataTable',
  component: DataTable<Row>,
  parameters: {
    docs: {
      description: {
        component:
          "Tableau de données : tri au clavier (bouton dans l’en-tête, `aria-sort`), légende pour les lecteurs d’écran, en-tête de ligne, état vide. Texte des cellules en 14 px.",
      },
    },
  },
  args: {
    columns,
    rows,
    getRowId: r => r.id,
    caption: "Appels d’offres de la direction",
    defaultSort: { columnId: 'waiting', direction: 'desc' },
  },
} satisfies Meta<typeof DataTable<Row>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const VisibleCaption: Story = { args: { showCaption: true } };

/** 4 rows shown 10 at a time would need no pager: this one repeats the rows to show it. */
export const Paged: Story = {
  args: {
    rows: Array.from({ length: 34 }, (_, i) => ({
      ...rows[i % rows.length],
      id: `r${i}`,
      reference: `AO-2026-${String(i + 1).padStart(3, '0')}`,
    })),
    pageSize: 10,
  },
};

export const Empty: Story = {
  args: { rows: [], emptyState: 'Aucun dossier ne correspond à vos filtres.' },
};
