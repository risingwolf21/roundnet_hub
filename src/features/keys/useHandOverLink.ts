import { useDialogs } from '@/contexts/DialogsProvider';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { useGrants } from '../auth/GrantsContext';
import type { HandOver } from './useHandOver';

/**
 * Links like /keys?key=3&type=take start a hand-over right away: "take" gives the item to me, "handover" asks for
 * the person who gets it.
 */
export const useHandOverLink = (items: FullItemHolder[], handOver: HandOver) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const dialogs = useDialogs();
  const { user, hasPerm } = useGrants();
  // The link counts once, also when the items load again.
  const isDone = useRef(false);

  useEffect(() => {
    if (isDone.current || !hasPerm('items.update.holder')) return;
    const type = searchParams.get('type');
    const key = searchParams.get('key');
    if (!key || !type) return;
    const item = items.find((candidate) => candidate.id === +key);
    if (!item) return;

    isDone.current = true;
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete('type');
        next.delete('key');
        return next;
      },
      { replace: true }
    );

    const startHandOver = async () => {
      if (type === 'take') await handOver(item, user, user);
      if (type === 'handover') {
        const target = await dialogs.selectSingleUser([user.id, item.current_holder ?? '']);
        if (target) await handOver(item, target, target);
      }
    };
    startHandOver();
  }, [searchParams, items, user, hasPerm, dialogs, handOver, setSearchParams]);
};
