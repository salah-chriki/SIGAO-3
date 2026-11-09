import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { userEvent, within } from 'storybook/test';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
import { Label } from './label';
import { FieldError, fieldErrorId } from './field-error';

/**
 * The Select trigger is the same field as Input (field-styles.ts). Options highlight with the grey hover surface
 * (accent), the chosen one carries a check — never a solid blue row.
 */
function StageSelect(props: { disabled?: boolean; invalid?: boolean; value?: string; id?: string }) {
  const id = props.id ?? 'stage';
  return (
    <div className="max-w-xs space-y-2">
      <Label htmlFor={id}>Étape</Label>
      <Select disabled={props.disabled} defaultValue={props.value}>
        <SelectTrigger
          id={id}
          aria-invalid={props.invalid || undefined}
          aria-describedby={props.invalid ? fieldErrorId(id) : undefined}
        >
          <SelectValue placeholder="Toutes les étapes" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ELABORATION">Élaboration</SelectItem>
          <SelectItem value="VALIDATION_CE">Validation CE</SelectItem>
          <SelectItem value="VALIDATION_ESTIMATION_SB">Validation estimation SB</SelectItem>
          <SelectItem value="TENDERING">Appel d’offres</SelectItem>
          <SelectItem value="CLOSED" disabled>
            Clôturé (indisponible)
          </SelectItem>
        </SelectContent>
      </Select>
      {props.invalid && <FieldError fieldId={id} message="Choisissez une étape." />}
    </div>
  );
}

const meta = {
  title: 'Design system/Select',
  component: StageSelect,
} satisfies Meta<typeof StageSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Placeholder: Story = {};

export const WithValue: Story = { args: { value: 'VALIDATION_CE' } };

export const Hover: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole('combobox'));
  },
};

export const FocusVisible: Story = {
  play: async () => {
    await userEvent.tab();
  },
};

export const Open: Story = {
  args: { value: 'VALIDATION_CE' },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('combobox'));
  },
};

export const Disabled: Story = { args: { disabled: true, value: 'ELABORATION' } };

export const Error: Story = { args: { invalid: true } };
