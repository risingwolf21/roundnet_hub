import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

const { state, create, deactivate, confirm, success } = vi.hoisted(() => ({
  state: { invites: [] as unknown[] },
  create: vi.fn(),
  deactivate: vi.fn(),
  confirm: vi.fn(),
  success: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success, error: vi.fn() } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ confirm }) }));
vi.mock('@/tanstack/trials', () => ({
  useGroupAllowsGuests: () => ({ data: true, isLoading: false }),
  useTrialInvites: () => ({ data: state.invites, isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateTrialInvite: () => ({ mutate: create, isPending: false }),
  useDeactivateTrialInvite: () => ({ mutate: deactivate, isPending: false }),
}));

import { GuestInvitesCard } from '@/features/trials/GuestInvitesCard';

const invite = (id: string, changes = {}) => ({
  id,
  token: `${id}-secret-token`,
  event_limit: 3,
  uses: 2,
  max_uses: null,
  expires_at: null,
  ...changes,
});
const show = () => render(<GuestInvitesCard group={{ id: 'g', name: 'Basic' } as Group} />);

beforeEach(() => {
  vi.clearAllMocks();
  state.invites = [];
});

test('a new link has no end unless the limit is switched on', () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Neuer Einladungslink' }));
  const createButton = () => screen.getByRole('button', { name: 'Link erstellen' });
  fireEvent.click(createButton());
  expect(create.mock.calls[0][0]).toEqual({ group: 'g', event_limit: 3, expires_at: null, max_uses: null });

  fireEvent.click(screen.getByRole('switch'));
  fireEvent.click(createButton());
  expect(create.mock.calls[1][0]).toMatchObject({ max_uses: 10, expires_at: expect.any(String) });
});

test('says which links are expired or used up', () => {
  state.invites = [
    invite('open'),
    invite('old', { expires_at: '2020-01-01T00:00:00Z' }),
    invite('full', { max_uses: 2 }),
  ];
  show();
  expect(screen.getAllByText('Abgelaufen')).toHaveLength(1);
  expect(screen.getAllByText('Ausgeschöpft')).toHaveLength(1);
});

test('a link is only turned off after a confirmation', async () => {
  state.invites = [invite('open')];
  show();
  const turnOff = screen.getByRole('button', { name: 'Link deaktivieren' });
  confirm.mockResolvedValueOnce(false);
  fireEvent.click(turnOff);
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  expect(deactivate).not.toHaveBeenCalled();

  confirm.mockResolvedValueOnce(true);
  fireEvent.click(turnOff);
  await vi.waitFor(() => expect(deactivate).toHaveBeenCalledWith('open', expect.anything()));
});
