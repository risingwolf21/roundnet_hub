import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TimePicker } from '@/components/ui/time-picker';

const minuteSelect = () => screen.getAllByRole('combobox')[1];
const optionTexts = (el: HTMLElement) => Array.from(el.querySelectorAll('option')).map((o) => o.textContent);

describe('TimePicker', () => {
  it('offers minutes in 5-minute steps', () => {
    render(<TimePicker value={new Date(2026, 11, 17, 18, 30)} onValueChange={vi.fn()} />);

    expect(optionTexts(minuteSelect())).toEqual([
      '00',
      '05',
      '10',
      '15',
      '20',
      '25',
      '30',
      '35',
      '40',
      '45',
      '50',
      '55',
    ]);
  });

  it('keeps an existing off-grid minute selectable', () => {
    render(<TimePicker value={new Date(2026, 11, 17, 18, 7)} onValueChange={vi.fn()} />);

    expect(optionTexts(minuteSelect())).toContain('07');
    expect(minuteSelect()).toHaveValue('7');
  });

  it('changes hour and minute on the same day', async () => {
    const onValueChange = vi.fn();
    render(<TimePicker value={new Date(2026, 11, 17, 18, 30)} onValueChange={onValueChange} />);

    await userEvent.selectOptions(screen.getAllByRole('combobox')[0], '19');
    expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 11, 17, 19, 30));

    await userEvent.selectOptions(minuteSelect(), '45');
    expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 11, 17, 18, 45));
  });
});
