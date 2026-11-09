import { describe, expect, it } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
} from '../alert-dialog';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
}

function Confirm({ onConfirm }: { onConfirm: () => unknown }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger>Supprimer…</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer le document ?</AlertDialogTitle>
          <AlertDialogDescription>Cette action est irréversible.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Supprimer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

describe('AlertDialogAction with an async onClick', () => {
  it('keeps the dialog open and busy until the work is done, then closes it', async () => {
    const work = deferred<void>();
    const user = userEvent.setup();
    render(<Confirm onConfirm={() => work.promise} />);
    await user.click(screen.getByText('Supprimer…'));
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));

    const confirm = screen.getByRole('button', { name: 'Supprimer' });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    expect(confirm).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();

    // Escape does not close it in the middle of the work
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    await act(async () => work.resolve());
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('stays open, ready for a retry, when the work resolves to false', async () => {
    const user = userEvent.setup();
    render(<Confirm onConfirm={async () => false} />);
    await user.click(screen.getByText('Supprimer…'));
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Supprimer' })).not.toBeDisabled());
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('closes straight away with a synchronous onClick, as before', async () => {
    const user = userEvent.setup();
    render(<Confirm onConfirm={() => undefined} />);
    await user.click(screen.getByText('Supprimer…'));
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });
});
