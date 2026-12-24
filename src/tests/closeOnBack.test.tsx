import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stands in for Chromium's CloseWatcher: `back()` is what Android's back button does.
let watchers: { onclose: (() => void) | null; destroyed: boolean }[] = [];
const back = () =>
  act(() =>
    watchers
      .filter((w) => !w.destroyed)
      .at(-1)
      ?.onclose?.()
  );

beforeEach(() => {
  watchers = [];
  vi.stubGlobal(
    'CloseWatcher',
    class {
      onclose: (() => void) | null = null;
      destroyed = false;
      constructor() {
        watchers.push(this);
      }
      destroy() {
        this.destroyed = true;
      }
    }
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('Android back button', () => {
  it('closes an open dialog', async () => {
    render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogTitle>Event</DialogTitle>
        </DialogContent>
      </Dialog>
    );
    await userEvent.click(screen.getByText('Open'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    back();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(watchers.every((w) => w.destroyed)).toBe(true);
  });

  it('tells a controlled dialog to close', async () => {
    const Controlled = () => {
      const [open, setOpen] = useState(true);
      return (
        <>
          <span>{open ? 'open' : 'closed'}</span>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogTitle>Event</DialogTitle>
            </DialogContent>
          </Dialog>
        </>
      );
    };
    render(<Controlled />);

    back();

    await waitFor(() => expect(screen.getByText('closed')).toBeInTheDocument());
  });

  it('watches nothing while no dialog is open', () => {
    render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
      </Dialog>
    );
    expect(watchers).toHaveLength(0);
  });
});
