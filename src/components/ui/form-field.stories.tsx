import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FormField } from './form-field';
import { Input } from './input';
import { Textarea } from './textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

const meta = {
  title: 'Design system/FormField',
  component: FormField,
  parameters: {
    docs: {
      description: {
        component:
          "Label, aide, champ et erreur reliés une seule fois : `<label for>`, `aria-describedby` vers l’aide et l’erreur, `aria-invalid` et bordure rouge. Passez un seul élément, ou une fonction pour les contrôles composés (Select, sélecteur de date).",
      },
    },
  },
  args: { label: "Titre de l’appel d’offres", children: <Input placeholder="ex. : Rénovation du réseau" /> },
} satisfies Meta<typeof FormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Required: Story = { args: { required: true } };

export const WithHint: Story = {
  args: {
    label: 'Montant estimé (MAD)',
    hint: 'Montant hors taxes, sans séparateur de milliers.',
    required: true,
    children: <Input type="number" inputMode="decimal" />,
  },
};

export const WithError: Story = {
  args: {
    label: 'Montant estimé (MAD)',
    hint: 'Montant hors taxes.',
    required: true,
    error: 'Le montant estimé doit être supérieur à 0.',
    children: <Input type="number" defaultValue="0" />,
  },
};

export const Textarea_: Story = {
  name: 'Textarea',
  args: {
    label: 'Motif du retour',
    required: true,
    error: 'Un commentaire est obligatoire pour cette décision.',
    children: <Textarea rows={3} />,
  },
};

export const RenderPropForSelect: Story = {
  name: 'Select (render prop)',
  args: {
    label: 'Projet associé',
    required: true,
    error: 'Sélectionnez le projet associé.',
    children: control => (
      <Select>
        <SelectTrigger {...control}>
          <SelectValue placeholder="Sélectionner un projet…" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="p1">Modernisation des laboratoires</SelectItem>
          <SelectItem value="p2">Réseau informatique régional</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
};
