import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { userEvent, within } from 'storybook/test';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card';
import { Button } from './button';
import { Amount } from './amount';

/**
 * In-page cards are flat (1 px border, no shadow). `interactive` cards — a card that is itself a link — are raised
 * and their border darkens on hover. Titles are 18 px and wrap: no truncation, no clipped accents.
 */
const meta = {
  title: 'Design system/Card',
  component: Card,
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Élaboration du DAO</CardTitle>
        <CardDescription>Modifiez les informations du dossier d’appel d’offres.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm">Contenu de la carte.</CardContent>
      <CardFooter>
        <Button variant="outline">Annuler</Button>
        <Button>Enregistrer</Button>
      </CardFooter>
    </Card>
  ),
};

function ProjectCardSample() {
  return (
    <a href="#dao" className="block max-w-xs rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card interactive>
        <CardHeader>
          <p className="font-mono text-xs text-muted-foreground">AO-2026-014</p>
          <CardTitle className="line-clamp-2">
            Fourniture de réactifs, consommables et kits de diagnostic sérologique — accord-cadre à bons de commande
          </CardTitle>
          <CardDescription>Initié par : Abdelilah Benali-Ouazzani</CardDescription>
        </CardHeader>
        <CardContent className="text-sm">
          <Amount value={60000003} />
        </CardContent>
      </Card>
    </a>
  );
}

export const Interactive: Story = { render: () => <ProjectCardSample /> };

export const InteractiveHover: Story = {
  render: () => <ProjectCardSample />,
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole('link'));
  },
};

export const InteractiveFocusVisible: Story = {
  render: () => <ProjectCardSample />,
  play: async () => {
    await userEvent.tab();
  },
};

/** Accented capitals and descenders are never clipped (the old CardTitle cut « É » with leading-none). */
export const AccentedLongTitle: Story = {
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Échéancier prévisionnel vs réel — Élaboration, Évaluation, Exécution</CardTitle>
      </CardHeader>
    </Card>
  ),
};

/** In a narrow grid column, a long title wraps inside the card instead of pushing the page wider (WCAG 1.4.10). */
export const NarrowGrid: Story = {
  render: () => (
    <div className="grid w-80 grid-cols-2 gap-3">
      <Card>
        <CardHeader>
          <CardTitle>Appels d’offres de vos directions et divisions</CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Anticonstitutionnellement</CardTitle>
        </CardHeader>
      </Card>
    </div>
  ),
};
