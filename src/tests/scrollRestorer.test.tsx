import { ScrollRestorer } from '@/components/ScrollRestorer';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// MainLayout's scrolling column. jsdom has no layout: scrollTo just records the position and fires a scroll event.
const page = document.createElement('div');
page.id = 'page-scroll';
page.scrollTo = vi.fn((_x?: ScrollToOptions | number, y = 0) => {
  page.scrollTop = y;
  page.dispatchEvent(new Event('scroll'));
});

beforeEach(() => {
  page.scrollTop = 0;
  document.body.append(page);
});

const setup = () => {
  const router = createMemoryRouter([{ path: '*', element: <ScrollRestorer /> }], { initialEntries: ['/list'] });
  render(<RouterProvider router={router} />);
  return router;
};

describe('ScrollRestorer', () => {
  it('opens a new page at the top and goes back to where the list was left', async () => {
    const router = setup();
    act(() => page.scrollTo(0, 1200));

    await act(() => router.navigate('/event/1'));
    expect(page.scrollTop).toBe(0);

    await act(() => router.navigate(-1));
    expect(page.scrollTop).toBe(1200);
  });
});
