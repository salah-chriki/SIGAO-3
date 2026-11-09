import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CheckCircle2, Filter, Package } from 'lucide-react';
import { EmptyState } from './empty-state';
import { Button } from './button';
import { Amount } from './amount';

/** The one "nothing here" pattern, and the one money format. */
const meta = {
  title: 'Design system/EmptyState',
  component: EmptyState,
  args: { title: 'Aucune action requise', description: 'Aucun appel d’offres ne nécessite votre action pour le moment.' },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoResultWithAction: Story = {
  args: {
    title: 'Aucun résultat',
    description: 'Aucun dossier ne correspond à ces filtres.',
    icon: Filter,
    action: (
      <Button variant="outline" size="sm">
        Effacer les filtres
      </Button>
    ),
  },
};

export const CompactInTable: Story = {
  args: { compact: true, title: 'Aucun dossier n’attend votre action pour le moment.', description: undefined, icon: CheckCircle2 },
};

export const WaitingForData: Story = {
  args: { title: 'Les marchés seront affichés après l’attribution des lots.', description: undefined, icon: Package },
};

/** Amounts: 2 decimals, French grouping, fixed-width digits; they line up when right-aligned. */
export const Amounts: Story = {
  render: () => (
    <div className="inline-flex flex-col items-end gap-1 text-sm">
      <Amount value={60000003} />
      <Amount value={16500001.5} />
      <Amount value={34500002.25} />
      <Amount value={7500} />
      <Amount value={null} />
    </div>
  ),
};
