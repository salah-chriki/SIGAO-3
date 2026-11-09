import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { userEvent, within } from 'storybook/test';
import { Check, PlusCircle, Trash2, X } from 'lucide-react';
import { Button } from './button';

/**
 * Every state of the Button. Hover, keyboard focus and pressed are real states driven by a play function (open the
 * story's Interactions panel), not classes faked for the picture.
 */
const meta = {
  title: 'Design system/Button',
  component: Button,
  args: { children: 'Enregistrer' },
  parameters: {
    docs: {
      description: {
        component:
          'Trois hauteurs (32, 40, 44 px). Survol : un pas plus sombre, jamais d’ombre. Désactivé : fond gris et texte gris (pas un variant pâli). Chargement : garde sa couleur et son libellé, `aria-busy`.',
      },
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

const VARIANTS = ['default', 'destructive', 'success', 'warning', 'outline', 'secondary', 'ghost', 'link'] as const;

export const Default: Story = {};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      {VARIANTS.map(v => (
        <Button key={v} variant={v}>
          {v}
        </Button>
      ))}
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm">Petit (32 px)</Button>
      <Button>Normal (40 px)</Button>
      <Button size="lg">Grand (44 px)</Button>
      <Button size="icon" aria-label="Ajouter">
        <PlusCircle aria-hidden="true" />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Supprimer">
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Button variant="success">
        <Check aria-hidden="true" />
        Valider l’appel d’offres
      </Button>
      <Button variant="destructive">
        <X aria-hidden="true" />
        Demander des révisions
      </Button>
    </div>
  ),
};

export const Hover: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole('button'));
  },
};

export const FocusVisible: Story = {
  render: args => (
    <div className="flex gap-3">
      <Button variant="outline">Avant</Button>
      <Button {...args} />
    </div>
  ),
  play: async () => {
    // Keyboard focus: the ring only appears for keyboard users (focus-visible)
    await userEvent.tab();
    await userEvent.tab();
  },
};

export const Active: Story = {
  play: async ({ canvasElement }) => {
    // Pointer held down on the button: the pressed state
    await userEvent.pointer({ keys: '[MouseLeft>]', target: within(canvasElement).getByRole('button') });
  },
};

export const Disabled: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      {VARIANTS.map(v => (
        <Button key={v} variant={v} disabled>
          {v}
        </Button>
      ))}
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button loading>Enregistrement…</Button>
      <Button variant="success" loading>
        Validation…
      </Button>
      <Button variant="destructive" loading>
        Suppression…
      </Button>
      <Button variant="outline" loading>
        Chargement…
      </Button>
    </div>
  ),
};

/** A long French label on a phone: the button wraps with its row instead of pushing the page wider. */
export const LongLabelNarrow: Story = {
  render: () => (
    <div className="flex w-80 flex-wrap gap-2 border p-2">
      <Button variant="outline">Réinitialiser un mot de passe</Button>
      <Button>Créer un utilisateur</Button>
    </div>
  ),
};
