import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

import { AppBar } from '@/components/ui/appbar';
import { SidebarProvider } from '@/components/ui/sidebar';

// The sidebar asks whether it runs on a phone; jsdom has no matchMedia.
beforeAll(() => {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});

const renderAt = (entries: string[]) => {
  const router = createMemoryRouter(
    [
      { path: '/home', element: <div>Startseite</div> },
      {
        path: '/matches',
        element: <Outlet />,
        children: [
          { path: 'list', element: <div>Spieleliste</div> },
          {
            path: ':matchId',
            element: (
              <SidebarProvider>
                <AppBar title="Spiel" primaryAction="back" />
              </SidebarProvider>
            ),
          },
        ],
      },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 }
  );
  render(<RouterProvider router={router} />);
  return router;
};

describe('AppBar back button', () => {
  it('returns to the previous in-app page', () => {
    // The memory router keeps its own stack; the browser router numbers entries in history.state.idx.
    window.history.replaceState({ idx: 1 }, '');
    const router = renderAt(['/home', '/matches/42']);
    fireEvent.click(screen.getByRole('button', { name: 'ui.back' }));
    expect(router.state.location.pathname).toBe('/home');
  });

  it('goes up to the parent page when the page was opened directly (shared link, push)', () => {
    window.history.replaceState({ idx: 0 }, '');
    const router = renderAt(['/matches/42']);
    fireEvent.click(screen.getByRole('button', { name: 'ui.back' }));
    expect(router.state.location.pathname).toBe('/matches');
  });
});
