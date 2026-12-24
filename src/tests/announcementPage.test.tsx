import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';

const { state, markRead, remove, confirm } = vi.hoisted(() => ({
  state: { announcement: null as unknown },
  markRead: vi.fn(),
  remove: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/lib/queryClient', () => ({ queryClient: {} }));
vi.mock('@sentry/react', () => ({ withProfiler: (component: unknown) => component }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: ({ actions }: { actions: ReactNode }) => <>{actions}</> }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/announcements/AnnouncementImageGrid', () => ({ AnnouncementImageGrid: () => null }));
vi.mock('@/features/announcements/AnnouncementComments', () => ({ AnnouncementComments: () => null }));
vi.mock('@/features/announcements/AnnouncementReactions', () => ({ AnnouncementReactions: () => null }));
vi.mock('@/features/announcements/AnnouncementParts', () => ({ GroupTags: () => null }));
vi.mock('@/features/announcements/dialogs/CreateOrUpdateAnnouncementDialog', () => ({
  CreateOrUpdateAnnouncementDialog: () => null,
}));
vi.mock('@/tanstack/events', () => ({ useEvent: () => ({ data: undefined }) }));
vi.mock('@/tanstack/announcements', () => ({
  announcementKeys: { all: [] },
  useAnnouncement: () => ({ data: state.announcement, isLoading: false, error: null, refetch: vi.fn() }),
  useAnnouncementReadStatus: (_: string, enabled: boolean) => ({
    data: enabled ? [{ read_at: 'x' }, { read_at: null }] : undefined,
  }),
  useMarkAnnouncementRead: () => ({ mutate: markRead }),
  useDeleteAnnouncement: () => ({ mutateAsync: remove, isPending: false }),
}));

import AnnouncementPage from '@/features/announcements/AnnouncementPage';

const announcement = {
  id: 'a',
  title: 'Halle zu',
  body: 'Diese Woche',
  created_at: '2026-12-20T10:00:00',
  groups: [],
  read_at: null,
  can_manage: false,
};
const show = () =>
  render(
    <MemoryRouter initialEntries={['/announcements/a']}>
      <Routes>
        <Route path="/announcements/list" element="Liste" />
        <Route path="/announcements/:announcementId" element={<AnnouncementPage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => vi.clearAllMocks());

test('opening an unread announcement marks it as read; readers see no admin tools', () => {
  state.announcement = announcement;
  show();
  expect(markRead).toHaveBeenCalledExactlyOnceWith('a');
  expect(screen.getByRole('heading', { name: 'Halle zu' })).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test('who manages it sees the read count and can delete it after a confirmation', async () => {
  state.announcement = { ...announcement, read_at: 'x', can_manage: true };
  confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  show();
  expect(markRead).not.toHaveBeenCalled();
  expect(screen.getByText('Gelesen von 1 / 2')).toBeInTheDocument();
  const button = screen.getByRole('button', { name: /löschen/i });
  fireEvent.click(button);
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(await screen.findByText('Liste')).toBeInTheDocument();
  expect(remove).toHaveBeenCalledWith('a');
});

test('a deleted announcement says so', () => {
  state.announcement = null;
  show();
  expect(screen.queryByRole('heading', { name: 'Halle zu' })).not.toBeInTheDocument();
  expect(screen.getByText(/nicht gefunden/i)).toBeInTheDocument();
});
