import { useMemo, useState } from 'react';

/**
 * The switches of the editor, once for permissions and once for features.
 * Only the user's changes are state; the selection is the saved grants with those changes applied.
 */
export function useGrantSelection(savedKeys: string[]) {
  const [changes, setChanges] = useState<Map<string, boolean>>(new Map());
  const saved = useMemo(() => new Set(savedKeys), [savedKeys]);
  const selected = useMemo(() => withChanges(saved, changes), [saved, changes]);

  const set = (keys: string[], on: boolean) =>
    setChanges((current) => new Map([...current, ...keys.map((key) => [key, on] as const)]));

  return {
    saved,
    selected,
    set,
    added: [...selected].filter((key) => !saved.has(key)),
    removed: [...saved].filter((key) => !selected.has(key)),
  };
}

export type GrantSelection = ReturnType<typeof useGrantSelection>;

const withChanges = (saved: Set<string>, changes: Map<string, boolean>) => {
  const selected = new Set(saved);
  changes.forEach((on, key) => (on ? selected.add(key) : selected.delete(key)));
  return selected;
};
