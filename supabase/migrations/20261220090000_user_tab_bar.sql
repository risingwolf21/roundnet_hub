-- The three middle tabs of the phone tab bar, chosen by the user under Konto → Tab-Leiste
-- (page keys from src/components/layout/tabBarChoice.ts). null = the default (Termine, Mitteilungen, Konto).
-- Users may change their own value: trg_user_protect_columns only guards id/role/verified/disabled/email.
alter table public."user"
  add column if not exists tab_bar text[]
  constraint user_tab_bar_check check (cardinality(tab_bar) = 3);
