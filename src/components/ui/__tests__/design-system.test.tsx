import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { FormField } from '../form-field';
import { Input } from '../input';
import { SearchableSelect } from '../searchable-select';
import { DataTable, type DataTableColumn } from '../data-table';
import { DecisionDialog } from '../decision-dialog';
import { PageHeader } from '../page-header';
import { StageBadge } from '../status-badge';

describe('FormField', () => {
  it('links the label, hint and error to the control', () => {
    render(
      <FormField id="budget" label="Montant" hint="Hors taxes." error="Obligatoire." required>
        <Input />
      </FormField>
    );
    const input = screen.getByLabelText(/Montant/);
    expect(input).toHaveAttribute('id', 'budget');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Hors taxes. Obligatoire.');
    expect(screen.getByText('(obligatoire)')).toHaveClass('sr-only');
  });

  it('is not invalid and has no description without hint or error', () => {
    render(
      <FormField label="Titre">
        <Input />
      </FormField>
    );
    const input = screen.getByLabelText('Titre');
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('keeps an aria-describedby the control already had', () => {
    render(
      <>
        <p id="extra">Voir le guide.</p>
        <FormField label="Titre" error="Trop court.">
          <Input aria-describedby="extra" />
        </FormField>
      </>
    );
    expect(screen.getByLabelText('Titre')).toHaveAccessibleDescription('Voir le guide. Trop court.');
  });

  it('passes the wiring to a render-prop control', () => {
    render(
      <FormField id="pm" label="Projet" error="Sélectionnez un projet.">
        {control => (
          <button type="button" {...control}>
            Choisir
          </button>
        )}
      </FormField>
    );
    expect(screen.getByRole('button', { name: 'Projet' })).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('SearchableSelect', () => {
  it('Enter picks the matching project and leaves the filter alone when the query has no match', () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect
        value="all"
        leading={{ value: 'all', label: 'Tous les projets' }}
        options={[{ value: 'budget', label: 'Étude budgétaire' }]}
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByRole('combobox'));
    const search = screen.getByRole('combobox', { name: 'Rechercher…' });
    fireEvent.change(search, { target: { value: 'inexistant' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(search, { target: { value: 'etude' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('budget');
  });
});

describe('DataTable', () => {
  type Row = { id: string; name: string; amount: number };
  const rows: Row[] = [
    { id: 'a', name: 'Beta', amount: 20 },
    { id: 'b', name: 'alpha', amount: 100 },
    { id: 'c', name: 'Gamma', amount: 3 },
  ];
  const columns: DataTableColumn<Row>[] = [
    { id: 'name', header: 'Nom', cell: r => r.name, sortValue: r => r.name },
    { id: 'amount', header: 'Montant', cell: r => String(r.amount), sortValue: r => r.amount },
  ];
  const names = () => screen.getAllByRole('rowheader').map(c => c.textContent);

  it('sorts from the header button and reports it with aria-sort', () => {
    render(<DataTable columns={columns} rows={rows} getRowId={r => r.id} caption="Dossiers" />);
    expect(names()).toEqual(['Beta', 'alpha', 'Gamma']);

    fireEvent.click(screen.getByRole('button', { name: 'Trier par Montant' }));
    expect(names()).toEqual(['Gamma', 'Beta', 'alpha']);
    expect(screen.getByRole('columnheader', { name: /Montant/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('columnheader', { name: /Nom/ })).toHaveAttribute('aria-sort', 'none');

    fireEvent.click(screen.getByRole('button', { name: 'Trier par Montant' }));
    expect(names()).toEqual(['alpha', 'Beta', 'Gamma']);
    expect(screen.getByRole('columnheader', { name: /Montant/ })).toHaveAttribute('aria-sort', 'descending');
  });

  it('sorts text case-insensitively in French order', () => {
    render(
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={r => r.id}
        caption="Dossiers"
        defaultSort={{ columnId: 'name', direction: 'asc' }}
      />
    );
    expect(names()).toEqual(['alpha', 'Beta', 'Gamma']);
  });

  it('has a caption and an empty state', () => {
    render(<DataTable columns={columns} rows={[]} getRowId={r => r.id} caption="Dossiers" emptyState="Rien ici." />);
    expect(screen.getByRole('table', { name: 'Dossiers' })).toBeInTheDocument();
    expect(screen.getByText('Rien ici.')).toBeInTheDocument();
  });
});

describe('DecisionDialog', () => {
  it('refuses to confirm without a required comment, then confirms with it', async () => {
    const onConfirm = vi.fn();
    render(
      <DecisionDialog
        open
        onOpenChange={() => {}}
        title="Retourner au ST ?"
        confirmLabel="Retourner au ST"
        tone="destructive"
        comment={{ label: 'Motif', required: true }}
        date={{ label: 'Date', defaultValue: new Date(2026, 10, 4) }}
        onConfirm={onConfirm}
      />
    );
    const dialog = screen.getByRole('dialog', { name: 'Retourner au ST ?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retourner au ST' }));

    const comment = within(dialog).getByLabelText(/Motif/);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(comment).toHaveAttribute('aria-invalid', 'true');
    expect(comment).toHaveAccessibleDescription('Un commentaire est obligatoire pour cette décision.');
    expect(comment).toHaveFocus();

    fireEvent.change(comment, { target: { value: '  Pièce CPS manquante ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retourner au ST' }));
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({ comment: 'Pièce CPS manquante', date: new Date(2026, 10, 4) })
    );
  });

  it('rejects a date before the minimum', () => {
    const onConfirm = vi.fn();
    render(
      <DecisionDialog
        open
        onOpenChange={() => {}}
        title="Valider ?"
        confirmLabel="Valider"
        date={{ label: 'Date', defaultValue: new Date(2026, 0, 1), min: new Date(2026, 5, 1) }}
        onConfirm={onConfirm}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Date/)).toHaveAccessibleDescription(/antérieure au 01\/06\/2026/);
  });
});

describe('PageHeader', () => {
  it('renders one h1 and marks the last breadcrumb as the current page', () => {
    render(
      <PageHeader
        title="AO-2026-014"
        breadcrumbs={[{ label: 'Appels d’offres', href: '/daos' }, { label: 'AO-2026-014' }]}
      />
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const nav = screen.getByRole('navigation', { name: "Fil d’Ariane" });
    expect(within(nav).getByRole('link', { name: 'Appels d’offres' })).toHaveAttribute('href', '/daos');
    expect(within(nav).getByText('AO-2026-014')).toHaveAttribute('aria-current', 'page');
  });
});

describe('StageBadge', () => {
  it('shows the stage name as text, not colour alone', () => {
    render(<StageBadge stage="VALIDATION_CE" />);
    expect(screen.getByText('Validation CE')).toBeInTheDocument();
  });
});
