# RL center — what to keep from RL Career Hub

Studied 1 December 2026, before any RL center screen is designed. Source: the 17 screenshots in `screenshots/`, plus `PASTE_INTO_CURSOR.md`, `50_COMPLETE_BUILD_STEPS.md`, `GITHUB_AND_CURSOR_SETUP.md`, `TEAMS_PLAYERS_2026_2027.md`, `RL_CENTER_ROSTERS_2026_2027.xlsx`, and `RL_Career_Hub_SEND_TO_CURSOR_PHASE_ONE_ONLY.txt`.

RL center is a new codebase. These notes do not authorize copying Hub source, overwriting a Hub install, or shipping the team marks visible in the screenshots as official logos.

No video arrived. No Hub source tree arrived. The seven shield app icons and separate RLCS/CRL mark files were not in this send. The repo currently has `RL_center_main_logo.png` and `RL_center_corporate_wallpaper_1920x1080.png` only. Those two files are the branding to use. Missing icons stay missing until the owner supplies the exact PNGs. They will not be redrawn.

## What to keep

The Hub is a dark, flat, card-and-table career tool. Screens are large centered panels on a dim geometric or stadium background. Titles are short and uppercase or sentence-case coral/red. Body copy is small and gray-white. The selected row or tab gets a thin red bar. Primary actions are wide coral buttons. Back is always `ESC` at the lower left, and the load screen also uses `ENTER`.

Keep that organization:

- Three equal main-menu cards, left to right, with an illustration on each card and a one-line description. Setup stays a small control, not a fourth card.
- New-career role choice as two large cards with a breadcrumb and `ESC` Back.
- Club selection as three columns: identity and region, board expectations with high/medium/low, and the players you inherit, with budget and club worth under them and one confirmation button.
- Career setup as one narrow centered column: name, country, save name, series length, difficulty, then bot/simulation option and a full-width start button. The player path adds a starting-rating slider and does not hide the other fields.
- Load as one wide panel: a summary of the highlighted save, then a table with edit and delete on the row.
- Career editor as a world list first, then a club browser with region filters and a player editor. Create, edit, and replace stay separate. "Put the official squad back" stays.
- Inside a career, the same information the Hub already shows: who you are, the date, season position, budget, transfer window, board status, a day-advance control, notifications, the next event, standings or a bracket, training, a pitch lineup, substitutes, wages, search and offers, a calendar, a feed that labels fictional posts, and an office that separates money from board goals.
- Keyboard back and load. Tables with a selected row. Counts on nav items when something is waiting, the way Socials and Office show a badge.

The in-career Hub uses a top bar: Home, Squad, Transfers, Season, Socials, Office, Setup. That bar is the behavior to keep. RL center still needs the seven supplied application icons on the office wallpaper, because that is the new computer. The icons open these same screens. They do not replace the screens with a different dashboard.

| Hub screen | RL center app that opens it |
| --- | --- |
| Home | Home |
| Squad | Squad Management |
| Transfers | Squad Management, as its own section, same layout as the Hub transfers screen |
| Season | Home, as its own section, same layout as the Hub season screen |
| Socials | Twitter / News Feed |
| Office notifications and player chats | Team Chats |
| Office board expectations | Board of Executives |
| Office finances | Banking |
| Setup | Setup |

Media, betting, and facilities are empty panels in the Office screenshot. They stay out until a later step defines real data for them.

## Small visual changes

- Recolor the coral/red accent to the blue, silver, black, and white of the supplied logo and wallpaper. Keep the Hub's spacing, card sizes, and type hierarchy. The new art is blue; leaving the old red as the main accent would fight the logo.
- Give the three menu cards one shared height, and keep illustrations inside the card with their original proportions.
- Raise the size of the gray helper text under difficulty and series length so it can be read at 100% and 125% scaling.
- Use the supplied logo on the welcome screen and in the window, unstretched. The Hub main menu has no equivalent full-screen logo, so the welcome screen is new and then hands off to the three-card menu.
- On the career desktop, use the office wallpaper as the background and keep app panels dark and semi-transparent so the stadium and desk stay visible. Do not cover the wallpaper with a solid purple stadium once the user is inside an app; the Hub's stadium blur can inform the panel darkness only.
- Keep focus, hover, and press states on every card, tab, and row. The screenshots show selection clearly. Add a visible keyboard focus ring.
- Short transitions between menu, setup, and desktop. No extra chrome, and no FPS/GPU readout.
- Align the desktop icons to one grid. Labels sit under the icons in the owner's words: Home, Squad Management, Twitter / News Feed, Team Chats, Board of Executives, Banking, Setup.

## Major new systems

These are not on the Hub screenshots. They are required by the 50 steps and the later brief. Each one gets its own screens, permissions, and saved data.

