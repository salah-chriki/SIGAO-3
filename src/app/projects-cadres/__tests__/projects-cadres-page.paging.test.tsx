/**
 * /projects-cadres: the list is filtered and paged by GET projectMasters/page, one page at a time. The page and
 * the page size live in the URL and a filter goes back to page 1.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

type Row = { id: string; identifier: string; title: string; directionId: string; divisionId: string; priority: string };

const backend = vi.hoisted(() => ({
  masters: [] as Row[],
  pageQueries: [] as Record<string, string>[],
}));

vi.mock('@/lib/api', async () =>
  (await import('@/test/characterization/with-mutate-api')).withMutateApi({
    fetchFromApi: vi.fn(async (path: string) => {
      const [p, qs] = path.split('?');
      if (p === 'projectMasters/page') {
        const q = Object.fromEntries(new URLSearchParams(qs));
        backend.pageQueries.push(q);
        const matching = backend.masters.filter(
          m =>
            (!q.search || m.title.toLowerCase().includes(q.search.toLowerCase())) &&
            (!q.priority || m.priority === q.priority)
        );
        const size = Number(q.pageSize ?? 20);
        const page = Number(q.page ?? 1);
        return { items: matching.slice((page - 1) * size, page * size), total: matching.length };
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
vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import ProjectsCadresRoute from '../page';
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

const makeMasters = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `m${i + 1}`,
    identifier: `PM-${String(i + 1).padStart(3, '0')}`,
    title: `Projet cadre ${String(i + 1).padStart(2, '0')}`,
    directionId: 'dir-a',
    divisionId: 'div-a',
    priority: i % 2 === 0 ? 'Élevée' : 'Faible',
  }));

const identifiers = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map(r => within(r).getAllByRole('cell')[0].textContent);
// the identifier is split in two spans (a line break may fall after the hyphen): read its title; the loading skeleton is a table too
const realRows = () => screen.queryAllByTitle(/^PM-\d{3}$/).length;
const next = () => screen.getByRole('button', { name: 'Suivant' });

async function renderPage() {
  render(<ProjectsCadresRoute />);
  await waitFor(() => expect(realRows()).toBeGreaterThan(0));
  await screen.findByRole('table'); // the page shows once every part of it is there
}

beforeEach(() => {
  setUrl('/projects-cadres');
  backend.masters = makeMasters(45);
  backend.pageQueries = [];
  useAuthStore.setState({
    user: { id: 'me', fullName: 'Moi', email: 'me@x', role: 'Admin' } as never,
    isAuthenticated: true,
  });
  useDirectionStore.setState({ directions: [{ id: 'dir-a', name: 'Direction A', abbreviation: 'DA' }] as never });
  useDivisionStore.setState({ divisions: [{ id: 'div-a', directionId: 'dir-a', abbreviation: 'DivA' }] as never });
});
afterEach(() => vi.restoreAllMocks());

describe('/projects-cadres paging', () => {
  it('shows the first 20 of the server total and asks for page 1 without the unused filters', async () => {
    await renderPage();
    expect(identifiers()).toHaveLength(20);
    expect(identifiers()[0]).toBe('PM-001');
    expect(screen.getByText('1–20 sur 45')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Projets/ })).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(backend.pageQueries[0]).toEqual({ page: '1', pageSize: '20' });
  });

  it('goes to the next page and writes it to the URL', async () => {
    await renderPage();
    await userEvent.setup().click(next());
    await waitFor(() => expect(identifiers()[0]).toBe('PM-021'));
    expect(window.location.search).toBe('?page=2');
  });

  it('opens on the page and size the URL names', async () => {
    setUrl('/projects-cadres?page=2&pageSize=10');
    await renderPage();
    expect(identifiers()[0]).toBe('PM-011');
    expect(backend.pageQueries[0]).toEqual({ page: '2', pageSize: '10' });
  });

  it('a page past the end goes to the last page', async () => {
    setUrl('/projects-cadres?page=99');
    render(<ProjectsCadresRoute />);
    await waitFor(() => expect(screen.getByText('Page 3 sur 3')).toBeInTheDocument());
    expect(identifiers()).toHaveLength(5);
    expect(window.location.search).toBe('?page=3');
  });

  it('sends the search 300 ms after typing stops, once, and goes back to page 1', async () => {
    setUrl('/projects-cadres?page=2');
    await renderPage();
    await userEvent.setup().type(screen.getByLabelText('Recherche'), 'cadre 3');
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ search: 'cadre 3', page: '1' }), {
      timeout: 2000,
    });
    expect(backend.pageQueries.filter(q => q.search)).toHaveLength(1);
    expect(window.location.search).toBe('?q=cadre+3');
  });

  it('a priority filter is sent to the server and goes back to page 1', async () => {
    setUrl('/projects-cadres?page=2');
    await renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Priorité' }));
    await user.click(await screen.findByRole('option', { name: 'Faible' }));
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ priority: 'Faible', page: '1' }));
    await waitFor(() => expect(screen.getByText('22')).toBeInTheDocument());
    expect(window.location.search).toBe('?priorite=Faible');
  });

  it('the nature, mode and PPM filters are sent to the server, in French in the URL', async () => {
    await renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Nature' }));
    await user.click(await screen.findByRole('option', { name: 'Travaux' }));
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ nature: 'Travaux', page: '1' }));
    await user.click(screen.getByRole('combobox', { name: 'Inscrit au PPM' }));
    await user.click(await screen.findByRole('option', { name: 'Oui' }));
    await waitFor(() => expect(backend.pageQueries.at(-1)).toMatchObject({ nature: 'Travaux', ppm: 'yes' }));
    expect(window.location.search).toBe('?nature=Travaux&ppm=yes');
  });

  it('shows the empty state when nothing matches, and no pager', async () => {
    await renderPage();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Recherche'), 'zzz');
    // filtered out, not empty: the empty state says so and offers to clear the filters
    const empty = (await screen.findByText(/Aucun projet ne correspond/, {}, { timeout: 2000 })).closest(
      '[role=status]'
    )!;
    expect(screen.queryByText('Lignes par page')).not.toBeInTheDocument();
    await user.click(within(empty as HTMLElement).getByRole('button', { name: 'Réinitialiser les filtres' }));
    await waitFor(() => expect(screen.getByLabelText('Recherche')).toHaveValue(''));
  });

  it('shows no pager when the list fits the smallest page size', async () => {
    backend.masters = makeMasters(8);
    await renderPage();
    expect(screen.queryByText('Lignes par page')).not.toBeInTheDocument();
  });
});
