import { ScrollRestorer } from '@/components/ScrollRestorer';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// jsdom has no layout: scrollTo just records the position and fires a scroll event.
const scrollTo = vi.fn((_x: number, y: number) => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  window.dispatchEvent(new Event('scroll'));
});

beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal('scrollTo', scrollTo);
});

const setup = () => {
  const router = createMemoryRouter([{ path: '*', element: <ScrollRestorer /> }], { initialEntries: ['/list'] });
  render(<RouterProvider router={router} />);
  return router;
};

describe('ScrollRestorer', () => {
  it('opens a new page at the top and goes back to where the list was left', async () => {
    const router = setup();
    act(() => window.scrollTo(0, 1200));

    await act(() => router.navigate('/event/1'));
    expect(window.scrollY).toBe(0);

    await act(() => router.navigate(-1));
    expect(window.scrollY).toBe(1200);
  });
});