- Welcome screen with the RL center logo and the literal text PRESS ANYTHING TO START.
- Roles: Road to Champion (the new name for Player Career), General Manager, Head Coach, and GM + Player. The CEO is AI-only and is not a choice on the role cards. A GM who is not also a player cannot play matches. A coach cannot approve club cash. A Road to Champion player cannot sign other people or spend the club's money.
- In-career sign-in using the created character's name, then the seven-icon computer.
- Ratings 0–100, potential, 24 attributes, seven playstyles, chemistry, development and regression, and active, inactive, retired, and returning players. Created players can set an explicit overall, including 99. Real people's ratings are simulation estimates, never official Psyonix ratings.
- The seven playstyles for the new app are the ones named in step 28: Striker, Playmaker, Mechanical, Defensive Anchor, Support, Balanced, and Aggressive Challenger. The Hub phase-one brief names a different seven (Mechanical Anchor, Physical Playmaker, Speed Demon, Control Freak, Complete Carry, Suffocator, Midfield General). The player editor screenshot shows an older set again (Trickster+, Technical, GalactusV2, Anticipate+). RL center uses the step 28 names. The older names stay as Hub reference only and are not copied into the new editor.
- Separate 2026 RLCS, 2026 CRL, 2027 RLCS, and 2027 CRL snapshots. A 2027 roster edit does not rewrite 2026. Spring 2027 CRL rosters stay unconfirmed.
- Career Editor create, edit, and replace. Adding a club does not delete another club. Replace asks for confirmation and archives the old identity.
- Banking as double-entry integer cents: team, player, and staff accounts, salaries, bonuses, fees, installments, statements, and scheduled versus posted payments. A budget increase does not add cash unless the CEO approves a separate cash injection.
- Contracts, negotiations, trades, and CEO approval when spending exceeds authority.
- RLCS and CRL calendars, fixtures, standings, playoffs, trophies, and season rollover, with simulated results labeled as simulated.
- News and chats tied to real career events. Fictional posts stay labeled, the way the Hub already marks posts as not real.
- Windows Electron app, Steam or Epic selection, and optional Rocket League, BakkesMod, RLBot, replay, and LAN connections. A connection is marked working only after a real test. This environment cannot prove those Windows integrations.

## How the menus are organized

1. Welcome. Logo, PRESS ANYTHING TO START. Any key, click, or supported controller button continues.
2. Main menu, in this order: Create a New Career, Join Saved Career, Career Editor. Setup and Exit sit outside the three cards, in the Hub's lower-left setup position.
3. Create a New Career. Two cards first, matching the Hub: a management card and a Road to Champion card. The management card then asks GM, Head Coach, or GM + Player. There is no CEO card.
4. Club and player choice, using the three-column job screen. Road to Champion still picks a starting club and a starting rating.
5. Career setup column: name, country, save name, series length, difficulty, simulation option, start. Choices persist on the career.
6. In-career sign-in, then the office desktop and the seven icons.
7. Each icon opens the Hub screen mapped above. Back returns to the desktop. The top information strip (identity, date, season, budget, window, board) stays available inside the career.

Join Saved Career uses the Hub load panel. Career Editor uses the Hub world-editor list, club browser, and player editor, with create, edit, and replace labeled as different actions.

## How the 50 steps will be completed

Work follows the ten milestones in step 50. A step is done only when its screen, saved data, permission checks, and tests exist. Screenshots of a new screen are compared with the Hub file named in `SCREEN_INDEX.md`. If no Hub shot exists for that screen, the note says `reference_missing`.

| Milestone | Steps | What lands |
| --- | --- | --- |
| 1. Foundation, reference, branding | 01–05 | This reference folder, product identity, repo layout, design rules. No substitute art. |
| 2. Data and database | 11–15 | SQLite, four season snapshots, stable people, logo manifest with placeholders labeled as placeholders. |
| 3. Menus, careers, permissions | 06–10, 16–20 | Secure Electron shell, welcome, three-card menu, create/join/editor, sign-in, role matrix. |
| 4. Desktop and seven icons | 21–25 | Wallpaper, seven launchers, Home, Squad, news, chats, board. Icons blocked until the exact PNGs are supplied; the screens can still be reached from a labeled placeholder that says the icon file is missing. |
| 5. Teams, ratings, coaches, scouting | 26–30 | Editor workflows, 0–100 ratings, 24 attributes, seven styles, chemistry, staff, comebacks. |
| 6. Calendar and competitions | 36–40 | 2026 and 2027 competitions, fixtures, simulated matches, multi-season history. |
| 7. Bank, CEO, contracts, payroll | 31–35 | Ledger, budget versus cash, contracts, day advance, Day 1 through Day 36 settlement proof. |
| 8. Social, chats, records | 24–25, 45 in part | Feeds, chats, and records wired to the same career. Car presets and replays wait for the integration milestone. |
| 9. Rocket League connections | 41–45 | Steam/Epic, BakkesMod protocol, RLBot, LAN, replays. Mock tests here. Live tests only on a Windows machine with the game. |
| 10. Installer and QA | 07, 46–50 | NSIS, CI, accessibility, full navigation proof. Unsigned if there is no signing certificate. |

Milestone 1 is the reference work in this folder. The next build is the Electron shell and the three-card menu, matched to `01-main-menu.jpg` and `02-new-career-manager-or-player.jpg`, using the supplied logo. Hub files are not modified.

## Gaps in what was sent

- No original source code, so behavior is taken from the screenshots and the written steps, not from a Hub checkout.
- No video.
- No separate files for the seven app icons or the RLCS and CRL marks.
- No canonical CSV export yet. The workbook tabs are START HERE, 2026 RLCS Worlds, 2026 CRL, 2027 RLCS Kickoff, 2027 CRL Pending, Players, and Logo Manifest. The markdown snapshot matches those seasons. CSVs still need to be exported before import code treats them as canonical.
- Team logos in the screenshots are reference only. The new app shows a placeholder until an approved file is added under the logo manifest.
