/**
 * The header bell's store reads the feed (the latest notifications and the counts of all of them) instead of every
 * notification ever received (SIGAO-API perf/round-4).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Notification } from '@/lib/types';

const api = vi.hoisted(() => ({ calls: [] as string[], release: null as null | (() => void), hold: false }));

const feed = (items: Partial<Notification>[], total: number, unreadCount: number) => ({ items, total, unreadCount });
let answer: unknown = feed([], 0, 0);

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    api.calls.push(path);
    if (api.hold) await new Promise<void>(resolve => (api.release = resolve));
    return path.startsWith('notifications/my-notifications/feed') ? answer : {};
  }),
}));

import { useNotificationStore } from '../notification-store';

const n = (id: string, isRead: boolean) => ({ id, isRead, message: id, createdAt: '2026-11-13T10:00:00Z' });

describe('notification store', () => {
  beforeEach(() => {
    useNotificationStore.getState().reset();
    api.calls = [];
    api.hold = false;
    api.release = null;
  });

  it('keeps the latest notifications and the counts of all of them', async () => {
    answer = feed([n('a', false), n('b', true)], 240, 57);
    await useNotificationStore.getState().fetchNotifications();
    const state = useNotificationStore.getState();
    expect(state.notifications.map(x => x.id)).toEqual(['a', 'b']);
    expect(state).toMatchObject({ total: 240, unreadCount: 57, loaded: true, failed: false });
    expect(api.calls).toEqual(['notifications/my-notifications/feed']);
  });

  it('shares one request between refreshes made while it is on its way (focus + visibilitychange)', async () => {
    answer = feed([n('a', false)], 1, 1);
    api.hold = true;
    const first = useNotificationStore.getState().fetchNotifications();
    const second = useNotificationStore.getState().fetchNotifications();
    await vi.waitFor(() => expect(api.release).not.toBeNull());
    api.release?.();
    await Promise.all([first, second]);
    expect(api.calls).toHaveLength(1);
    api.hold = false;
    await useNotificationStore.getState().fetchNotifications();
    expect(api.calls).toHaveLength(2);
  });

  it('marking one as read takes one off the unread count, which covers notifications beyond the list', async () => {
    answer = feed([n('a', false), n('b', true)], 240, 57);
    await useNotificationStore.getState().fetchNotifications();
    await useNotificationStore.getState().markAsRead('a');
    expect(useNotificationStore.getState().unreadCount).toBe(56);
    await useNotificationStore.getState().markAsRead('b');
    expect(useNotificationStore.getState().unreadCount).toBe(56);
  });

  it('"mark all as read" is sent when the unread ones are all beyond the list', async () => {
    answer = feed([n('b', true)], 240, 3);
    await useNotificationStore.getState().fetchNotifications();
    await useNotificationStore.getState().markAllAsRead('u');
    expect(api.calls).toContain('notifications/my-notifications/mark-all-read');
    expect(useNotificationStore.getState().unreadCount).toBe(0);
  });

  it('still accepts a full list (the batched start-up of an older server)', async () => {
    await useNotificationStore
      .getState()
      .fetchNotifications(Promise.resolve([n('a', false), n('b', false)] as Notification[]));
    expect(useNotificationStore.getState()).toMatchObject({ total: 2, unreadCount: 2 });
  });
});
