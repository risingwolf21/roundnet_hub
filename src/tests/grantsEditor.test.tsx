import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/components/ui/dialog', () => {
  const Part = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Dialog: Part,
    DialogBody: Part,
    DialogClose: Part,
    DialogContent: Part,
    DialogFooter: Part,
    DialogHeader: Part,
    DialogTitle: Part,
  };
});
vi.mock('@/tanstack/grants', () => ({
  usePermissions: vi.fn(),
  useFeatures: vi.fn(),
  useGrantCatalog: () => ({
    data: {
      permissions: [
        { name: 'drinks.manage', description: 'Getränke verwalten' },
        { name: 'drinks.select', description: 'Getränke sehen' },
        { name: 'users.manage', description: 'Nutzer verwalten' },
      ],
      features: [{ name: 'shop', description: 'Shop' }],
    },
  }),
  useUserEffectiveGrants: () => ({
    data: [{ kind: 'perm', key: 'drinks.select', source: 'group', group_name: 'Team' }],
  }),
}));

import { GrantsEditor, type GrantsEditorProps } from '@/features/grants/GrantsEditorDialog';

const onSave = vi.fn();
const saved = { permissions: ['users.manage'], features: [] as string[] };
const payload = {
  title: 'Max',
  id: 'max',
  kind: 'user',
  currentPermissions: () => ({ data: saved.permissions, isSuccess: true }),
  currentFeatures: () => ({ data: saved.features, isSuccess: true }),
} as unknown as GrantsEditorProps;
const show = () => render(<GrantsEditor payload={payload} onSave={onSave} onCancel={vi.fn()} />);
const toggle = (key: string) => fireEvent.click(document.getElementById(`grant-${key}`)!);
const saveButton = () => screen.getByRole('button', { name: /speichern/i });

beforeEach(() => onSave.mockReset());

test('saves only what changed', () => {
  show();
  expect(saveButton()).toBeDisabled();
  toggle('drinks.manage');
  toggle('users.manage');
  toggle('shop');
  fireEvent.click(saveButton());
  expect(onSave).toHaveBeenCalledWith({
    grantPerm: ['drinks.manage'],
    revokePerm: ['users.manage'],
    grantFeat: ['shop'],
    revokeFeat: [],
  });
});

test('switching something on and off again is no change', () => {
  show();
  toggle('drinks.manage');
  toggle('drinks.manage');
  expect(saveButton()).toBeDisabled();
});

test('"only active" keeps own rights and those from a group', () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Aktiv' }));
  expect(screen.getByText('Nutzer verwalten')).toBeInTheDocument();
  expect(screen.getByText('Getränke sehen')).toBeInTheDocument();
  expect(screen.queryByText('Getränke verwalten')).not.toBeInTheDocument();
});

test('the search looks at name and key', () => {
  show();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'users.' } });
  expect(screen.getByText('Nutzer verwalten')).toBeInTheDocument();
  expect(screen.queryByText('Shop')).not.toBeInTheDocument();
});
