import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { userEvent, within } from 'storybook/test';
import { Input } from './input';
import { Textarea } from './textarea';
import { Label } from './label';
import { FieldError, fieldErrorId } from './field-error';

/**
 * Input and Textarea share one look (field-styles.ts): white surface, 1 px field border (3.4:1), 16 px text on
 * phones, a keyboard-only focus ring, a readable disabled/read-only value and a built-in error state (aria-invalid).
 */
const meta = {
  title: 'Design system/Input',
  component: Input,
  render: args => (
    <div className="max-w-sm space-y-2">
      <Label htmlFor="field">Titre de l’appel d’offres</Label>
      <Input id="field" {...args} />
    </div>
  ),
  args: { placeholder: 'ex. : Rénovation du système informatique' },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Filled: Story = { args: { defaultValue: 'Acquisition d’équipements de laboratoire' } };

export const Hover: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole('textbox'));
  },
};

export const FocusVisible: Story = {
  play: async () => {
    await userEvent.tab();
  },
};

export const Disabled: Story = { args: { disabled: true, defaultValue: 'Valeur non modifiable' } };

/** A value filled in by the application (Direction, Division): grey surface, the value stays readable. */
export const ReadOnly: Story = { args: { readOnly: true, defaultValue: 'DAF' } };

export const Error: Story = {
  render: () => (
    <div className="max-w-sm space-y-2">
      <Label htmlFor="title-err">Titre de l’appel d’offres *</Label>
      <Input id="title-err" aria-invalid aria-describedby={fieldErrorId('title-err')} />
      <FieldError fieldId="title-err" message="Le titre de l’appel d’offres est obligatoire." />
    </div>
  ),
};

export const LongValue: Story = {
  args: {
    defaultValue:
      'Acquisition, installation et mise en service d’équipements de laboratoire d’analyses phytosanitaires et vétérinaires pour les postes frontaliers',
  },
};

export const TextareaStates: Story = {
  render: () => (
    <div className="grid max-w-3xl gap-6 md:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="ta-1">Description</Label>
        <Textarea id="ta-1" placeholder="Description détaillée du lot…" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="ta-2">Commentaire (désactivé)</Label>
        <Textarea id="ta-2" disabled defaultValue="Commentaire déjà transmis." />
      </div>
      <div className="space-y-2">
        <Label htmlFor="ta-3">Commentaire *</Label>
        <Textarea id="ta-3" aria-invalid aria-describedby={fieldErrorId('ta-3')} />
        <FieldError fieldId="ta-3" message="Un commentaire est obligatoire pour demander des révisions." />
      </div>
    </div>
  ),
};
