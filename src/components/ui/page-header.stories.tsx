import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PlusCircle } from 'lucide-react';
import { PageHeader } from './page-header';
import { Button } from './button';
import { StageBadge } from './status-badge';

const meta = {
  title: 'Design system/PageHeader',
  component: PageHeader,
  parameters: {
    docs: {
      description: {
        component:
          "Le haut de chaque page : fil d'Ariane, un seul `<h1>`, une description courte et les actions principales.",
      },
    },
  },
  args: {
    title: 'Mes tâches',
    description: 'Les dossiers qui attendent une action de votre part, les plus anciens en premier.',
  },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithActions: Story = {
  args: {
    actions: (
      <Button>
        <PlusCircle aria-hidden="true" />
        Créer un DAO
      </Button>
    ),
  },
};

export const DetailPage: Story = {
  args: {
    title: 'AO-2026-014 · Rénovation du réseau informatique',
    description: undefined,
    breadcrumbs: [{ label: 'Appels d’offres', href: '/daos' }, { label: 'AO-2026-014' }],
    actions: <Button variant="outline">Exporter</Button>,
    children: (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <StageBadge stage="VALIDATION_CE" />
        <span>
          <span className="font-medium">Prochaine action :</span> Contrôleur d’État — valider le DAO
        </span>
      </div>
    ),
  },
};
