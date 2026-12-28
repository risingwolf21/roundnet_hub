# Changelog

Every release with the pull requests it brought, newest first. Times are German time.

<!-- Written by scripts/changelog.mjs after every release. Do not edit by hand: change the title of
     the pull request, or its line in the release pull request, and the next run picks it up. -->

## 2.1.53 (2026-12-28 12:48)

- **Trainers with only the cancel right can cancel events again** ([#286](https://github.com/risingwolf21/roundnet_hub/pull/286))
- **Admin section in the sidebar for everyone with an admin tool** ([#285](https://github.com/risingwolf21/roundnet_hub/pull/285))
- **A mistyped RG ID is no longer reported as an app error** ([#287](https://github.com/risingwolf21/roundnet_hub/pull/287))

## 2.1.52 (2026-12-27 10:04)

- **Changelog page in the admin area: what each version changed** ([#283](https://github.com/risingwolf21/roundnet_hub/pull/283))
- **fix: don't report a realtime join with an expired token as a refused channel (Sentry ROUNDNET-KARLSRUHE-216)** ([#281](https://github.com/risingwolf21/roundnet_hub/pull/281))

## 2.1.51 (2026-12-24 22:07)

- **Photos and emoji reactions in the event chat** ([#278](https://github.com/risingwolf21/roundnet_hub/pull/278))
- **People without a group see which group to join instead of a locked page** ([#273](https://github.com/risingwolf21/roundnet_hub/pull/273))
- **Same name and icon for a page everywhere (Termine, Mitteilungen, Konto)** ([#274](https://github.com/risingwolf21/roundnet_hub/pull/274))
- **Dark mode: follows the phone, or choose light or dark under Konto** ([#276](https://github.com/risingwolf21/roundnet_hub/pull/276))
- **Notifications about the same thing are one entry that unfolds** ([#277](https://github.com/risingwolf21/roundnet_hub/pull/277))
- **New page "Meine Statistik" under Konto: your trainings and matches by year** ([#275](https://github.com/risingwolf21/roundnet_hub/pull/275))

## 2.1.50 (2026-12-24 14:18)

- **Changelog for every release** ([#271](https://github.com/risingwolf21/roundnet_hub/pull/271))

## 2.1.49 (2026-12-24 11:57)

- **Fix the calendar preview for coaches and small review points** ([#264](https://github.com/risingwolf21/roundnet_hub/pull/264)): the calendar preview also shows trainings that trainers accepted in groups they are not a member of, plus small review points.
- **Fix the unreliable test that stopped the Karlsruhe release** ([#265](https://github.com/risingwolf21/roundnet_hub/pull/265)): fixes the two unreliable tests.
- **Remove the unused access token hook** ([#268](https://github.com/risingwolf21/roundnet_hub/pull/268)): removes the unused access token hook. The hook has to be off in both Supabase projects before this deploys, or sign-ins fail. Karl deleted it in both on 2026-12-24 (confirmed in both databases).
- **Log in with a passkey** ([#266](https://github.com/risingwolf21/roundnet_hub/pull/266)): log in with a passkey, and manage passkeys under Konto. Also updates supabase-js from 2.93.2 to 2.121.0.
- **Fix late logout errors ending a new login** ([#270](https://github.com/risingwolf21/roundnet_hub/pull/270)): a late server error after logging out no longer ends a new login.
- **build(deps): bump hono from 4.13.24 to 4.13.28 in the npm_and_yarn group across 1 directory** ([#269](https://github.com/risingwolf21/roundnet_hub/pull/269)): security update of `hono`, an indirect package.

## 2.1.48 (2026-12-24 10:22)

- **Remove the shipped group access plan** ([#244](https://github.com/risingwolf21/roundnet_hub/pull/244))
- **Rules for readable code, checked in CI** ([#245](https://github.com/risingwolf21/roundnet_hub/pull/245))
- **Format all code with Prettier and check it in CI** ([#246](https://github.com/risingwolf21/roundnet_hub/pull/246))
- **Make the event form readable (trial)** ([#247](https://github.com/risingwolf21/roundnet_hub/pull/247))
- **Make the event page, event list and constellations readable** ([#248](https://github.com/risingwolf21/roundnet_hub/pull/248))
- **Make the groups screens readable** ([#249](https://github.com/risingwolf21/roundnet_hub/pull/249))
- **Make the shop code readable** ([#250](https://github.com/risingwolf21/roundnet_hub/pull/250))
- **Make the Bundesliga pages, planner and loader readable** ([#251](https://github.com/risingwolf21/roundnet_hub/pull/251))
- **Check the 70 % rules in the Bundesliga planner** ([#252](https://github.com/risingwolf21/roundnet_hub/pull/252))
- **Make the match list, match page, ranking and score forms readable** ([#253](https://github.com/risingwolf21/roundnet_hub/pull/253))
- **Make the home page, coaching, drink history and admin screens readable** ([#256](https://github.com/risingwolf21/roundnet_hub/pull/256))
- **Make the profile, notification settings, trial invite and challenges readable** ([#257](https://github.com/risingwolf21/roundnet_hub/pull/257))
- **Make announcements, items, costs, help page, drink list and push worker readable** ([#258](https://github.com/risingwolf21/roundnet_hub/pull/258))
- **Readable code: navigation, sign-up, Playerzone, pickers, item dialog** ([#259](https://github.com/risingwolf21/roundnet_hub/pull/259))
- **Readable code: the last nine long screens** ([#260](https://github.com/risingwolf21/roundnet_hub/pull/260))
- **Send pushes at once and offer them on the home page** ([#261](https://github.com/risingwolf21/roundnet_hub/pull/261))
- **Redesign the account calendar tab** ([#262](https://github.com/risingwolf21/roundnet_hub/pull/262))

## 2.1.47 (2026-12-22 10:36)

- **build(deps): bump semver from 6.3.1 to 6.3.2 in the npm_and_yarn group across 1 directory** ([#214](https://github.com/risingwolf21/roundnet_hub/pull/214))
- **build(deps): bump @tanstack/react-query from 5.108.7 to 5.108.8** ([#233](https://github.com/risingwolf21/roundnet_hub/pull/233))
- **build(deps): bump tailwindcss from 4.2.2 to 4.3.5** ([#234](https://github.com/risingwolf21/roundnet_hub/pull/234))
- **build(deps): bump react-router from 7.18.5 to 7.18.8** ([#235](https://github.com/risingwolf21/roundnet_hub/pull/235))
- **build(deps): bump workbox-build from 7.3.0 to 7.4.1** ([#236](https://github.com/risingwolf21/roundnet_hub/pull/236))
- **Make the Hub index match true strength** ([#237](https://github.com/risingwolf21/roundnet_hub/pull/237))
- **docs: add glossary of project terms, fix trial-ended text** ([#239](https://github.com/risingwolf21/roundnet_hub/pull/239))
- **build(deps-dev): bump vite from 7.3.7 to 7.3.8 in the npm_and_yarn group across 1 directory** ([#241](https://github.com/risingwolf21/roundnet_hub/pull/241))
- **Group access as one setting: open, on request or hidden** ([#240](https://github.com/risingwolf21/roundnet_hub/pull/240))

## 2.1.46 (2026-12-22 08:12)

- **fix: don't report offline socket errors as refused realtime channels (Sentry ROUNDNET-KARLSRUHE-215)** ([#238](https://github.com/risingwolf21/roundnet_hub/pull/238))

## 2.1.45 (2026-12-20 14:12)

- **Speed up app start and requests (research + fixes)** ([#222](https://github.com/risingwolf21/roundnet_hub/pull/222))
- **Live updates for permissions, matches and constellations (Supabase Realtime)** ([#221](https://github.com/risingwolf21/roundnet_hub/pull/221))
- **Fix review findings of release 2.1.44 (live grants leak, trial expired, Sentry, speed follow-ups)** ([#225](https://github.com/risingwolf21/roundnet_hub/pull/225))
- **Live scores only reload the matches on screen + trial-expired test** ([#226](https://github.com/risingwolf21/roundnet_hub/pull/226))
- **Code quality: report + refactors (tsc in CI, dead code, Sentry once, layering)** ([#227](https://github.com/risingwolf21/roundnet_hub/pull/227))
- **Claude PR review: Matt Pocock's code-review skill + /review comment** ([#231](https://github.com/risingwolf21/roundnet_hub/pull/231))
- **Let users pick the three middle tabs of the phone tab bar** ([#230](https://github.com/risingwolf21/roundnet_hub/pull/230))
- **docs: delete plan folders once a feature has shipped** ([#228](https://github.com/risingwolf21/roundnet_hub/pull/228))
- **CLAUDE.md: rules learned from the project's threads** ([#229](https://github.com/risingwolf21/roundnet_hub/pull/229))
- **Always load ponytail skill, clean up agent instructions** ([#232](https://github.com/risingwolf21/roundnet_hub/pull/232))

## 2.1.44 (2026-12-18 20:03)

- **Constellations: full names, fixed team with fixed opponent, struck-through real index** ([#219](https://github.com/risingwolf21/roundnet_hub/pull/219))

## 2.1.43 (2026-12-18 16:50)

- **Event links without access say which group to join** ([#216](https://github.com/risingwolf21/roundnet_hub/pull/216))
- **Hidden Hub index ranked within Open/Women (index rework)** ([#205](https://github.com/risingwolf21/roundnet_hub/pull/205))

## 2.1.42 (2026-12-18 08:39)

- **fix: give new bring items an id so mixed upserts don't send id = null (Sentry ROUNDNET-KARLSRUHE-214)** ([#215](https://github.com/risingwolf21/roundnet_hub/pull/215))

## 2.1.41 (2026-12-17 15:56)

- **Constellations: load guests and start levels in the DB** ([#210](https://github.com/risingwolf21/roundnet_hub/pull/210))
- **Time picker: 5-minute steps, also on iPhone** ([#211](https://github.com/risingwolf21/roundnet_hub/pull/211))
- **Tap a profile picture to see it large** ([#212](https://github.com/risingwolf21/roundnet_hub/pull/212))

## 2.1.40 (2026-12-17 14:00)

- **Constellations: save bar sits on the tab bar again** ([#208](https://github.com/risingwolf21/roundnet_hub/pull/208))

## 2.1.39 (2026-12-17 12:28)

- **Pick the holder when creating an item** ([#202](https://github.com/risingwolf21/roundnet_hub/pull/202))
- **Show failed RG-ID lookups on the profile** ([#203](https://github.com/risingwolf21/roundnet_hub/pull/203))
- **Send failed chunk loads to Sentry (were filtered as network errors)** ([#204](https://github.com/risingwolf21/roundnet_hub/pull/204))
- **Constellations: add guests with skill level and gender, reuse earlier guests** ([#206](https://github.com/risingwolf21/roundnet_hub/pull/206))

## 2.1.38 (2026-12-16 09:36)

- **Pick an icon per item and keep sheets above the iPhone keyboard** ([#197](https://github.com/risingwolf21/roundnet_hub/pull/197))
- **Remove unused packages and shrink the startup bundle** ([#198](https://github.com/risingwolf21/roundnet_hub/pull/198))
- **build(deps-dev): bump @types/leaflet from 1.9.21 to 1.9.23** ([#194](https://github.com/risingwolf21/roundnet_hub/pull/194))
- **build(deps): bump react-qr-code from 2.0.18 to 2.2.0** ([#196](https://github.com/risingwolf21/roundnet_hub/pull/196))
- **build(deps): bump the npm_and_yarn group across 1 directory with 13 updates** ([#199](https://github.com/risingwolf21/roundnet_hub/pull/199))
- **build(deps): bump @tanstack/react-query from 5.99.0 to 5.108.7** ([#195](https://github.com/risingwolf21/roundnet_hub/pull/195))
- **build(deps): bump use-local-storage-state from 19.5.0 to 20.0.0** ([#193](https://github.com/risingwolf21/roundnet_hub/pull/193))
- **CLAUDE.md: push notification rule (useful pushes ok, keep volume low)** ([#200](https://github.com/risingwolf21/roundnet_hub/pull/200))

## 2.1.37 (2026-12-15 20:10)

- **CLAUDE.md: build/test guide, e2e rules and plans folder for contributors** ([#182](https://github.com/risingwolf21/roundnet_hub/pull/182))
- **Automatic Claude review on new PRs** ([#185](https://github.com/risingwolf21/roundnet_hub/pull/185))
- **Items: generic wording instead of keys, info text from app_config** ([#186](https://github.com/risingwolf21/roundnet_hub/pull/186))
- **Events require real items; drop the fixed hall list and the item group** ([#188](https://github.com/risingwolf21/roundnet_hub/pull/188))
- **Event page: don't crash on cached events without required_items** ([#191](https://github.com/risingwolf21/roundnet_hub/pull/191))
- **Local demo seed with every feature** ([#192](https://github.com/risingwolf21/roundnet_hub/pull/192))

## 2.1.36 (2026-12-10 07:14)

- **fix: drop aborted Supabase requests in beforeSend, not only in ignoreErrors (Sentry ROUNDNET-KARLSRUHE-212)** ([#181](https://github.com/risingwolf21/roundnet_hub/pull/181))

## 2.1.35 (2026-12-09 14:01)

- **Package updates from #175 + keep vitest on vite 7** ([#179](https://github.com/risingwolf21/roundnet_hub/pull/179))
- **build(deps): bump the npm_and_yarn group across 1 directory with 18 updates** ([#175](https://github.com/risingwolf21/roundnet_hub/pull/175))
- **Shop: field surcharge, code fields and price per variant** ([#178](https://github.com/risingwolf21/roundnet_hub/pull/178))

## 2.1.34 (2026-12-08 11:41)

- **Optional RG ID on the sign-up form** ([#167](https://github.com/risingwolf21/roundnet_hub/pull/167))
- **Show all photos in the group order item dialog** ([#176](https://github.com/risingwolf21/roundnet_hub/pull/176))

## 2.1.33 (2026-12-07 21:07)

- **Fix production e2e: shop order toast + coach page seed** ([#165](https://github.com/risingwolf21/roundnet_hub/pull/165))

## 2.1.32 (2026-12-07 19:35)

- **Shop part 1: stock items (order, stock, paid and handed out)** ([#162](https://github.com/risingwolf21/roundnet_hub/pull/162))
- **"Trainer benötigt" switch: leave events out of Trainereinsätze** ([#156](https://github.com/risingwolf21/roundnet_hub/pull/156))
- **build(deps-dev): bump ts-jest from 29.4.6 to 29.4.15** ([#157](https://github.com/risingwolf21/roundnet_hub/pull/157))
- **build(deps-dev): bump @testing-library/dom from 10.4.1 to 10.4.2** ([#158](https://github.com/risingwolf21/roundnet_hub/pull/158))
- **build(deps): bump @fontsource-variable/geist from 5.2.9 to 5.3.0** ([#159](https://github.com/risingwolf21/roundnet_hub/pull/159))
- **build(deps-dev): bump baseline-browser-mapping from 2.11.37 to 2.11.42** ([#160](https://github.com/risingwolf21/roundnet_hub/pull/160))
- **build(deps): bump react-easy-crop from 5.5.7 to 6.2.5** ([#161](https://github.com/risingwolf21/roundnet_hub/pull/161))
- **Shop part 2: group orders (Sammelbestellungen)** ([#164](https://github.com/risingwolf21/roundnet_hub/pull/164))

## 2.1.31 (2026-12-07 09:15)

- **Admin analysis: trainer sessions report and redesign** ([#154](https://github.com/risingwolf21/roundnet_hub/pull/154))

## 2.1.30 (2026-12-06 17:34)

- **Coach page: see who coaches each training and take one with one tap** ([#152](https://github.com/risingwolf21/roundnet_hub/pull/152))

## 2.1.29 (2026-12-06 17:17)

- **fix: retry and reload on Firefox chunk-load errors (Sentry ROUNDNET-KARLSRUHE-211)** ([#148](https://github.com/risingwolf21/roundnet_hub/pull/148))

## 2.1.28 (2026-12-04 14:17)

- **Keep the phone tab bar pinned while scrolling** ([#150](https://github.com/risingwolf21/roundnet_hub/pull/150))

## 2.1.27 (2026-12-03 19:03)

- **Constellations page: edit a saved round before publishing** ([#146](https://github.com/risingwolf21/roundnet_hub/pull/146))

## 2.1.26 (2026-12-03 18:30)

- **Name the creator in new game notifications** ([#140](https://github.com/risingwolf21/roundnet_hub/pull/140))
- **Announcements: pull to refresh and compact swipeable sheets** ([#141](https://github.com/risingwolf21/roundnet_hub/pull/141))
- **Constellations: option to keep games out of the index** ([#142](https://github.com/risingwolf21/roundnet_hub/pull/142))
- **Let admins delete and score any game** ([#143](https://github.com/risingwolf21/roundnet_hub/pull/143))
- **Constellations page: separate, confirmed publish step for rounds** ([#144](https://github.com/risingwolf21/roundnet_hub/pull/144))

## 2.1.25 (2026-12-03 17:07)

- **Show clear reasons instead of generic error toasts** ([#137](https://github.com/risingwolf21/roundnet_hub/pull/137))
- **Sync production into master and fix announcement e2e send button** ([#139](https://github.com/risingwolf21/roundnet_hub/pull/139))

## 2.1.24 (2026-12-03 16:14)

- **Fix failing production e2e tests** ([#136](https://github.com/risingwolf21/roundnet_hub/pull/136))

## 2.1.23 (2026-12-03 15:55)

- **build(deps-dev): bump baseline-browser-mapping from 2.10.16 to 2.11.37** ([#40](https://github.com/risingwolf21/roundnet_hub/pull/40))
- **build(deps-dev): bump supabase from 2.20.5 to 3.4.0** ([#39](https://github.com/risingwolf21/roundnet_hub/pull/39))
- **build(deps): bump @base-ui/react from 1.5.0 to 1.9.0** ([#38](https://github.com/risingwolf21/roundnet_hub/pull/38))
- **build(deps): bump uuid from 13.0.0 to 14.0.3** ([#14](https://github.com/risingwolf21/roundnet_hub/pull/14))
- **build(deps): bump date-fns from 3.2.0 to 4.4.0** ([#37](https://github.com/risingwolf21/roundnet_hub/pull/37))
- **Add announcements: post to groups, one push per person, read status** ([#129](https://github.com/risingwolf21/roundnet_hub/pull/129))
- **Announcements: images** ([#131](https://github.com/risingwolf21/roundnet_hub/pull/131))
- **Announcements: reactions and comments** ([#132](https://github.com/risingwolf21/roundnet_hub/pull/132))
- **Remove the admin tool "Benachrichtigung senden"** ([#130](https://github.com/risingwolf21/roundnet_hub/pull/130))
- **Constellations: optional limit on the number of nets** ([#133](https://github.com/risingwolf21/roundnet_hub/pull/133))

## 2.1.22 (2026-12-03 13:33)

- **feat(errors): animated police-car error screen** ([#27](https://github.com/risingwolf21/roundnet_hub/pull/27))
- **Sidebar notification badge: count only unread, cap at 99+** ([#82](https://github.com/risingwolf21/roundnet_hub/pull/82))

## 2.1.21 (2026-12-03 13:11)

- **Fix Supabase security and performance advisor warnings** ([#126](https://github.com/risingwolf21/roundnet_hub/pull/126))

## 2.1.20 (2026-12-02 11:27)

- **Fix back button on pages opened directly (e.g. a match from a link)** ([#125](https://github.com/risingwolf21/roundnet_hub/pull/125))

## 2.1.19 (2026-12-02 10:55)

- **Constellations page: delete a saved round's matches** ([#124](https://github.com/risingwolf21/roundnet_hub/pull/124))

## 2.1.18 (2026-12-02 10:50)

- **Admin acceptance lets players attend full events** ([#123](https://github.com/risingwolf21/roundnet_hub/pull/123))

## 2.1.17 (2026-12-02 10:50)

- **Event page: date/time in two columns, answers as chips** ([#122](https://github.com/risingwolf21/roundnet_hub/pull/122))

## 2.1.16 (2026-12-02 10:11)

- **Standalone constellations page: own permission, rounds become matches** ([#121](https://github.com/risingwolf21/roundnet_hub/pull/121))

## 2.1.15 (2026-12-02 08:38)

- **Hotfix: background jobs blocked after #118 (worker secret check hit the wrong schema)** ([#120](https://github.com/risingwolf21/roundnet_hub/pull/120))

## 2.1.14 (2026-12-02 08:24)

- **Remove nameless "Unknown" players left by deleted accounts** ([#119](https://github.com/risingwolf21/roundnet_hub/pull/119))

## 2.1.13 (2026-12-02 08:00)

- **Fix security holes from the audit (storage, user list, trainer sign-up, player refresh)** ([#118](https://github.com/risingwolf21/roundnet_hub/pull/118))

## 2.1.12 (2026-12-02 07:30)

- **fix: reload on Safari MIME-type chunk errors after a deploy (Sentry ROUNDNET-KARLSRUHE-20Z)** ([#117](https://github.com/risingwolf21/roundnet_hub/pull/117))

## 2.1.11 (2026-12-01 19:34)

- **Fix constellations e2e test: exact match for the shuffle button** ([#116](https://github.com/risingwolf21/roundnet_hub/pull/116))

## 2.1.10 (2026-12-01 19:25)

- **Mute comment pushes per recurring event series** ([#113](https://github.com/risingwolf21/roundnet_hub/pull/113))

## 2.1.9 (2026-12-01 19:23)

- **Fix daily Playerzone refresh so ratings match the Bundesliga data** ([#115](https://github.com/risingwolf21/roundnet_hub/pull/115))

## 2.1.8 (2026-12-01 19:03)

- **Constellations: varied rounds, homogeneous/mixed mode, cleaner screen** ([#114](https://github.com/risingwolf21/roundnet_hub/pull/114))

## 2.1.7 (2026-12-01 14:50)

- **Fix Bundesliga planner e2e after games colors** ([#112](https://github.com/risingwolf21/roundnet_hub/pull/112))

## 2.1.6 (2026-12-01 13:56)

- **Color Bundesliga planner players by games played** ([#111](https://github.com/risingwolf21/roundnet_hub/pull/111))

## 2.1.5 (2026-12-01 13:56)

- **Fix stale Bundesliga data: weekly refresh in small steps, Monday 01:00** ([#110](https://github.com/risingwolf21/roundnet_hub/pull/110))

## 2.1.4 (2026-11-30 09:43)

- **Stop the swiped-away "Mehr" panel sliding back up on iPhone** ([#109](https://github.com/risingwolf21/roundnet_hub/pull/109))

## 2.1.3 (2026-11-30 08:50)

- **Close the "Mehr" panel on a quick flick instead of snapping it back** ([#108](https://github.com/risingwolf21/roundnet_hub/pull/108))

## 2.1.2 (2026-11-30 08:17)

- **Stop the dimmed background flickering when a dialog closes** ([#107](https://github.com/risingwolf21/roundnet_hub/pull/107))

## 2.1.1 (2026-11-30 07:58)

- **Automatic release version instead of the commit hash** ([#106](https://github.com/risingwolf21/roundnet_hub/pull/106))
