# RL center implementation progress

Updated 1 December 2026. Status values: `not_started`, `in_progress`, `blocked`, `tested`, `done`.

The original RL Career Hub install was not modified. None of the `cursor/*-778b` branches are merged into `main`.

Screenshots from the Electron window on this Linux machine are in `docs/screenshots/milestone-1/`. They are not a Windows install test.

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
| 11 Database | in_progress | SQLite careers, settings, accounts, and a balanced opening journal. Not the full step 11 schema. |
| 12 Roster import | in_progress | `data/seed/rosters.json` from the workbook: 20, 14, 24, and 16 rows. 2027 CRL players are empty. |
| 13–15 Identities, logos, browser | not_started | Careers copy the roster they were created with. Placeholder team badges are not shipped. |
| 16 New career | in_progress | Role path, team choice, rating, and save are implemented. Capture created a Road to Champion save for Gentle Mates. The team and form screens were not separately shot. |
| 17 Join | in_progress | List, open, and delete talk to SQLite. Not screenshot-tested. |
| 18 Sign-in | in_progress | Username is the created character. No passcode. Capture opened the desktop directly, so this screen is not in the shot set. |
| 19–20 Permissions | in_progress | CEO cannot be selected. A non-playing role stores no player rating. The full action matrix is not built. |
| 21 Desktop | tested | `04-career-desktop.png` uses the office wallpaper and the seven supplied icons. |
| 22 Home | in_progress | Advance-day writes the saved date. No fixtures are invented. |
| 23 Squad | tested | `05-squad.png` shows the copied 2027 Gentle Mates roster (Atow., Vatira, zen) and the created player at 60. No official OVR is assigned to real players. |
| 24–30 News through scouting | not_started | News and chats open and state that they are empty. |
| 31–35 Bank and payroll | in_progress | Opening cash is one balanced journal entry. Day advance does not post salaries yet. Budget is stored separately from cash. |
| 36–50 Competitions through release | not_started | |

## Screenshot comparison

- Welcome: new screen. Hub reference missing.
- Main menu versus `01-main-menu.jpg`: same three-card row and lower-left Setup/Exit. Titles and the selected outline use RL center blue instead of the Hub red. The card art is the supplied logo and league marks.
- Create versus `02-new-career-manager-or-player.jpg`: two large cards and ESC Back. Management career then asks for General Manager, Head Coach, or GM + Player. There is no CEO card.
- Desktop versus `12-career-home.png`: the Hub top bar is the seven-icon computer. The wallpaper is the supplied office image, not the purple stadium.
- Squad versus `13-squad-lineup.png`: lineup plus squad list. The pitch is a simple field, not the Hub's illustrated pitch. The names are the saved 2027 roster.
