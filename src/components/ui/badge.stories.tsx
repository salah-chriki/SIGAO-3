import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Badge } from './badge';
import { PriorityBadge, RoleBadge, StageBadge, StatusBadge, YesNoBadge } from './status-badge';
import { PROJECT_STAGES } from '@/lib/organization';
import type { ProjectStage } from '@/lib/types';

/**
 * Badges are tints with dark text (≥ 4.5:1), 14 px, radius 4 px, not interactive. A workflow value always goes
 * through its domain badge so it reads the same everywhere: StageBadge, PriorityBadge, RoleBadge, YesNoBadge.
 */
const meta = {
  title: 'Design system/Badge',
  component: Badge,
  args: { children: 'Libellé' },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge>Information</Badge>
      <Badge variant="secondary">Neutre</Badge>
      <Badge variant="success">À temps</Badge>
      <Badge variant="warning">3 j de retard</Badge>
      <Badge variant="destructive">12 j de retard</Badge>
      <Badge variant="outline" className="font-mono">
        AO-2026-014
      </Badge>
    </div>
  ),
};

export const StatusTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StatusBadge tone="neutral">Brouillon</StatusBadge>
      <StatusBadge tone="info">En cours</StatusBadge>
      <StatusBadge tone="pending">En attente</StatusBadge>
      <StatusBadge tone="success">Validé</StatusBadge>
      <StatusBadge tone="warning">À vérifier</StatusBadge>
      <StatusBadge tone="danger">Rejeté</StatusBadge>
    </div>
  ),
};

/** Every stage, with the one tone it has everywhere (list, inbox, project, history, status strip). */
export const AllStages: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(Object.values(PROJECT_STAGES) as ProjectStage[]).map(stage => (
        <StageBadge key={stage} stage={stage} />
      ))}
    </div>
  ),
};

export const DomainBadges: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <PriorityBadge priority="Élevée" />
      <PriorityBadge priority="Moyenne" />
      <PriorityBadge priority="Faible" />
      <RoleBadge>ST</RoleBadge>
      <RoleBadge>Administrateur</RoleBadge>
      <YesNoBadge value />
      <YesNoBadge value={false} />
      <YesNoBadge value yes="Actif" no="Inactif" />
    </div>
  ),
};

export const InATableRow: Story = {
  render: () => (
    <table className="text-sm">
      <tbody>
        <tr className="border-b">
          <td className="px-3 py-3">Fourniture de réactifs et kits de diagnostic</td>
          <td className="px-3 py-3">
            <StageBadge stage={PROJECT_STAGES.VALIDATION_CE as ProjectStage} />
          </td>
          <td className="px-3 py-3">
            <RoleBadge>ST</RoleBadge>
          </td>
        </tr>
      </tbody>
    </table>
  ),
};
