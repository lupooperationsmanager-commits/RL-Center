# RL center implementation progress

Updated 1 December 2026, America/Chicago. Status values: `not_started`, `in_progress`, `blocked`, `tested`, `done`.

The original RL Career Hub install was not modified. None of the `cursor/*-778b` branches are merged into `main`.

The first Electron shots stay in `docs/screenshots/milestone-1/`. The squad upgrade shots are in `docs/screenshots/squad-upgrade/`. Both sets were captured from the Electron window on Linux. They are not a Windows install test, and Steam, Epic, BakkesMod, RLBot, and LAN are NOT VERIFIED.

| Step | Status | Note |
| --- | --- | --- |
| Reference study | done | 17 Hub screenshots and `reference/original_rl_career_hub/DESIGN_NOTES.md`. |
| 01 Product identity | in_progress | Window title, `productName`, and user-data folder are `RL center`. App id `com.rlcenter.app` is set on Windows. Side-by-side install against the Hub was not run. |
| 02 Repository workflow | in_progress | Workspaces, lockfile, README, and tests exist. Issue templates are not added. |
| 03 Old-app study | done | Menu, create, desktop, and squad shots were compared with the Hub references below. |
| 04 Supplied artwork | tested | Logo, wallpaper, seven 512×512 icons, and both league marks are the supplied files and are shown with `object-fit: contain`. 125% Windows scaling was not checked. |
| 05 Design system | in_progress | Shared dark/blue panels, cards, and buttons are in `apps/desktop/src/styles.css`. |
| 06 Electron foundation | tested | Context isolation on, node integration off, typed preload. `npm test` and `npm run typecheck` passed. Electron launched on Linux. |
| 07 Windows installer | not_started | No NSIS build. |
| 08 Setup diagnostics | in_progress | Steam or Epic is saved. Every game connection is reported as not checked. Nothing is marked connected. |
| 09 Welcome | tested | `01-welcome.png` shows the supplied logo and PRESS ANYTHING TO START. The Hub set has no welcome shot (`reference_missing`). |
| 10 Main menu | tested | `02-main-menu.png` matches `reference/original_rl_career_hub/screenshots/01-main-menu.jpg`: three cards, Setup, Exit. Accent is blue. Arrow-key focus is covered by a unit test. |
| 11 Database | in_progress | SQLite careers, settings, accounts, and a balanced opening journal. Schema version 2 adds people, attributes, one fixture, and notifications, and backfills older saves. Not the full step 11 schema. |
| 12 Roster import | in_progress | `data/seed/rosters.json` from the workbook: 20, 14, 24, and 16 rows. 2027 CRL players are empty. |
| 13–15 Identities, logos, browser | not_started | Careers copy the roster they were created with. Placeholder team badges are not shipped. |
| 16 New career | in_progress | Role path, team choice, rating, and save are implemented. Capture created a Road to Champion save for Gentle Mates. The team and form screens were not separately shot. |
| 17 Join | in_progress | List, open, and delete talk to SQLite. Not screenshot-tested. |
| 18 Sign-in | in_progress | Username is the created character. No passcode. Capture opened the desktop directly, so this screen is not in the shot set. |
| 19–20 Permissions | in_progress | CEO cannot be selected. Road to Champion cannot change the lineup, upload another player's photo, or move club cash. A head coach cannot spend club cash. A GM can change the lineup. Tests cover the denied paths that exist. |
| 21 Desktop | tested | `docs/screenshots/squad-upgrade/04-career-desktop.png` uses the office wallpaper, 96px icons, 16px labels, and widgets filled from the save. |
| 22 Home | in_progress | Home shows the saved next match, the opponent's snapshot roster, form, and a career-simulated standings table. Simulate updates points. It is not a live Rocket League match. |
| 23 Squad | tested | `05-squad.png`, `06-player-profile.png`, and `10-contract.png` show the 3v3 board, zen's profile, and an active contract. Offer, counter, release, and renew are saved. Imported ratings are RL center estimates. |
| 24–30 News through scouting | not_started | News shows saved simulation notices only. Chats stay empty. Contracts, trophies, and car presets are empty states with disabled actions. |
| 31–35 Bank and payroll | in_progress | `08-bank.png` shows zen's signing bonus, December salary, and transfer installment leaving team cash and reaching the personal bank once. Day 1 through day 36 is covered by an automated test, including a second settlement that does not pay again. A wage-budget approval does not create cash. A separate CEO cash injection does. Full installments, prize money, and statements are not finished. |
| 36–39 Competitions | in_progress | A career creates a simulated regional table and up to eight fixtures from the saved snapshot. One simulated win gave Gentle Mates 3 points in `09-standings.png`. Official results are not overwritten. 2027 CRL schools still have no invented players. Playoffs, trophies, and season rollover are not built. |
| 40–50 Season rollover through release | not_started | |

## Squad upgrade, 1 December 2026

Migration version 2. `data/seed/missing_portraits.csv` lists 176 imported names with no permitted local portrait. No headshots were downloaded. Opening cash is still one balanced journal entry.

Click path checked in the Electron capture: welcome, main menu, create, Gentle Mates 2027 Road to Champion save for Lupo, desktop widgets, squad, zen's profile, home, then a general-manager save that signs zen, advances one day, pays the due contract items, simulates a match, and shows the bank, standings, and contract tab.

## Screenshot comparison

- Welcome: new screen. Hub reference missing.
- Main menu versus `01-main-menu.jpg`: same three-card row and lower-left Setup/Exit. Titles and the selected outline use RL center blue instead of the Hub red. The card art is the supplied logo and league marks.
- Create versus `02-new-career-manager-or-player.jpg`: two large cards and ESC Back. Management career then asks for General Manager, Head Coach, or GM + Player. There is no CEO card.
- Desktop versus `12-career-home.png`: the Hub top bar is the seven-icon computer. The wallpaper is the supplied office image, not the purple stadium.
- Squad versus `13-squad-lineup.png`: lineup plus squad list. The pitch is a simple field, not the Hub's illustrated pitch. The names are the saved 2027 roster.
