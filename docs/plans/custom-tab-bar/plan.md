# Customizable phone tab bar

## Goal

On phones, each person picks the three middle tabs of the bottom bar themselves.
Today the bar is **Start · Termine · Mitteilungen · Konto · Mehr** for everyone.

![Overview](overview.png)

## Decisions (Karl, 2026-12-20)

1. **Start and Mehr stay fixed.** The three middle slots are free, Konto included.
   Every page that is not on the bar appears in the Mehr panel (Konto too, when it
   is swapped out).
2. **Saved on the account** (database), so the choice is the same on every phone and
   in both the web app and the store app.
3. **A page that becomes unavailable** (feature or permission lost) falls back to the
   next default page the user can open. The picker only offers pages the user can
   open right now.
4. **Always exactly 3.** Users who can open fewer pages (trial guests, events-only
   accounts) get what they can, like today when Termine is hidden.
5. **Picking:** Konto → Tab-Leiste shows a preview of the bar and three rows
   (Platz 1–3). Tapping a slot opens a sheet with the pages as tiles (same look as
   the Mehr panel). "Standard wiederherstellen" resets to Termine · Mitteilungen ·
   Konto.
6. **Phones only.** The tablet/laptop sidebar stays as it is.

## Screens

| 1 Konto | 2 Tab-Leiste | 3 Auswahl | 4 Ergebnis + Mehr |
| --- | --- | --- | --- |
| ![](1-account.png) | ![](2-tab-bar-settings.png) | ![](3-picker.png) | ![](4-result-more.png) |

1. **Konto overview:** new row "Tab-Leiste" in the first card; its description shows
   the current choice ("Termine · Mitteilungen · Konto").
2. **Tab-Leiste section** (`/user/tab-bar`): preview card (fixed tabs greyed, the
   three slots dashed and numbered), three rows, reset button (disabled while the
   default is active).
3. **Picker sheet** (`SwipeSheet`): all pages the user can open, the current one with
   a check. A page that sits on another slot shows that slot's number; picking it
   swaps the two slots. Picking saves at once (no Save button, no toast: the bar
   itself changes, which is the feedback). An error shows a toast and the old
   choice stays.
4. **Result:** the real bar changes right away. The swapped-out page moves into
   Mehr with its badge.

## Details built as proposed (not confirmed yet, easy to change)

- **Unread count when Mitteilungen is not on the bar:** the Mitteilungen tile in Mehr
  shows the count, and the Mehr tab gets the red dot (like open join requests today).
- **Short tab labels** so long names fit a 72 px tab at 360 px:
  Ankündigungen → "News", Konstellationen → "Teams", Trainereinsätze → "Trainer",
  Turnierkosten → "Kosten". The sheet tiles use the same short labels; the Mehr
  panel and sidebar keep the full names.
- **Pickable pages:** everything in the Mehr feature grid (Getränke, Verlauf,
  Zahlung, Kosten, Ankündigungen, Gruppen, Spiele, Rangliste, Konstellationen,
  Trainereinsätze, Shop, Challenges, Bundesliga, Gegenstände) plus Termine,
  Mitteilungen, Konto. Not pickable: admin tools, Hilfe, App aktualisieren.
- Spiele and Rangliste share the trophy icon today. On the bar that looks like two
  equal tabs; Rangliste could get `Medal` or `ChartNoAxesColumn`.

## Built (360 px, local demo data)

![Built screens](built.png)

## Build steps

1. Migration: `tab_bar text[]` on `public.user` (null = default), with the user
   allowed to update only their own value; pgTAP test for the policy.
2. Shared list of tab-able pages (key, path, icon, short label, permission) next to
   `useNavCategories`; a hook `useTabBarItems()` that resolves the saved keys,
   drops pages the user can't open and fills from the defaults.
3. `BottomTabBar` renders the resolved three; `TAB_PATHS` in the Mehr panel becomes
   dynamic; Mehr red dot also covers unread notifications when that tab is gone.
4. Konto section `tab-bar` (row, preview, rows, sheet, reset), de/en texts.
5. Tests: unit test for the resolve/fallback/swap logic; Playwright `@mobile` test
   (pick a page, bar changes, page appears in Mehr, reset); check existing specs
   that click "Mitteilungen"/"Konto" in the bar still find them (default unchanged).
