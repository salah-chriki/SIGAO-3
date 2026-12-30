import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmStep, useConfirmStep } from './confirm-step';

function Example({ destructive = false }: { destructive?: boolean }) {
  const step = useConfirmStep();
  return (
    <Dialog defaultOpen>
      <DialogContent {...step.contentProps}>
        {step.confirming ? (
          <ConfirmStep
            step={step}
            title={destructive ? 'Enregistrer la décision ?' : 'Désigner cette commission ?'}
            description={
              destructive
                ? 'Des réserves seront notifiées au prestataire.'
                : 'Les membres seront officiellement désignés pour la commission de réception.'
            }
            variant={destructive ? 'destructive' : 'default'}
            onConfirm={() => new Promise(r => setTimeout(r, 1500))}
          >
            {destructive ? (
              'Peinture à reprendre au premier étage.'
            ) : (
              <ul className="list-disc space-y-1 pl-5">
                <li>Karim Alaoui</li>
                <li>Sara Benali</li>
              </ul>
            )}
          </ConfirmStep>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Formulaire</DialogTitle>
              <DialogDescription>« Enregistrer » ouvre le récapitulatif dans la même fenêtre.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button {...step.triggerProps}>Enregistrer</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

const meta = { title: 'Shared/ConfirmStep', component: Example } satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Confirmation: Story = {};
export const Destructive: Story = { args: { destructive: true } };
