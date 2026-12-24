import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  saveImages: vi.fn(),
  selectGroup: vi.fn(),
  images: [] as unknown[],
}));
vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ selectGroup: mocks.selectGroup }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' }, hasPerm: () => false }) }));
vi.mock('@/tanstack/groups', () => ({
  useGroups: () => ({ data: [{ id: 'g1', name: 'Training', color: '#123456' }] }),
}));
vi.mock('@/tanstack/events', () => ({ useEvents: () => ({ data: [] }) }));
vi.mock('@/tanstack/announcements', () => ({
  useAnnouncementAudience: (groupIds: string[]) => ({ data: groupIds.length ? 12 : undefined }),
  useAnnouncementImages: () => ({ data: mocks.images }),
  useCreateAnnouncement: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateAnnouncement: () => ({ mutateAsync: mocks.update, isPending: false }),
  useSaveAnnouncementImages: () => ({ mutateAsync: mocks.saveImages, isPending: false }),
}));

import { CreateOrUpdateAnnouncementDialog } from '@/features/announcements/dialogs/CreateOrUpdateAnnouncementDialog';
import type { Announcement } from '@/repository/AnnouncementRepository';

const onClose = vi.fn();
const openForm = (announcement?: Announcement) =>
  render(<CreateOrUpdateAnnouncementDialog open payload={{ announcement }} onClose={onClose} />);
const click = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole('button', { name })));
const existing = {
  id: 'a1',
  title: 'Hallenwechsel',
  body: 'Text',
  groups: ['g1'],
  event: null,
  pinned_until: null,
  comments_enabled: false,
} as unknown as Announcement;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.images = [];
  mocks.selectGroup.mockResolvedValue({ id: 'g1' });
  mocks.create.mockResolvedValue('new-id');
});

test('says what is missing only after the first try to send', async () => {
  openForm();
  expect(screen.queryByText('Wähle mindestens eine Gruppe.')).not.toBeInTheDocument();
  await click('Senden');
  expect(screen.getByLabelText('Titel')).toBeInvalid();
  expect(screen.getByText('Wähle mindestens eine Gruppe.')).toBeInTheDocument();
  expect(mocks.create).not.toHaveBeenCalled();
});

test('sends a new announcement to the chosen group', async () => {
  openForm();
  fireEvent.change(screen.getByLabelText('Titel'), { target: { value: ' Sommerfest ' } });
  await click('Gruppe');
  await click(/12/);
  expect(mocks.create).toHaveBeenCalledWith({
    title: 'Sommerfest',
    body: '',
    groups: ['g1'],
    event: null,
    pinned_until: null,
    comments_enabled: true,
    files: [],
  });
  expect(onClose).toHaveBeenCalledWith('new-id');
});

test('stays open when saving fails', async () => {
  mocks.update.mockRejectedValueOnce(new Error('offline'));
  openForm(existing);
  await click('Speichern');
  expect(onClose).not.toHaveBeenCalled();
});

test('editing keeps the groups and only touches changed images', async () => {
  const image = (id: string) => ({ id, path: id, position: 0, url: id });
  mocks.images = [image('i1'), image('i2')];
  openForm(existing);
  expect(screen.queryByRole('button', { name: 'Gruppe' })).not.toBeInTheDocument();
  await click('Bild 1 entfernen');
  await click('Speichern');
  expect(mocks.update.mock.calls[0][0].draft).not.toHaveProperty('groups');
  expect(mocks.saveImages).toHaveBeenCalledWith({ id: 'a1', kept: [image('i2')], removed: [image('i1')], added: [] });
  expect(onClose).toHaveBeenCalledWith('a1');
});
