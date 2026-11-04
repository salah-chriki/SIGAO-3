import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TaskInbox } from './task-inbox';
import type { InboxTask } from '@/lib/task-inbox';

const today = new Date(2026, 10, 4);
const daysAgo = (n: number) => new Date(today.getTime() - n * 86_400_000);

const tasks: InboxTask[] = [
  {
    id: '1',
    projectId: 'p1',
    reference: 'AO-2026-021',
    title: 'Maintenance des véhicules de service',
    stage: 'ELABORATION',
    action: 'Corriger le DAO retourné',
    waitingFor: 'ST',
    kind: 'correction',
    note: 'SM : le CPS ne mentionne pas les pénalités de retard.',
    since: daysAgo(3),
    waitingDays: 3,
    directionId: 'd1',
  },
  {
    id: '2',
    projectId: 'p2',
    reference: 'AO-2026-014',
    title: 'Rénovation du réseau informatique',
    stage: 'VALIDATION_CE',
    action: 'Examiner et valider le DAO',
    waitingFor: 'CE',
    kind: 'action',
    since: daysAgo(12),
    waitingDays: 12,
    directionId: 'd2',
  },
  {
    id: '3',
    projectId: 'p3',
    reference: 'AO-2025-117',
    title: 'Fourniture de réactifs',
    stage: 'LIQUIDATION',
    action: 'Examiner le dossier de paiement',
    waitingFor: 'SOR',
    kind: 'action',
    since: today,
    waitingDays: 0,
    directionId: 'd1',
  },
  {
    id: '4',
    projectId: 'p4',
    title: 'Équipement des laboratoires régionaux',
    stage: 'ELABORATION',
    action: 'Compléter et soumettre le brouillon',
    waitingFor: 'ST',
    kind: 'draft',
  },
];

const meta = {
  title: 'Pages/TaskInbox',
  component: TaskInbox,
  parameters: {
    nextjs: { appDirectory: true },
    docs: {
      description: {
        component:
          "« Mes tâches » : la page d'accueil de chaque rôle. Dossiers retournés d'abord, puis les plus anciens ; l'action à faire est écrite sur chaque ligne. Les attentes de 7 jours ou plus sont signalées par un badge (pas seulement par la couleur).",
      },
    },
  },
  args: { title: 'Dossiers en attente de votre action', tasks },
} satisfies Meta<typeof TaskInbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MyTasks: Story = {};

export const Supervision: Story = {
  args: {
    title: 'Actions en attente, tous services',
    tasks: tasks.filter(t => t.kind !== 'draft'),
    showWaitingFor: true,
    directionNames: new Map([
      ['d1', 'DCSPV'],
      ['d2', 'DSI'],
    ]),
  },
};

export const Empty: Story = { args: { tasks: [] } };
