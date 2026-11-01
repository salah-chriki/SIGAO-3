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

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }));
const backend = vi.hoisted(() => ({
  users: [] as Row[],
  pageQueries: [] as Record<string, string>[],
}));

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string, options: RequestInit = {}) => {
    const [p, qs] = path.split('?');
    if (p === 'users/page') {
      const q = Object.fromEntries(new URLSearchParams(qs));
      backend.pageQueries.push(q);
      const matching = backend.users.filter(
        u => (!q.search || u.fullName.toLowerCase().includes(q.search.toLowerCase())) && (!q.role || u.role === q.role)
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
}));
vi.mock('@/hooks/withAuth', () => ({ withAuth: (Component: unknown) => Component }));
vi.mock('next/navigation', async () => ({
  useRouter: () => router, // one object: the page reloads its users whenever the router changes
  usePathname: () => '/users',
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
    .map(r => within(r).getAllByRole('cell')[0].textContent);
const realRows = () => screen.queryAllByText(/^Utilisateur \d\d$/).length;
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
    expect(screen.getByText(/Liste des Utilisateurs \(45\)/)).toBeInTheDocument();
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
    await userEvent.setup().type(screen.getByPlaceholderText('Rechercher par nom...'), 'Utilisateur 3');
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ search: 'Utilisateur 3', page: '1' }), {
      timeout: 2000,
    });
    expect(backend.pageQueries.filter(q => q.search)).toHaveLength(1);
    expect(window.location.search).toBe('');
  });

  it('a role filter is sent to the server and goes back to page 1', async () => {
    setUrl('/users?page=2');
    await renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Rôle' }));
    await user.click(await screen.findByRole('option', { name: 'ST' }));
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ role: 'ST', page: '1' }));
    await waitFor(() => expect(screen.getByText(/Liste des Utilisateurs \(23\)/)).toBeInTheDocument());
    expect(window.location.search).toBe('');
  });

  it('after deleting the only user of the last page, goes back one page', async () => {
    backend.users = makeUsers(21);
    setUrl('/users?page=2');
    await renderPage();
    expect(names()).toEqual(['Utilisateur 21']);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));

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
