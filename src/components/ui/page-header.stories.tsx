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
          "Le haut de chaque page : fil d’Ariane, un seul `<h1>`, une description courte et les actions principales.",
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

/** A long DAO name: 24 px on phones, 30 px from md, clamped to 3 lines (full name in the tooltip). */
export const LongTitleWithBack: Story = {
  args: {
    back: { href: '/daos' },
    title:
      'Acquisition, installation et mise en service d’équipements de laboratoire d’analyses phytosanitaires et vétérinaires pour les postes frontaliers de Tanger Med, Bab Sebta et Guerguerat',
    description: 'AO-2026-014',
  },
};

/** On a phone the actions wrap under the title instead of pushing the page wider. */
export const NarrowWithActions: Story = {
  args: {
    title: 'Utilisateurs',
    description: 'Tous les utilisateurs du système.',
    actions: (
      <>
        <Button variant="outline">Réinitialiser un mot de passe</Button>
        <Button>
          <PlusCircle aria-hidden="true" />
          Créer un utilisateur
        </Button>
      </>
    ),
  },
  decorators: [Story => <div className="w-80">{Story()}</div>],
};
