import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const { state } = vi.hoisted(() => ({
  state: { users: [] as unknown[], groups: [] as unknown[], canSeeEmail: false },
}));

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ hasPerm: () => state.canSeeEmail }) }));
vi.mock('@/tanstack/user', () => ({
  useSelectableUsers: () => ({ data: state.users, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock('@/tanstack/groups', () => ({
  useGroups: () => ({ data: state.groups, isLoading: false, error: null, refetch: vi.fn() }),
}));

import SearchAndSelectGroupDialog from '@/components/dialogs/SearchAndSelectGroupDialog';
import SearchAndSelectUserDialog from '@/components/dialogs/SearchAndSelectUsersDialog';

const anna = { id: 'anna', name: 'Anna Muster', displayName: 'Anna', email: 'anna@example.com' };
const ben = { id: 'ben', name: 'Ben Muster', displayName: null, email: 'ben@example.com' };
const unnamed = { id: '42', name: '42er', displayName: null, email: null };

const search = (text: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });

describe('user picker', () => {
  const onClose = vi.fn();
  const renderPicker = (payload: Partial<Parameters<typeof SearchAndSelectUserDialog>[0]['payload']> = {}) =>
    render(
      <SearchAndSelectUserDialog open onClose={onClose} payload={{ usersToFilter: [], option: 'single', ...payload }} />
    );

  beforeEach(() => {
    onClose.mockReset();
    state.users = [ben, anna, unnamed];
    state.canSeeEmail = false;
  });

  test('sorts people by name under their first letter, others under #', () => {
    renderPicker();
    expect(screen.getAllByRole('button', { name: /Anna|Ben|42er/ }).map((row) => row.textContent)).toEqual([
      expect.stringContaining('42er'),
      expect.stringContaining('Anna'),
      expect.stringContaining('Ben'),
    ]);
    expect(screen.getByText('#')).toBeInTheDocument();
  });

  test('finds a person by the full name even if another name is shown', () => {
    renderPicker();
    search('anna mus');
    expect(screen.getByText('Anna')).toBeInTheDocument();
    expect(screen.queryByText('Ben Muster')).not.toBeInTheDocument();
  });

  test('only user managers see e-mail addresses', () => {
    renderPicker();
    expect(screen.queryByText('anna@example.com')).not.toBeInTheDocument();
    state.canSeeEmail = true;
    renderPicker();
    expect(screen.getByText('anna@example.com')).toBeInTheDocument();
  });

  test('picking one person closes with that person, also with the keyboard', () => {
    renderPicker();
    fireEvent.click(screen.getByText('Anna'));
    expect(onClose).toHaveBeenLastCalledWith(anna);
    fireEvent.keyDown(screen.getByRole('button', { name: /Ben Muster/ }), { key: 'Enter' });
    expect(onClose).toHaveBeenLastCalledWith(ben);
  });

  test('several people and guests come back together', () => {
    const guest = { id: 'guest-1', name: 'Gast Gerd' };
    renderPicker({ option: 'multiple', guests: [guest] });
    fireEvent.click(screen.getByRole('checkbox', { name: /Gast Gerd/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Anna/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Ben/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Ben/ }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /2/ }));
    expect(onClose).toHaveBeenCalledWith([anna, guest]);
  });
});

describe('group picker', () => {
  const onClose = vi.fn();
  const group = (id: string, name: string, role: string | null, more = {}) => ({
    id,
    name,
    user_group_role: role,
    description: null,
    parent_group: null,
    access: 'open',
    color: '#123456',
    ...more,
  });
  const names = () =>
    screen.getAllByRole('button', { name: /Gruppe/ }).map((row) => row.querySelector('.truncate')!.textContent);
  const renderPicker = (payload = {}) =>
    render(<SearchAndSelectGroupDialog open onClose={onClose} payload={{ groupsToFilter: [], ...payload }} />);

  beforeEach(() => {
    onClose.mockReset();
    state.groups = [
      group('1', 'Gruppe Z', 'user'),
      group('2', 'Gruppe Fremd', null, { description: 'Dienstags' }),
      group('3', 'Gruppe Admin', 'admin', { parent_group: '1' }),
      group('4', 'Gruppe Probe', 'trial'),
    ];
  });

  test('lists my groups first, each part sorted by name', () => {
    renderPicker();
    expect(names()).toEqual(['Gruppe Admin', 'Gruppe Probe', 'Gruppe Z', 'Gruppe Fremd']);
  });

  test('can be limited to full members and leaves out filtered groups', () => {
    renderPicker({ fullMemberOnly: true, groupsToFilter: ['1'] });
    expect(names()).toEqual(['Gruppe Admin']);
  });

  test('the search also looks at the description', () => {
    renderPicker();
    search('diens');
    expect(names()).toEqual(['Gruppe Fremd']);
    fireEvent.click(screen.getByText('Gruppe Fremd'));
    expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }));
  });
});
