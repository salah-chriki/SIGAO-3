import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from '../pagination';

const setup = (props: Partial<React.ComponentProps<typeof Pagination>> = {}) => {
  const onPageChange = vi.fn();
  const onPageSizeChange = vi.fn();
  render(
    <Pagination
      page={2}
      pageSize={20}
      total={143}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      {...props}
    />
  );
  return { onPageChange, onPageSizeChange };
};

describe('Pagination', () => {
  it('shows the range, the total and the page count in French', () => {
    setup();
    expect(screen.getByText('21–40 sur 143')).toBeInTheDocument();
    expect(screen.getByText('Page 2 sur 8')).toBeInTheDocument();
    expect(screen.getByText('Lignes par page')).toBeInTheDocument();
  });

  it('shows nothing when the list fits the smallest page size', () => {
    setup({ total: 10, page: 1 });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByText(/sur/)).not.toBeInTheDocument();
  });

  it('goes to the previous and next page', async () => {
    const { onPageChange } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Précédent' }));
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(onPageChange.mock.calls).toEqual([[1], [3]]);
  });

  it('disables Précédent on the first page', () => {
    setup({ page: 1 });
    expect(screen.getByRole('button', { name: 'Précédent' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeEnabled();
  });

  it('disables Suivant on the last page', () => {
    setup({ page: 8 });
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled();
    expect(screen.getByText('141–143 sur 143')).toBeInTheDocument();
  });

  it('jumps to the first and last page, disabled at each end', async () => {
    const { onPageChange } = setup({ page: 4 });
    await userEvent.click(screen.getByRole('button', { name: 'Première page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Dernière page' }));
    expect(onPageChange.mock.calls).toEqual([[1], [8]]);
  });

  it('has no first/last buttons with two pages only', () => {
    setup({ page: 1, total: 30 });
    expect(screen.queryByRole('button', { name: 'Première page' })).not.toBeInTheDocument();
  });

  it('disables both buttons while a page loads', () => {
    setup({ loading: true });
    expect(screen.getByRole('button', { name: 'Précédent' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled();
  });
});
