import { act, render, renderHook, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';

const { client, open, insertComment, uploadPhoto, removePhotos } = vi.hoisted(() => ({
  client: { current: null as unknown as QueryClient },
  open: vi.fn(),
  insertComment: vi.fn(),
  uploadPhoto: vi.fn(),
  removePhotos: vi.fn(),
}));
vi.mock('@/lib/queryClient', () => ({
  get queryClient() {
    return client.current;
  },
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open }) }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/features/announcements/imageResize', () => ({ compressImage: (file: File) => Promise.resolve(file) }));
vi.mock('@/repository/EventRepository', () => ({ EventRepository: { insertComment } }));
vi.mock('@/repository/EventChatRepository', () => ({ EventChatRepository: { uploadPhoto, removePhotos } }));

import { ReactionBar } from '@/components/reactions/ReactionBar';
import { useAddCommentMutation } from '@/tanstack/events';
import type { EventsUserView } from '@/types/supabaseTypes';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client.current}>{children}</QueryClientProvider>
);

beforeEach(() => {
  vi.clearAllMocks();
  client.current = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
});

const reaction = (user_id: string, emoji: string) => ({ user_id, emoji, display_name: user_id, avatar_url: null });

test('reactions are counted per emoji, and a picked one is passed on with your current one', async () => {
  const onReact = vi.fn();
  open.mockResolvedValue('🎉');
  render(<ReactionBar reactions={[reaction('me', '👍'), reaction('ben', '👍')]} onReact={onReact} />);
  expect(screen.getByRole('button', { name: 'Daumen hoch, 2, du hast reagiert' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Reaktion hinzufügen' }));
  expect(onReact).toHaveBeenCalledWith('🎉', '👍');
});

test('in a closed chat reactions can only be looked at', () => {
  render(<ReactionBar reactions={[reaction('ben', '👍')]} />);
  expect(screen.getByRole('button', { name: 'Daumen hoch, 1' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Reaktion hinzufügen' })).not.toBeInTheDocument();
});

const send = async () => {
  const { result } = renderHook(() => useAddCommentMutation({ id: 'me' } as User), { wrapper });
  const photos = [new File(['a'], 'a.png'), new File(['b'], 'b.png')];
  const event = { id: 'event-1' } as EventsUserView;
  await act(() => result.current.mutateAsync({ event, comment: '', reply_to: null, photos }).catch(() => undefined));
};

test('photos are uploaded first and sent with the message', async () => {
  uploadPhoto.mockResolvedValueOnce('event-1/a.jpg').mockResolvedValueOnce('event-1/b.jpg');
  await send();
  expect(insertComment).toHaveBeenCalledWith({ id: 'me' }, 'event-1', '', null, ['event-1/a.jpg', 'event-1/b.jpg']);
  expect(removePhotos).not.toHaveBeenCalled();
});

test('uploaded photos are removed when the message cannot be saved', async () => {
  uploadPhoto.mockResolvedValueOnce('event-1/a.jpg').mockResolvedValueOnce('event-1/b.jpg');
  insertComment.mockRejectedValueOnce(new Error('offline'));
  await send();
  expect(removePhotos).toHaveBeenCalledWith(['event-1/a.jpg', 'event-1/b.jpg']);
});
