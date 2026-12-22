import { fireEvent, render, screen } from '@testing-library/react';
import { addWeeks } from 'date-fns';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ series: [] as unknown[], error: null as Error | null, navigate: vi.fn() }));

vi.mock('react-router', async (original) => ({
  ...(await original<typeof import('react-router')>()),
  useNavigate: () => mocks.navigate,
}));
vi.mock('@/features/auth/GrantsContext', () => ({ useGrants: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/appbar', () => ({ AppBar: () => <header /> }));
vi.mock('@/components/PullToRefresh', () => ({
  PullToRefresh: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/tanstack/events', () => ({
  useSeriesOverview: () => ({ data: mocks.series, isLoading: false, error: mocks.error, refetch: vi.fn() }),
  useExpandRecurrences: () => ({ mutate: vi.fn(), isPending: false }),
}));

import RecurringEvents from '@/features/events/RecurringEvents';

const beginners = { id: 'g1', name: 'Anfänger', color: '#2b8a6e' };
const league = { id: 'g2', name: 'Liga', color: '#aa0000' };

/** A series whose next occurrence is `start` in one week, from 18:00 to 20:00 local time. */
const series = (title: string, group: typeof beginners, rrule: string, weekday: number) => {
  const start = addWeeks(new Date(), 1);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + weekday);
  start.setHours(18, 0, 0, 0);
  const end = new Date(start);
  end.setHours(20);
  return {
    id: title,
    title,
    rrule,
    dtstart: start.toISOString(),
    until: null,
    fullGroup: group,
    occurrences: [
      {
        id: `${title}-next`,
        startingDateTime: start.toISOString(),
        endDateTime: end.toISOString(),
        isCancelled: false,
        detached: false,
      },
    ],
  };
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <RecurringEvents />
    </MemoryRouter>
  );

const seriesRow = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}.*(ohne Ende|bis )`) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.error = null;
  mocks.series = [
    series('Freitagstraining', league, 'FREQ=MONTHLY;BYMONTHDAY=13', 4),
    series('Montagstraining', beginners, 'FREQ=WEEKLY;INTERVAL=2', 0),
  ];
});

describe('RecurringEvents', () => {
  test('lists the series by weekday with rhythm, time and end', () => {
    renderPage();
    const monday = seriesRow('Montagstraining');
    const friday = seriesRow('Freitagstraining');
    expect(monday).toHaveTextContent('Alle 2 Wochen·Mo 18:00–20:00Anfänger·ohne Ende');
    expect(friday).toHaveTextContent('Monatlich am 13.·Fr 18:00–20:00Liga·ohne Ende');
    expect(monday.compareDocumentPosition(friday)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('a tap opens the next event of the series', () => {
    renderPage();
    fireEvent.click(seriesRow('Montagstraining'));
    expect(mocks.navigate).toHaveBeenCalledWith('/training/event/Montagstraining-next');
  });

  test('the group filter shows only series of that group', () => {
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: /Liga/ }));
    expect(seriesRow('Freitagstraining')).toBeInTheDocument();
    expect(screen.queryByText('Montagstraining')).toBeNull();
  });

  test('comparing shows only the picked series', () => {
    renderPage();
    fireEvent.click(screen.getByRole('switch', { name: /Serien vergleichen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Montagstraining', pressed: false }));
    expect(screen.getByText('1 von 2 Serien sichtbar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Freitagstraining.*ohne Ende/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Auswahl aufheben' }));
    expect(seriesRow('Freitagstraining')).toBeInTheDocument();
  });

  test('says so when there are no series or loading failed', () => {
    mocks.series = [];
    const { unmount } = renderPage();
    expect(screen.getByText('Keine wiederkehrenden Events')).toBeInTheDocument();
    unmount();

    mocks.error = new Error('offline');
    renderPage();
    expect(screen.getByText('Serien konnten nicht geladen werden')).toBeInTheDocument();
  });
});
