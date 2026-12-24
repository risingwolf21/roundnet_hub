import { useSwipeToClose } from '@/hooks/useSwipeToClose';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const Panel = ({ onClose }: { onClose: () => void }) => {
  const swipe = useSwipeToClose(onClose);
  return (
    <div data-testid="panel" style={swipe.style} {...swipe.handlers}>
      <div data-testid="list" style={{ overflowY: 'auto' }}>
        content
      </div>
    </div>
  );
};

// Touch events with a time stamp (never 0: React then falls back to Date.now()), so the hook can tell a slow drag from a flick.
const touch = (el: Element, type: 'touchStart' | 'touchMove' | 'touchEnd', y: number, timeStamp: number) => {
  const event = new Event(type.toLowerCase(), { bubbles: true });
  Object.defineProperty(event, 'touches', { value: type === 'touchEnd' ? [] : [{ clientY: y }] });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  fireEvent(el, event);
};

const drag = (el: Element, distance: number, ms: number) => {
  touch(el, 'touchStart', 100, 1);
  touch(el, 'touchMove', 100 + distance, 1 + ms);
  touch(el, 'touchEnd', 100 + distance, 1 + ms);
};

describe('swipe down to close', () => {
  it('follows the finger while dragging', () => {
    render(<Panel onClose={vi.fn()} />);
    const panel = screen.getByTestId('panel');
    touch(panel, 'touchStart', 100, 0);
    touch(panel, 'touchMove', 160, 300);
    expect(panel.style.transform).toBe('translateY(60px)');
  });

  it('closes after a long drag', () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    drag(screen.getByTestId('panel'), 150, 1000);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes after a short, fast flick', () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    drag(screen.getByTestId('panel'), 50, 50);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes after a flick that ends before the last move was rendered', () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    const panel = screen.getByTestId('panel');
    touch(panel, 'touchStart', 100, 1);
    // A fast finger lifts before React renders the move, so the release must not rely on rendered state.
    act(() => {
      touch(panel, 'touchMove', 160, 31);
      touch(panel, 'touchEnd', 160, 31);
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes after a flick that follows a pause', () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    const panel = screen.getByTestId('panel');
    touch(panel, 'touchStart', 100, 1);
    touch(panel, 'touchMove', 105, 300);
    touch(panel, 'touchMove', 170, 360);
    touch(panel, 'touchEnd', 170, 360);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('snaps back after a short, slow drag', () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    const panel = screen.getByTestId('panel');
    drag(panel, 50, 1000);
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('ignores the drag while the content is scrolled down', () => {
    const onClose = vi.fn();
    render(<Panel onClose={onClose} />);
    const list = screen.getByTestId('list');
    list.scrollTop = 40;
    drag(list, 200, 1000);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores how far the page behind the panel is scrolled', () => {
    const onClose = vi.fn();
    render(
      <div style={{ overflowY: 'auto' }} data-testid="page">
        <Panel onClose={onClose} />
      </div>
    );
    screen.getByTestId('page').scrollTop = 500;
    drag(screen.getByTestId('panel'), 150, 1000);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('stops the browser from also pulling the content down, but not from scrolling it up', () => {
    render(<Panel onClose={vi.fn()} />);
    const panel = screen.getByTestId('panel');
    const move = (y: number) => {
      const event = new Event('touchmove', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'touches', { value: [{ clientY: y }] });
      panel.dispatchEvent(event);
      return event.defaultPrevented;
    };
    touch(panel, 'touchStart', 100, 1);
    expect(move(140)).toBe(true);
    expect(move(80)).toBe(false);
  });

  it('does not move upwards', () => {
    render(<Panel onClose={vi.fn()} />);
    const panel = screen.getByTestId('panel');
    touch(panel, 'touchStart', 300, 0);
    touch(panel, 'touchMove', 200, 100);
    expect(panel.style.transform).toBe('');
  });
});
