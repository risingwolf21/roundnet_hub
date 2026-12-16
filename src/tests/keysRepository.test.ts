import { beforeEach, describe, expect, test, vi } from 'vitest';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }));

import { KeysRepository } from '@/repository/KeysRepository';

describe('KeysRepository.updateItem', () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockReturnValue({ throwOnError: () => Promise.resolve({ data: null }) });
  });

  test('sends only name, color and icon: items have no hall type or group anymore', async () => {
    await KeysRepository.updateItem({ id: 1, name: 'Keller', color: '#112233', icon: 'ball' });
    expect(rpc).toHaveBeenCalledWith('edit_item', { p_id: 1, p_name: 'Keller', p_color: '#112233', p_icon: 'ball' });
  });
});
