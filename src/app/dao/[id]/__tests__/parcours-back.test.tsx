import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let search = '';
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'p1' }),
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock('@/hooks/withAuth', () => ({ withAuth: (component: unknown) => component }));
// no access to the history: the page's header alone, which has the back link in every state
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: (select: (state: unknown) => unknown) => select({ user: { id: 'u', role: 'SM', permissions: [] } }),
}));

const { default: ParcoursPage } = await import('../parcours/page');

describe('« Retour au dossier » on the parcours page', () => {
  beforeEach(() => {
    search = '';
  });

  it('returns to the tab the user left', () => {
    search = 'tab=documents';
    render(<ParcoursPage />);
    expect(screen.getByRole('link', { name: 'Retour au dossier' })).toHaveAttribute('href', '/dao/p1?tab=documents');
  });

  it('returns to the first tab when none was given', () => {
    render(<ParcoursPage />);
    expect(screen.getByRole('link', { name: 'Retour au dossier' })).toHaveAttribute('href', '/dao/p1');
  });
});
