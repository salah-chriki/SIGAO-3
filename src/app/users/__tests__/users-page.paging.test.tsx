/**
 * /users: the list is filtered and paged by GET users/page, one page at a time. The page and the page size live
 * in the URL, a filter goes back to page 1, and after a delete the current page is fetched again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

type Row = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  directionId: string;
  directionAbbreviation: string;
};

const backend = vi.hoisted(() => ({
  users: [] as Row[],
  pageQueries: [] as Record<string, string>[],
}));

vi.mock('@/lib/api', async () =>
  (await import('@/test/characterization/with-mutate-api')).withMutateApi({
    fetchFromApi: vi.fn(async (path: string, options: RequestInit = {}) => {
      const [p, qs] = path.split('?');
      if (p === 'users/page') {
        const q = Object.fromEntries(new URLSearchParams(qs));
        backend.pageQueries.push(q);
        const matching = backend.users.filter(
          u =>
            (!q.search || u.fullName.toLowerCase().includes(q.search.toLowerCase())) &&
            (!q.role || u.role === q.role) &&
            (!q.status || (u as { accountStatus?: string }).accountStatus === q.status)
        );
        const size = Number(q.pageSize ?? 20);
        const page = Number(q.page ?? 1);
        return { items: matching.slice((page - 1) * size, page * size), total: matching.length };
      }
      if (p === 'users' && (options.method ?? 'GET') === 'GET') return backend.users;
      if (p.startsWith('users/') && options.method === 'DELETE') {
        backend.users = backend.users.filter(u => u.id !== p.slice('users/'.length));
        return {};
      }
      throw new Error(`Resource not found: ${path} (404)`);
    }),
  })
);
vi.mock('@/hooks/withAuth', () => ({ withAuth: (Component: unknown) => Component }));
vi.mock('next/navigation', async () => ({
  useRouter: (await import('@/test/url-search-params')).useRouter,
  usePathname: (await import('@/test/url-search-params')).usePathname,
  useSearchParams: (await import('@/test/url-search-params')).useSearchParams,
}));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import UsersRoute from '../page';
import { setUrl } from '@/test/url-search-params';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';

Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const makeUsers = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `u${i + 1}`,
    fullName: `Utilisateur ${String(i + 1).padStart(2, '0')}`,
    email: `u${i + 1}@x.ma`,
    role: i % 2 === 0 ? 'ST' : 'SM',
    directionId: 'dir-a',
    directionAbbreviation: 'DA',
  }));

const names = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(r =>
      within(r)
        .getAllByRole('cell')[0]
        .textContent?.replace(/^(Modifier |Voir votre profil : )/, '')
    );
// rows of the table (each account is also a card, shown instead of the table on phones)
const realRows = () =>
  screen.queryAllByRole('table').reduce((n, t) => n + within(t).queryAllByText(/^Utilisateur \d\d$/).length, 0);
const next = () => screen.getByRole('button', { name: 'Suivant' });

async function renderPage() {
  render(<UsersRoute />);
  await waitFor(() => expect(realRows()).toBeGreaterThan(0)); // the loading skeleton is a table too
}

beforeEach(() => {
  setUrl('/users');
  backend.users = makeUsers(45);
  backend.pageQueries = [];
  useAuthStore.setState({
    user: { id: 'me', fullName: 'Moi', email: 'me@x', role: 'Admin', permissions: ['ManageUsers'] } as never,
    isAuthenticated: true,
  });
  useDirectionStore.setState({ directions: [{ id: 'dir-a', name: 'Direction A', abbreviation: 'DA' }] as never });
  useDivisionStore.setState({ divisions: [] as never });
});
afterEach(() => vi.restoreAllMocks());

describe('/users paging', () => {
  it('shows the first 20 of the server total and asks for page 1 without the unused filters', async () => {
    await renderPage();
    expect(names()).toHaveLength(20);
    expect(names()[0]).toBe('Utilisateur 01');
    expect(screen.getByText('1–20 sur 45')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Utilisateurs/ })).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(backend.pageQueries[0]).toEqual({ page: '1', pageSize: '20' });
  });

  it('goes to the next page and writes it to the URL', async () => {
    await renderPage();
    await userEvent.setup().click(next());
    await waitFor(() => expect(names()[0]).toBe('Utilisateur 21'));
    expect(screen.getByText('21–40 sur 45')).toBeInTheDocument();
    expect(window.location.search).toBe('?page=2');
  });

  it('opens on the page and size the URL names', async () => {
    setUrl('/users?page=2&pageSize=10');
    await renderPage();
    expect(names()[0]).toBe('Utilisateur 11');
    expect(backend.pageQueries[0]).toEqual({ page: '2', pageSize: '10' });
  });

  it('a page past the end goes to the last page', async () => {
    setUrl('/users?page=99');
    render(<UsersRoute />);
    await waitFor(() => expect(screen.getByText('Page 3 sur 3')).toBeInTheDocument());
    expect(names()).toHaveLength(5);
    expect(window.location.search).toBe('?page=3');
  });

  it('sends the search 300 ms after typing stops, once, and goes back to page 1', async () => {
    setUrl('/users?page=2');
    await renderPage();
    await userEvent.setup().type(screen.getByLabelText('Recherche'), 'Utilisateur 3');
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ search: 'Utilisateur 3', page: '1' }), {
      timeout: 2000,
    });
    expect(backend.pageQueries.filter(q => q.search)).toHaveLength(1);
    // the search is kept in the URL (back from editing a user shows the same list), the page number is dropped
    expect(window.location.search).toBe('?q=Utilisateur+3');
  });

  it('a role filter is sent to the server and goes back to page 1', async () => {
    setUrl('/users?page=2');
    await renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Rôle' }));
    await user.click(await screen.findByRole('option', { name: 'ST' }));
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ role: 'ST', page: '1' }));
    await waitFor(() => expect(screen.getByText('23')).toBeInTheDocument());
    expect(window.location.search).toBe('?role=ST');
  });

  it('the account status filter is sent to the server, and a row shows its state unless active', async () => {
    backend.users = makeUsers(45).map((u, i) => ({ ...u, accountStatus: i === 2 ? 'locked' : 'active' }));
    await renderPage();
    const user = userEvent.setup();
    // in the table (each account is also a card, shown instead of the table on phones)
    expect(within(screen.getByRole('table')).getAllByText('Verrouillé')).toHaveLength(1);
    expect(screen.queryByText('Actif')).not.toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Statut du compte' }));
    await user.click(await screen.findByRole('option', { name: 'Verrouillé' }));
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ status: 'locked', page: '1' }));
    await waitFor(() => expect(realRows()).toBe(1));
    expect(window.location.search).toBe('?statut=locked');
  });

  it('reads the filters from the URL and the reset button clears them', async () => {
    setUrl('/users?role=ST&q=Utilisateur');
    await renderPage();
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ role: 'ST', search: 'Utilisateur' }));
    expect(screen.getByLabelText('Recherche')).toHaveValue('Utilisateur');

    // the first is the filter bar's own; a second one sits next to « Filtres » on phones
    await userEvent.setup().click(screen.getAllByRole('button', { name: /Réinitialiser/ })[0]);
    await waitFor(() => expect(window.location.search).toBe(''));
    await waitFor(() => expect(backend.pageQueries.at(-1)).not.toHaveProperty('role'));
    expect(screen.getByLabelText('Recherche')).toHaveValue('');
  });

  it('after deleting the only user of the last page, goes back one page', async () => {
    backend.users = makeUsers(21);
    setUrl('/users?page=2');
    await renderPage();
    expect(names()).toEqual(['Utilisateur 21']);

    const user = userEvent.setup();
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Supprimer Utilisateur 21' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer l’utilisateur' })
    );

    await waitFor(() => expect(names()).toHaveLength(20));
    expect(names()[0]).toBe('Utilisateur 01');
    expect(window.location.search).toBe('');
  });

  it('shows no pager when the list fits the smallest page size', async () => {
    backend.users = makeUsers(8);
    await renderPage();
    expect(screen.queryByText('Lignes par page')).not.toBeInTheDocument();
  });
});
