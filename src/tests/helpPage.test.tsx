import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ features: [] as string[], groups: [] as unknown[], ranking: false }));
vi.mock('@/lib/supabase', async () => (await import('./helpers/supabaseMock')).supabaseModule);
vi.mock('@/features/auth/GrantsContext', () => ({
  useGrants: () => ({
    user: { groups: mocks.groups },
    hasFeat: (feature: string) => mocks.features.includes(feature),
    hasPerm: () => false,
  }),
}));
vi.mock('@/hooks/useGrants', () => ({
  Has: ({ feat, children }: { feat?: string; children: React.ReactNode }) =>
    feat && mocks.features.includes(feat) ? children : null,
}));
vi.mock('@/features/games/rankingAccess', () => ({ useCanSeeRanking: () => mocks.ranking }));
vi.mock('@/features/pwa/installPrompt', () => ({
  isInstalled: () => false,
  promptInstall: vi.fn(),
  useCanInstall: () => false,
}));
vi.mock('@/tanstack/groups', () => ({ useGroups: () => ({ data: [] }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => null }));

import AppInformation from '@/components/AppInformation';

const show = () =>
  render(
    <MemoryRouter>
      <AppInformation />
    </MemoryRouter>
  );

beforeEach(() => {
  mocks.features = [];
  mocks.groups = [];
  mocks.ranking = false;
});

test('someone without a group first reads how to join one', () => {
  show();
  expect(screen.getByText('Du bist noch in keiner Gruppe')).toBeInTheDocument();
  expect(document.getElementById('events')).toBeNull();
  expect(document.getElementById('more')).toBeNull();
});

test('only shows topics and areas the user has', () => {
  mocks.features = ['events', 'games'];
  mocks.groups = [{ id: 'g1' }];
  show();
  expect(screen.queryByText('Du bist noch in keiner Gruppe')).not.toBeInTheDocument();
  expect(document.getElementById('events')).not.toBeNull();
  const areas = document.getElementById('more')!;
  expect(areas).toHaveTextContent('Spiele');
  expect(areas).not.toHaveTextContent('Rangliste');
});
