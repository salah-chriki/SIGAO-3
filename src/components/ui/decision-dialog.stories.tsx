import * as React from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { DecisionDialog, type DecisionDialogProps } from './decision-dialog';
import { Button } from './button';
import { Alert, AlertDescription, AlertTitle } from './alert';

/** Stories render the dialog behind a trigger button, as it is used in the app. */
function WithTrigger({
  triggerLabel,
  ...props
}: Omit<DecisionDialogProps, 'open' | 'onOpenChange'> & { triggerLabel: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant={props.tone === 'destructive' ? 'destructive' : 'default'} onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <DecisionDialog
        {...props}
        open={open}
        onOpenChange={setOpen}
        onConfirm={async result => {
          await props.onConfirm(result);
          setOpen(false);
        }}
      />
    </>
  );
}

const meta = {
  title: 'Design system/DecisionDialog',
  component: WithTrigger,
  parameters: {
    docs: {
      description: {
        component:
          "Le dialogue unique des décisions du circuit (valider, retourner, réserve, rejet). Il dit ce qui va se passer, exige un commentaire quand c'est obligatoire, propose une date saisissable au clavier, et le bouton de confirmation répète l'action — jamais « OK ».",
      },
    },
  },
  args: { onConfirm: fn() },
} satisfies Meta<typeof WithTrigger>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Validate: Story = {
  args: {
    triggerLabel: 'Valider le DAO',
    title: 'Valider le DAO et le transmettre au Contrôleur d’État ?',
    description: 'Le Contrôleur d’État sera notifié et pourra examiner le dossier.',
    confirmLabel: 'Valider et transmettre',
    date: { label: 'Date de validation' },
    comment: { label: 'Commentaire', hint: 'Facultatif. Visible dans l’historique du dossier.' },
  },
};

export const ReturnWithRequiredComment: Story = {
  name: 'Return (comment required)',
  args: {
    triggerLabel: 'Retourner au ST',
    tone: 'destructive',
    title: 'Retourner le DAO au Service Technique ?',
    description: 'Le DAO repasse en élaboration. Le ST verra votre commentaire.',
    confirmLabel: 'Retourner au ST',
    comment: {
      label: 'Corrections demandées',
      required: true,
      placeholder: 'Précisez les pièces ou champs à corriger.',
    },
    date: { label: 'Date du retour' },
  },
};

export const ReserveWithContext: Story = {
  name: 'With context (SB reservation)',
  args: {
    triggerLabel: 'Publier malgré la réserve',
    tone: 'destructive',
    title: 'Publier l’appel d’offres malgré la réserve du SB ?',
    confirmLabel: 'Publier malgré la réserve',
    comment: { label: 'Justification', required: true },
    children: (
      <Alert>
        <AlertTitle>Réserve du Service Budget</AlertTitle>
        <AlertDescription>« L’estimation du lot 2 dépasse l’enveloppe budgétaire de 12 %. »</AlertDescription>
      </Alert>
    ),
  },
};
