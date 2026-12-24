import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

const { open, upload } = vi.hoisted(() => ({ open: vi.fn(), upload: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/repository/DrinkRepository', () => ({ DrinkRepository: { uploadDrinkImage: upload } }));
vi.mock('@/contexts/DialogsProvider', () => ({ useDialogs: () => ({ open }) }));

import EditDrinkDialog from '@/features/drinks/dialog/EditDrinkDialog';

const drink = { id: 'c', name: 'Cola', price: 1.5, stock: 10, active: true, imageUrl: 'old.jpg', type: 'Drink' };
const onClose = vi.fn();
const show = () => render(<EditDrinkDialog open onClose={onClose} payload={{ drink: drink as unknown as Drink }} />);
const type = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });
const save = () => act(async () => fireEvent.submit(document.querySelector('form')!));

beforeEach(() => vi.clearAllMocks());

test('returns the drink with the changed fields', async () => {
  show();
  type('price', '2.5');
  type('stock', '4');
  fireEvent.click(screen.getByRole('switch'));
  await save();
  expect(onClose).toHaveBeenCalledWith({ ...drink, price: 2.5, stock: 4, active: false });
});

test('nothing is saved while a field is empty', async () => {
  show();
  type('name', '');
  await save();
  expect(onClose).not.toHaveBeenCalled();
});

test('a new picture is uploaded when saving', async () => {
  open.mockResolvedValue('data:image/jpeg;base64,AAAA');
  upload.mockResolvedValue('new.jpg');
  show();
  const file = new File(['x'], 'cola.png', { type: 'image/png' });
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
  await vi.waitFor(() => expect(open).toHaveBeenCalled());
  await save();
  expect(upload).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledWith({ ...drink, imageUrl: 'new.jpg' });
});
