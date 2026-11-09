import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { userEvent } from 'storybook/test';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog';
import { Button } from './button';
import { Input } from './input';
import { Label } from './label';

/**
 * Dialog and AlertDialog share one surface (dialog-styles.ts): card background, radius 12 px on every screen,
 * overlay shadow, a labelled 32 × 32 close button. A destructive confirmation is red.
 */
const meta = {
  title: 'Design system/Dialog',
  component: Dialog,
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Valider l’appel d’offres</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmer la validation ?</DialogTitle>
          <DialogDescription>L’appel d’offres sera transmis au Service Budget.</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
};

export const Open: Story = {
  render: () => (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmer la validation ?</DialogTitle>
          <DialogDescription>
            L’appel d’offres sera validé et transmis au Service Budget pour la validation de l’estimation. Cette action
            est irréversible.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="action-date">Date de l’action</Label>
          <Input id="action-date" defaultValue="8 novembre 2026" />
        </div>
        <DialogFooter>
          <Button variant="outline">Annuler</Button>
          <Button variant="success">Valider l’appel d’offres</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const OpenKeyboardOnClose: Story = {
  ...Open,
  play: async () => {
    // Focus moves inside the dialog; Shift+Tab reaches the close button and shows its ring
    await userEvent.tab({ shift: true });
  },
};

export const DestructiveConfirmation: Story = {
  render: () => (
    <AlertDialog defaultOpen>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Supprimer</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer cet utilisateur ?</AlertDialogTitle>
          <AlertDialogDescription>
            Cette action est irréversible. L’utilisateur « Fatima-Zahra El Idrissi (Service des Marchés) » sera
            définitivement supprimé.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive">Supprimer</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ),
};

export const LoadingConfirm: Story = {
  render: () => (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Publication de l’appel d’offres</DialogTitle>
          <DialogDescription>Envoi en cours, ne fermez pas la fenêtre.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled>
            Annuler
          </Button>
          <Button loading>Confirmer et publier</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};
