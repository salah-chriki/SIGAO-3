import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { StageBadge, StatusBadge } from './status-badge';
import { STAGES } from '@/lib/organization';

const meta = {
  title: 'Design system/StatusBadge',
  component: StatusBadge,
  parameters: {
    docs: {
      description: {
        component:
          "Un statut = texte + icône + couleur (jamais la couleur seule, WCAG 1.4.1). Fond teinté et texte foncé : chaque ton atteint 4,5:1. `StageBadge` affiche l'étape d'un DAO avec le même libellé partout.",
      },
    },
  },
  args: { tone: 'neutral', children: 'Brouillon' },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const AllTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StatusBadge tone="neutral">Brouillon</StatusBadge>
      <StatusBadge tone="info">Publié</StatusBadge>
      <StatusBadge tone="pending">En attente</StatusBadge>
      <StatusBadge tone="success">Validé</StatusBadge>
      <StatusBadge tone="warning">Réserve</StatusBadge>
      <StatusBadge tone="danger">Retourné</StatusBadge>
    </div>
  ),
};

export const Stages: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {STAGES.map(stage => (
        <StageBadge key={stage} stage={stage} />
      ))}
    </div>
  ),
};
