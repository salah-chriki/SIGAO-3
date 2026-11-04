import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DaoWorkspace } from './dao-workspace';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Project, User } from '@/lib/types';

const project = (stage: Project['stage'], extra: Partial<Project> = {}): Project => ({
  id: 'p1',
  name: 'Rénovation du réseau informatique',
  initiatorId: 'st1',
  divisionId: 'div1',
  directionId: 'dir1',
  stage,
  dao: {
    title: 'Câblage et équipements actifs des sites régionaux',
    reference: 'AO-2026-014',
    description: '',
    estimatedBudget: 1250000,
    documents: [],
    lots: [],
  } as unknown as Project['dao'],
  history: [
    {
      userId: 'st1',
      userName: 'Service Technique',
      role: 'ST',
      action: 'DAO_CREATED',
      timestamp: '2026-10-20T09:00:00Z',
      stage: 'ELABORATION',
    },
    {
      userId: 'st1',
      userName: 'Service Technique',
      role: 'ST',
      action: 'DAO_SUBMITTED_SM',
      timestamp: '2026-10-24T11:30:00Z',
      stage: 'VALIDATION_SM',
    },
  ],
  ...extra,
});

const sm = { id: 'sm1', fullName: 'Service Marché', role: 'SM', email: 'sm@onssa.gov.ma' } as User;
const ce = { ...sm, id: 'ce1', role: 'CE' } as User;

/** Stands in for DaoDetails (documents, lots, details), which needs the app's stores. */
const DetailsPlaceholder = () => (
  <Card>
    <CardHeader>
      <CardTitle>Documents du DAO</CardTitle>
    </CardHeader>
    <CardContent>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>CPS.pdf — Cahier des prescriptions spéciales</li>
        <li>RC.pdf — Règlement de consultation</li>
        <li>Avis.pdf — Avis d’appel d’offres</li>
      </ul>
    </CardContent>
  </Card>
);

const SmValidationActions = () => (
  <div className="space-y-3">
    <p className="text-sm text-muted-foreground">
      Vérifiez le dossier puis transmettez-le au Contrôleur d’État, ou retournez-le au ST.
    </p>
    <div className="flex flex-wrap gap-2">
      <Button>Valider et transmettre au CE</Button>
      <Button variant="destructive">Retourner au ST</Button>
    </div>
  </div>
);

const meta = {
  title: 'Pages/DaoWorkspace',
  component: DaoWorkspace,
  parameters: {
    nextjs: { appDirectory: true },
    docs: {
      description: {
        component:
          "La page d'un DAO pour tous les rôles : détails, documents, échéancier et historique à gauche ; à droite, un panneau « Prochaine action » qui reste visible et dit qui doit agir, avec les commandes du rôle. Sur petit écran, le panneau passe en premier.",
      },
    },
  },
  args: {
    project: project('VALIDATION_SM'),
    user: sm,
    showHistory: true,
    details: <DetailsPlaceholder />,
    actions: <SmValidationActions />,
  },
} satisfies Meta<typeof DaoWorkspace>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ItsYourTurn: Story = { name: 'À vous d’agir (SM, Validation SM)' };

export const WaitingForSomeoneElse: Story = {
  name: 'En attente d’un autre service (CE regarde un dossier en Validation SM)',
  args: { user: ce, actions: undefined },
};

export const Closed: Story = {
  name: 'Dossier clôturé',
  args: { project: project('CLOSED'), actions: undefined },
};
