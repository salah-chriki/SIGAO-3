import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The restore is held open by the test, which resolves it when it wants the app to appear
let resolveRestore: (ok: boolean) => void = () => {};
type Session = { user: { role: string } | null };
let onSession: (state: Session, before: Session) => void = () => {};

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    persist: { rehydrate: () => Promise.resolve() },
    subscribe: (listener: typeof onSession) => {
      onSession = listener;
      return () => {};
    },
    getState: () => ({
      restoreSession: () => new Promise<boolean>(resolve => (resolveRestore = resolve)),
    }),
  },
}));

vi.mock('next/image', () => ({
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));

import { lastRole } from '@/lib/last-role';
import { StoreProvider } from '../store-provider';

const renderProvider = () =>
  render(
    <StoreProvider>
      <p>Contenu de l’application</p>
    </StoreProvider>
  );

describe('StoreProvider', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows nothing for a quick restore, so the placeholder does not flash', async () => {
    renderProvider();
    await act(async () => vi.advanceTimersByTimeAsync(50)); // the restore starts once the token is rehydrated
    await act(async () => {
      resolveRestore(true);
    });
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('Contenu de l’application')).toBeInTheDocument();
  });

  it('shows the frame and an announced loading status instead of a blank screen while the restore runs', async () => {
    renderProvider();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de votre session…');
    expect(screen.getByAltText(/^ONSSA/)).toBeInTheDocument();
    expect(screen.queryByText('Contenu de l’application')).not.toBeInTheDocument();
  });

  it('says the load is slow after 5 seconds, then shows the app once the restore ends', async () => {
    renderProvider();
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByRole('status')).toHaveTextContent('Le chargement prend plus de temps que prévu');

    await act(async () => {
      resolveRestore(true);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('Contenu de l’application')).toBeInTheDocument();
  });

  it('remembers the role for the next placeholder, and forgets it at sign-out', async () => {
    renderProvider();
    onSession({ user: { role: 'SM' } }, { user: null });
    expect(lastRole()).toBe('SM');
    onSession({ user: null }, { user: { role: 'SM' } });
    expect(lastRole()).toBeUndefined();
  });
});
