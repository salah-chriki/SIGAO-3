/**
 * G3: the bell names each notification's dossier and says when the dossier has moved on since (an action recorded
 * after the notification: SIGAO-API NotificationService, `projectChangedSince` / `projectStage`).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

vi.mock('@/lib/api', () => ({ fetchFromApi: vi.fn(async () => []) }));
vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

import { NotificationsPopover } from '../notifications-popover';
import { useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import { getRoleFullName } from '@/lib/role-labels';

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'sm1', fullName: 'Agent SM', role: 'SM' } as never, isAuthenticated: true });
  useNotificationStore.setState({
    loaded: true,
    failed: false,
    unreadCount: 1,
    notifications: [
      {
        id: 'n1',
        actorId: 'st1',
        actorName: 'Agent ST',
        projectId: 'p1',
        projectName: 'Nettoyage des locaux',
        message: 'À vous : Examiner le DAO',
        isRead: false,
        createdAt: new Date().toISOString(),
        projectStage: 'VALIDATION_SM',
        projectChangedSince: false,
      },
      {
        id: 'n2',
        actorId: 'st1',
        actorName: 'Agent ST',
        projectId: 'p2',
        projectName: 'Gardiennage',
        message: 'À vous : Examiner le DAO',
        isRead: true,
        createdAt: new Date().toISOString(),
        projectStage: 'VALIDATION_CE',
        projectChangedSince: true,
      },
      {
        id: 'n4',
        actorId: 'ce1',
        actorName: 'Agent CE',
        projectId: 'p3',
        projectName: 'Réseau',
        message: 'Le DAO a été validé par le CE.',
        isRead: true,
        createdAt: new Date().toISOString(),
        projectStage: 'TENDERING',
        projectChangedSince: true,
      },
    ],
    fetchNotifications: vi.fn(async () => {}),
  });
});
afterEach(cleanup);

describe('NotificationsPopover', () => {
  it('names the dossier, and flags the notification whose dossier has moved on, with its stage now', () => {
    render(<NotificationsPopover />);
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    const [current, , moved] = screen.getAllByRole('link');
    expect(within(current).getByText('Nettoyage des locaux')).toBeInTheDocument();
    expect(within(current).queryByText(/a évolué/)).toBeNull();
    expect(within(moved).getByText(/^Le dossier a évolué depuis · étape actuelle/)).toHaveTextContent(/Appel d’offres/);
  });

  it('an « À vous » whose dossier moved on but still waits on the user is still to do: no « a évolué » on it', () => {
    render(<NotificationsPopover />);
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    const turn = screen.getAllByRole('link')[1];
    expect(within(turn).getByText('À vous : Examiner le DAO')).toBeInTheDocument();
    expect(within(turn).queryByText(/a évolué/)).toBeNull();
  });

  it('a passed turn says so, without the unread dot, and drops the stray dash the server message leaves', () => {
    useNotificationStore.setState({
      unreadCount: 0,
      notifications: [
        {
          id: 'n5',
          actorId: 'st1',
          actorName: 'Agent ST',
          projectId: 'p5',
          projectName: 'Nettoyage des locaux',
          message: 'À vous : Examiner le DAO — « Nettoyage des locaux ».',
          isRead: false,
          createdAt: new Date().toISOString(),
          projectStage: 'VALIDATION_CE',
          projectChangedSince: true,
          turnPassed: true,
        },
      ],
    });
    render(<NotificationsPopover />);
    // not counted: the bell shows no unread badge
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    const item = screen.getAllByRole('link')[0];
    expect(within(item).getByText('Plus à votre tour : Examiner le DAO.')).toBeInTheDocument();
    expect(within(item).getByText('Étape actuelle : Validation CE')).toBeInTheDocument();
    expect(within(item).queryByText(/Non lue/)).toBeNull();
    expect(item.textContent).not.toMatch(/—/);
  });

  it('reads dossier → message → who and when, without repeating the dossier name or the role', () => {
    useNotificationStore.setState({
      unreadCount: 0,
      notifications: [
        {
          id: 'n3',
          actorId: 'st1',
          actorName: 'Agent ST (Service Technique)',
          actorRole: 'ST',
          projectId: 'p3',
          projectName: 'Entretien des véhicules',
          message: 'Le DAO "Entretien des véhicules" vous a été soumis pour validation.',
          isRead: true,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'n4',
          actorId: 'st1',
          actorName: 'Agent ST',
          actorRole: 'ST',
          projectId: 'p4',
          projectName: 'Gardiennage',
          message: 'À vous : Examiner le DAO',
          isRead: true,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    render(<NotificationsPopover />);
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    const [quoted, plain] = screen.getAllByRole('link');
    expect(within(quoted).getByText('Le DAO vous a été soumis pour validation.')).toBeInTheDocument();
    // the role once, not « (Service Technique) (Service technique) »
    expect(quoted.textContent?.match(/Service Technique/gi)).toHaveLength(1);
    expect(within(plain).getByText('À vous : Examiner le DAO')).toBeInTheDocument();
    expect(plain.textContent).toContain(`Agent ST (${getRoleFullName('ST')})`);
  });

  it('says it is loading before the first answer, not « Aucune notification », and offers a retry when it failed', () => {
    useNotificationStore.setState({ loaded: false, failed: false, notifications: [], unreadCount: 0 });
    render(<NotificationsPopover />);
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Chargement des notifications…');
    expect(screen.queryByText('Aucune notification')).toBeNull();

    act(() => useNotificationStore.setState({ failed: true }));
    expect(screen.getByText('Les notifications n’ont pas pu être chargées.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(useNotificationStore.getState().fetchNotifications).toHaveBeenCalled();
  });
});
